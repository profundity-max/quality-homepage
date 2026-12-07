import { randomUUID } from "node:crypto";

import type { PGlite } from "@electric-sql/pglite";
import { and, asc, count, eq, gt, isNull, sql } from "drizzle-orm";
import type { Sql } from "postgres";

import { createDatabaseClient } from "@/db/client";
import { getDatabase } from "@/db/database";
import { requireRole } from "@/modules/access";
import {
  articles,
  identityAuditEvents,
  type Role,
  sessions,
  users,
} from "@/db/schema";
import { normalizeUsername, type UserId } from "@/modules/identity";
import {
  type PasswordHasher,
  productionPasswordHasher,
} from "@/modules/shared/password-hasher";

export type { Role } from "@/db/schema";

const minimumPasswordLength = 14;

export interface ManagedMember {
  id: UserId;
  username: string;
  displayName: string | null;
  role: Role;
  appOnlyAccess: boolean;
  enabled: boolean;
  excludeFromLearningStats: boolean;
  locked: boolean;
  lockedUntil: Date | null;
}

export function createAccountAdministrationModule({
  database,
  passwordHasher = productionPasswordHasher,
  now = () => new Date(),
}: {
  database: PGlite | Sql;
  passwordHasher?: PasswordHasher;
  now?: () => Date;
}) {
  const client = createDatabaseClient(database);

  return {
    async listMembers(requestingUserId: UserId): Promise<ManagedMember[]> {
      await assertAdministrator(client, requestingUserId);
      const currentTime = now();
      const rows = await client
        .select({
          id: users.id,
          username: users.username,
          displayName: users.displayName,
          role: users.role,
          appOnlyAccess: users.appOnlyAccess,
          disabledAt: users.disabledAt,
          excludeFromLearningStats: users.excludeFromLearningStats,
          lockedUntil: users.lockedUntil,
        })
        .from(users)
        .orderBy(asc(users.createdAt), asc(users.username));
      return rows.map((member) => ({
        id: member.id as UserId,
        username: member.username,
        displayName: member.displayName,
        role: member.role,
        appOnlyAccess: member.appOnlyAccess,
        enabled: member.disabledAt === null,
        excludeFromLearningStats: member.excludeFromLearningStats,
        locked: member.lockedUntil !== null && member.lockedUntil > currentTime,
        lockedUntil: member.lockedUntil,
      }));
    },

    async createMember(input: {
      requestingUserId: UserId;
      username: string;
      displayName: string | null;
      role: Role;
      appOnlyAccess?: boolean;
      temporaryPassword: string;
    }): Promise<void> {
      const username = input.username.trim();
      if (
        !username ||
        !isRole(input.role) ||
        input.temporaryPassword.length < minimumPasswordLength
      ) {
        throw new Error("Invalid account details.");
      }
      const occurredAt = now();
      await client.transaction(async (transaction) => {
        await lockAccountAdministrationWrites(transaction);
        await assertAdministrator(transaction, input.requestingUserId);
        const passwordHash = await passwordHasher.hash(input.temporaryPassword);
        const memberId = randomUUID();
        await transaction.insert(users).values({
          id: memberId,
          username,
          normalizedUsername: normalizeUsername(username),
          displayName: input.displayName?.trim() || null,
          passwordHash,
          role: input.role,
          appOnlyAccess: input.appOnlyAccess ?? false,
          mustChangePassword: true,
          createdAt: occurredAt,
        });
        await recordAudit(
          transaction,
          input.requestingUserId,
          memberId,
          "account-creation",
          occurredAt,
          {
            role: input.role,
            appOnlyAccess: String(input.appOnlyAccess ?? false),
          },
        );
      });
    },

    async setApplicationOnlyAccess(input: {
      requestingUserId: UserId;
      userId: string;
      appOnlyAccess: boolean;
    }): Promise<void> {
      const occurredAt = now();
      await client.transaction(async (transaction) => {
        await lockAccountAdministrationWrites(transaction);
        await assertAdministrator(transaction, input.requestingUserId);
        const targets = await transaction
          .select({ appOnlyAccess: users.appOnlyAccess })
          .from(users)
          .where(eq(users.id, input.userId))
          .limit(1);
        if (!targets[0]) throw new Error("Account not found.");
        await transaction
          .update(users)
          .set({ appOnlyAccess: input.appOnlyAccess })
          .where(eq(users.id, input.userId));
        if (input.appOnlyAccess) {
          await transaction
            .update(sessions)
            .set({ revokedAt: occurredAt })
            .where(
              and(
                eq(sessions.userId, input.userId),
                isNull(sessions.revokedAt),
              ),
            );
        }
        await recordAudit(
          transaction,
          input.requestingUserId,
          input.userId,
          "account-access-scope-change",
          occurredAt,
          {
            from: String(targets[0].appOnlyAccess),
            to: String(input.appOnlyAccess),
          },
        );
      });
    },

    async resetPassword(input: {
      requestingUserId: UserId;
      userId: string;
      temporaryPassword: string;
    }): Promise<void> {
      if (input.temporaryPassword.length < minimumPasswordLength) {
        throw new Error("Invalid temporary password.");
      }
      const occurredAt = now();
      await client.transaction(async (transaction) => {
        await lockAccountAdministrationWrites(transaction);
        await assertAdministrator(transaction, input.requestingUserId);
        const passwordHash = await passwordHasher.hash(input.temporaryPassword);
        const updated = await transaction
          .update(users)
          .set({
            passwordHash,
            mustChangePassword: true,
            failedLoginAttempts: 0,
            lockedUntil: null,
          })
          .where(eq(users.id, input.userId))
          .returning({ id: users.id });
        if (!updated[0]) throw new Error("Account not found.");
        await transaction
          .update(sessions)
          .set({ revokedAt: occurredAt })
          .where(
            and(eq(sessions.userId, input.userId), isNull(sessions.revokedAt)),
          );
        await recordAudit(
          transaction,
          input.requestingUserId,
          input.userId,
          "password-reset",
          occurredAt,
          {},
        );
      });
    },

    /**
     * 修改账号的用户名与显示名称（不改密码、不改角色）。
     * 用户名用于登录，改动必须留审计（AUDIT-01）。
     */
    async updateMemberIdentity(input: {
      requestingUserId: UserId;
      userId: string;
      username: string;
      displayName: string | null;
    }): Promise<void> {
      const username = input.username.trim();
      if (!username) throw new Error("Invalid username.");
      const displayName = input.displayName?.trim() || null;
      const normalizedUsername = normalizeUsername(username);
      const occurredAt = now();
      await client.transaction(async (transaction) => {
        await lockAccountAdministrationWrites(transaction);
        await assertAdministrator(transaction, input.requestingUserId);
        const targets = await transaction
          .select({ username: users.username, displayName: users.displayName })
          .from(users)
          .where(eq(users.id, input.userId))
          .limit(1);
        const target = targets[0];
        if (!target) throw new Error("Account not found.");
        const clash = await transaction
          .select({ id: users.id })
          .from(users)
          .where(eq(users.normalizedUsername, normalizedUsername))
          .limit(1);
        if (clash[0] && clash[0].id !== input.userId) {
          throw new Error("Username already in use.");
        }
        await transaction
          .update(users)
          .set({ username, normalizedUsername, displayName })
          .where(eq(users.id, input.userId));
        await recordAudit(
          transaction,
          input.requestingUserId,
          input.userId,
          "account-identity-update",
          occurredAt,
          {
            username,
            displayName,
            previousUsername: target.username,
            previousDisplayName: target.displayName,
          },
        );
      });
    },

    async unlockMember(input: {
      requestingUserId: UserId;
      userId: string;
    }): Promise<void> {
      const occurredAt = now();
      await client.transaction(async (transaction) => {
        await lockAccountAdministrationWrites(transaction);
        await assertAdministrator(transaction, input.requestingUserId);
        const unlocked = await transaction
          .update(users)
          .set({ failedLoginAttempts: 0, lockedUntil: null })
          .where(
            and(eq(users.id, input.userId), gt(users.lockedUntil, occurredAt)),
          )
          .returning({ id: users.id });
        if (!unlocked[0]) throw new Error("Account is not actively locked.");
        await recordAudit(
          transaction,
          input.requestingUserId,
          input.userId,
          "account-unlock",
          occurredAt,
          {},
        );
      });
    },

    async disableMember(input: {
      requestingUserId: UserId;
      userId: string;
    }): Promise<void> {
      const occurredAt = now();
      await client.transaction(async (transaction) => {
        await lockAccountAdministrationWrites(transaction);
        await assertAdministrator(transaction, input.requestingUserId);
        if (input.requestingUserId === input.userId) {
          throw new Error("The current account cannot be disabled.");
        }
        await assertAdministratorContinuity(transaction, input.userId);
        // GOV-04：停用有已发布文章的内容负责人前，必须先重分配
        const ownedPublished = await transaction
          .select({ id: articles.id })
          .from(articles)
          .where(
            and(
              eq(articles.contentOwnerId, input.userId),
              eq(articles.status, "published"),
            ),
          )
          .limit(1);
        if (ownedPublished.length > 0) {
          throw new Error(
            "The account owns published articles; reassign their content before disabling (GOV-04).",
          );
        }
        const disabled = await transaction
          .update(users)
          .set({ disabledAt: occurredAt })
          .where(and(eq(users.id, input.userId), isNull(users.disabledAt)))
          .returning({ id: users.id });
        if (!disabled[0]) throw new Error("Account is not enabled.");
        await transaction
          .update(sessions)
          .set({ revokedAt: occurredAt })
          .where(
            and(eq(sessions.userId, input.userId), isNull(sessions.revokedAt)),
          );
        await recordAudit(
          transaction,
          input.requestingUserId,
          input.userId,
          "account-disablement",
          occurredAt,
          {},
        );
      });
    },

    async restoreMember(input: {
      requestingUserId: UserId;
      userId: string;
    }): Promise<void> {
      const occurredAt = now();
      await client.transaction(async (transaction) => {
        await lockAccountAdministrationWrites(transaction);
        await assertAdministrator(transaction, input.requestingUserId);
        const restored = await transaction
          .update(users)
          .set({ disabledAt: null })
          .where(
            and(
              eq(users.id, input.userId),
              sql`${users.disabledAt} is not null`,
            ),
          )
          .returning({ id: users.id });
        if (!restored[0]) throw new Error("Account is not disabled.");
        // Restoring an identity never revives sessions revoked on disablement.
        await recordAudit(
          transaction,
          input.requestingUserId,
          input.userId,
          "account-restoration",
          occurredAt,
          {},
        );
      });
    },

    async setLearningStatsExclusion(input: {
      requestingUserId: UserId;
      userId: string;
      excluded: boolean;
    }): Promise<void> {
      const occurredAt = now();
      await client.transaction(async (transaction) => {
        await lockAccountAdministrationWrites(transaction);
        await assertAdministrator(transaction, input.requestingUserId);
        const targets = await transaction
          .select({ excluded: users.excludeFromLearningStats })
          .from(users)
          .where(eq(users.id, input.userId))
          .limit(1);
        if (!targets[0]) throw new Error("Account not found.");
        await transaction
          .update(users)
          .set({ excludeFromLearningStats: input.excluded })
          .where(eq(users.id, input.userId));
        await recordAudit(
          transaction,
          input.requestingUserId,
          input.userId,
          "account-statistics-exclusion",
          occurredAt,
          { from: String(targets[0].excluded), to: String(input.excluded) },
        );
      });
    },

    async changeRole(input: {
      requestingUserId: UserId;
      userId: string;
      role: Role;
    }): Promise<void> {
      if (!isRole(input.role)) throw new Error("Invalid role.");
      const occurredAt = now();
      await client.transaction(async (transaction) => {
        await lockAccountAdministrationWrites(transaction);
        await assertAdministrator(transaction, input.requestingUserId);
        if (input.role !== "administrator") {
          await assertAdministratorContinuity(transaction, input.userId);
        }
        const targets = await transaction
          .select({ role: users.role })
          .from(users)
          .where(eq(users.id, input.userId))
          .limit(1);
        if (!targets[0]) throw new Error("Account not found.");
        await transaction
          .update(users)
          .set({ role: input.role })
          .where(eq(users.id, input.userId));
        await recordAudit(
          transaction,
          input.requestingUserId,
          input.userId,
          "account-role-change",
          occurredAt,
          { from: targets[0].role, to: input.role },
        );
      });
    },
  };
}

async function assertAdministrator(
  client: Pick<ReturnType<typeof createDatabaseClient>, "select">,
  requestingUserId: UserId,
) {
  return requireRole(
    client as ReturnType<typeof createDatabaseClient>,
    requestingUserId,
    "administrator",
    { passwordChangeDone: true, message: "Administrator access is required." },
  );
}

async function lockAccountAdministrationWrites(
  client: Pick<ReturnType<typeof createDatabaseClient>, "execute">,
) {
  await client.execute(sql`lock table ${users} in share row exclusive mode`);
}

async function assertAdministratorContinuity(
  client: Pick<ReturnType<typeof createDatabaseClient>, "select">,
  targetUserId: string,
) {
  const targets = await client
    .select({ role: users.role, disabledAt: users.disabledAt })
    .from(users)
    .where(eq(users.id, targetUserId))
    .limit(1);
  const target = targets[0];
  if (!target) throw new Error("Account not found.");
  if (target.role !== "administrator" || target.disabledAt) return;
  const activeAdministrators = await client
    .select({ value: count() })
    .from(users)
    .where(and(eq(users.role, "administrator"), isNull(users.disabledAt)));
  if (activeAdministrators[0]!.value <= 1) {
    throw new Error("The final active administrator must remain enabled.");
  }
}

function isRole(role: string): role is Role {
  return ["reader", "editor", "administrator"].includes(role);
}

async function recordAudit(
  client: Pick<ReturnType<typeof createDatabaseClient>, "insert">,
  actorUserId: UserId,
  subjectUserId: string,
  eventType: string,
  occurredAt: Date,
  metadata: Record<string, string | null>,
) {
  await client.insert(identityAuditEvents).values({
    id: randomUUID(),
    actorUserId,
    subjectUserId,
    eventType,
    outcome: "success",
    metadata,
    occurredAt,
  });
}

export function getAccountAdministrationModule() {
  return createAccountAdministrationModule({ database: getDatabase() });
}
