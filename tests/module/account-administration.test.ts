import { PGlite } from "@electric-sql/pglite";
import { afterEach, describe, expect, test } from "vitest";

import { migrate } from "@/db/migrate";
import { createAccountAdministrationModule } from "@/modules/account-administration";
import {
  bootstrapFirstAdministrator,
  createIdentityModule,
} from "@/modules/identity";

describe("account administration", () => {
  let database: PGlite | undefined;

  afterEach(async () => {
    await database?.close();
  });

  test("an administrator creates a normalized member who must change the temporary password", async () => {
    database = new PGlite();
    await migrate(database);
    await bootstrapFirstAdministrator({
      database,
      username: "admin",
      displayName: "品质管理员",
      password: "correct horse battery staple",
    });
    const identity = createIdentityModule({ database });
    const administrator = await identity.authenticate({
      username: "admin",
      password: "correct horse battery staple",
    });
    expect(administrator.kind).toBe("authenticated");
    if (administrator.kind !== "authenticated") return;
    await completeFirstPasswordChange(identity, administrator);
    const accounts = createAccountAdministrationModule({ database });

    await accounts.createMember({
      requestingUserId: administrator.member.id,
      username: "  New.Editor  ",
      displayName: " 新编辑 ",
      role: "editor",
      temporaryPassword: "temporary member password",
    });

    await expect(
      accounts.listMembers(administrator.member.id),
    ).resolves.toEqual([
      expect.objectContaining({
        username: "admin",
        role: "administrator",
        enabled: true,
      }),
      expect.objectContaining({
        username: "New.Editor",
        displayName: "新编辑",
        role: "editor",
        enabled: true,
        locked: false,
      }),
    ]);
    const member = await identity.authenticate({
      username: "new.editor",
      password: "temporary member password",
    });
    expect(member).toMatchObject({
      kind: "authenticated",
      mustChangePassword: true,
    });
  });

  test("a reader cannot list or create accounts through forged module calls", async () => {
    database = new PGlite();
    await migrate(database);
    await bootstrapFirstAdministrator({
      database,
      username: "admin",
      displayName: null,
      password: "correct horse battery staple",
    });
    const identity = createIdentityModule({ database });
    const administrator = await identity.authenticate({
      username: "admin",
      password: "correct horse battery staple",
    });
    expect(administrator.kind).toBe("authenticated");
    if (administrator.kind !== "authenticated") return;
    await completeFirstPasswordChange(identity, administrator);
    const accounts = createAccountAdministrationModule({ database });
    await accounts.createMember({
      requestingUserId: administrator.member.id,
      username: "reader",
      displayName: null,
      role: "reader",
      temporaryPassword: "temporary reader password",
    });
    const reader = await identity.authenticate({
      username: "reader",
      password: "temporary reader password",
    });
    expect(reader.kind).toBe("authenticated");
    if (reader.kind !== "authenticated") return;

    await expect(accounts.listMembers(reader.member.id)).rejects.toThrow(
      /administrator/i,
    );
    await expect(
      accounts.createMember({
        requestingUserId: reader.member.id,
        username: "forged-admin",
        displayName: null,
        role: "administrator",
        temporaryPassword: "forged administrator password",
      }),
    ).rejects.toThrow(/administrator/i);
    await expect(
      accounts.updateMemberIdentity({
        requestingUserId: reader.member.id,
        userId: reader.member.id,
        username: "renamed-reader",
        displayName: "改名",
      }),
    ).rejects.toThrow(/administrator/i);
  });

  test("an administrator can switch an account between app-only and full-portal access", async () => {
    database = new PGlite();
    await migrate(database);
    await bootstrapFirstAdministrator({
      database,
      username: "admin",
      displayName: "品质管理员",
      password: "correct horse battery staple",
    });
    const identity = createIdentityModule({ database });
    const administrator = await identity.authenticate({
      username: "admin",
      password: "correct horse battery staple",
    });
    expect(administrator.kind).toBe("authenticated");
    if (administrator.kind !== "authenticated") return;
    await completeFirstPasswordChange(identity, administrator);
    const accounts = createAccountAdministrationModule({ database });

    await accounts.createMember({
      requestingUserId: administrator.member.id,
      username: "app-only-reader",
      displayName: "仅应用成员",
      role: "reader",
      appOnlyAccess: true,
      temporaryPassword: "app only temporary password",
    });
    let member = (await accounts.listMembers(administrator.member.id)).find(
      (item) => item.username === "app-only-reader",
    );
    expect(member?.appOnlyAccess).toBe(true);

    await accounts.setApplicationOnlyAccess({
      requestingUserId: administrator.member.id,
      userId: member!.id,
      appOnlyAccess: false,
    });
    member = (await accounts.listMembers(administrator.member.id)).find(
      (item) => item.username === "app-only-reader",
    );
    expect(member?.appOnlyAccess).toBe(false);
  });

  test("a temporary administrator cannot forge management calls before first password change", async () => {
    database = new PGlite();
    await migrate(database);
    await bootstrapFirstAdministrator({
      database,
      username: "admin",
      displayName: null,
      password: "correct horse battery staple",
    });
    const identity = createIdentityModule({ database });
    const administrator = await identity.authenticate({
      username: "admin",
      password: "correct horse battery staple",
    });
    expect(administrator.kind).toBe("authenticated");
    if (administrator.kind !== "authenticated") return;
    await completeFirstPasswordChange(identity, administrator);
    const accounts = createAccountAdministrationModule({ database });
    await accounts.createMember({
      requestingUserId: administrator.member.id,
      username: "temporary-admin",
      displayName: null,
      role: "administrator",
      temporaryPassword: "temporary administrator password",
    });
    const temporaryAdministrator = await identity.authenticate({
      username: "temporary-admin",
      password: "temporary administrator password",
    });
    expect(temporaryAdministrator.kind).toBe("authenticated");
    if (temporaryAdministrator.kind !== "authenticated") return;

    await expect(
      accounts.listMembers(temporaryAdministrator.member.id),
    ).rejects.toThrow(/administrator/i);
    await expect(
      accounts.createMember({
        requestingUserId: temporaryAdministrator.member.id,
        username: "forged-reader",
        displayName: null,
        role: "reader",
        temporaryPassword: "forged temporary password",
      }),
    ).rejects.toThrow(/administrator/i);
  });

  test("an administrator renames an account and its display name without touching the password", async () => {
    database = new PGlite();
    await migrate(database);
    await bootstrapFirstAdministrator({
      database,
      username: "admin",
      displayName: null,
      password: "correct horse battery staple",
    });
    const identity = createIdentityModule({ database });
    const administrator = await identity.authenticate({
      username: "admin",
      password: "correct horse battery staple",
    });
    expect(administrator.kind).toBe("authenticated");
    if (administrator.kind !== "authenticated") return;
    await completeFirstPasswordChange(identity, administrator);
    const accounts = createAccountAdministrationModule({ database });
    await accounts.createMember({
      requestingUserId: administrator.member.id,
      username: "Old.Name",
      displayName: "旧名",
      role: "reader",
      temporaryPassword: "reader initial password",
    });
    const member = (await accounts.listMembers(administrator.member.id)).find(
      ({ username }) => username === "Old.Name",
    )!;

    await accounts.updateMemberIdentity({
      requestingUserId: administrator.member.id,
      userId: member.id,
      username: "  Lou  ",
      displayName: "  部门主管 Lou  ",
    });

    expect(
      (await accounts.listMembers(administrator.member.id)).find(
        ({ id }) => id === member.id,
      ),
    ).toMatchObject({ username: "Lou", displayName: "部门主管 Lou" });

    // 用户名改了、密码没变：旧用户名登录失败，新用户名登录仍用原临时密码
    await expect(
      identity.authenticate({
        username: "old.name",
        password: "reader initial password",
      }),
    ).resolves.toMatchObject({ kind: "invalid-credentials" });
    await expect(
      identity.authenticate({
        username: "lou",
        password: "reader initial password",
      }),
    ).resolves.toMatchObject({
      kind: "authenticated",
      mustChangePassword: true,
    });

    const audits = await database.query<{
      event_type: string;
      metadata: Record<string, unknown>;
    }>(
      `select event_type, metadata from identity_audit_events
       where event_type = 'account-identity-update'`,
    );
    expect(audits.rows).toHaveLength(1);
    expect(audits.rows[0]!.metadata).toMatchObject({
      username: "Lou",
      displayName: "部门主管 Lou",
      previousUsername: "Old.Name",
      previousDisplayName: "旧名",
    });
  });

  test("renaming to an existing username is rejected, ignoring case", async () => {
    database = new PGlite();
    await migrate(database);
    await bootstrapFirstAdministrator({
      database,
      username: "admin",
      displayName: null,
      password: "correct horse battery staple",
    });
    const identity = createIdentityModule({ database });
    const administrator = await identity.authenticate({
      username: "admin",
      password: "correct horse battery staple",
    });
    expect(administrator.kind).toBe("authenticated");
    if (administrator.kind !== "authenticated") return;
    await completeFirstPasswordChange(identity, administrator);
    const accounts = createAccountAdministrationModule({ database });
    await accounts.createMember({
      requestingUserId: administrator.member.id,
      username: "Taken",
      displayName: null,
      role: "reader",
      temporaryPassword: "reader initial password",
    });
    await accounts.createMember({
      requestingUserId: administrator.member.id,
      username: "Other",
      displayName: null,
      role: "reader",
      temporaryPassword: "reader initial password",
    });
    const other = (await accounts.listMembers(administrator.member.id)).find(
      ({ username }) => username === "Other",
    )!;

    await expect(
      accounts.updateMemberIdentity({
        requestingUserId: administrator.member.id,
        userId: other.id,
        username: "  taken  ",
        displayName: null,
      }),
    ).rejects.toThrow(/already/i);

    // 空用户名、以及保持自己原名不算冲突
    await expect(
      accounts.updateMemberIdentity({
        requestingUserId: administrator.member.id,
        userId: other.id,
        username: "   ",
        displayName: null,
      }),
    ).rejects.toThrow(/invalid/i);
    await accounts.updateMemberIdentity({
      requestingUserId: administrator.member.id,
      userId: other.id,
      username: "Other",
      displayName: "其他",
    });
    expect(
      (await accounts.listMembers(administrator.member.id)).find(
        ({ id }) => id === other.id,
      ),
    ).toMatchObject({ username: "Other", displayName: "其他" });
  });

  test("normalized usernames stay unique", async () => {
    database = new PGlite();
    await migrate(database);
    await bootstrapFirstAdministrator({
      database,
      username: "Admin",
      displayName: null,
      password: "correct horse battery staple",
    });
    const identity = createIdentityModule({ database });
    const administrator = await identity.authenticate({
      username: "admin",
      password: "correct horse battery staple",
    });
    expect(administrator.kind).toBe("authenticated");
    if (administrator.kind !== "authenticated") return;
    await completeFirstPasswordChange(identity, administrator);
    const accounts = createAccountAdministrationModule({ database });

    await expect(
      accounts.createMember({
        requestingUserId: administrator.member.id,
        username: " ADMIN ",
        displayName: null,
        role: "reader",
        temporaryPassword: "temporary duplicate password",
      }),
    ).rejects.toThrow(/username/i);
  });

  test("password reset revokes every old session and requires another first change", async () => {
    database = new PGlite();
    await migrate(database);
    await bootstrapFirstAdministrator({
      database,
      username: "admin",
      displayName: null,
      password: "correct horse battery staple",
    });
    const identity = createIdentityModule({ database });
    const administrator = await identity.authenticate({
      username: "admin",
      password: "correct horse battery staple",
    });
    expect(administrator.kind).toBe("authenticated");
    if (administrator.kind !== "authenticated") return;
    await completeFirstPasswordChange(identity, administrator);
    const accounts = createAccountAdministrationModule({ database });
    await accounts.createMember({
      requestingUserId: administrator.member.id,
      username: "member",
      displayName: null,
      role: "reader",
      temporaryPassword: "temporary member password",
    });
    const created = await accounts.listMembers(administrator.member.id);
    const memberId = created.find(({ username }) => username === "member")!.id;
    const first = await identity.authenticate({
      username: "member",
      password: "temporary member password",
    });
    const second = await identity.authenticate({
      username: "member",
      password: "temporary member password",
    });
    expect(first.kind).toBe("authenticated");
    expect(second.kind).toBe("authenticated");
    if (first.kind !== "authenticated" || second.kind !== "authenticated")
      return;

    await expect(
      accounts.resetPassword({
        requestingUserId: administrator.member.id,
        userId: memberId,
        temporaryPassword: "replacement member password",
      }),
    ).resolves.toBeUndefined();

    await expect(
      identity.resolveSession(first.session.token),
    ).resolves.toBeNull();
    await expect(
      identity.resolveSession(second.session.token),
    ).resolves.toBeNull();
    await expect(
      identity.authenticate({
        username: "member",
        password: "temporary member password",
      }),
    ).resolves.toMatchObject({ kind: "invalid-credentials" });
    await expect(
      identity.authenticate({
        username: "member",
        password: "replacement member password",
      }),
    ).resolves.toMatchObject({
      kind: "authenticated",
      mustChangePassword: true,
    });
  });

  test("an administrator sees and unlocks an active account lock", async () => {
    database = new PGlite();
    await migrate(database);
    await bootstrapFirstAdministrator({
      database,
      username: "admin",
      displayName: null,
      password: "correct horse battery staple",
    });
    const identity = createIdentityModule({
      database,
      now: () => new Date("2026-08-14T01:00:00.000Z"),
    });
    const administrator = await identity.authenticate({
      username: "admin",
      password: "correct horse battery staple",
    });
    expect(administrator.kind).toBe("authenticated");
    if (administrator.kind !== "authenticated") return;
    await completeFirstPasswordChange(identity, administrator);
    const accounts = createAccountAdministrationModule({
      database,
      now: () => new Date("2026-08-14T01:00:00.000Z"),
    });
    await accounts.createMember({
      requestingUserId: administrator.member.id,
      username: "locked-reader",
      displayName: null,
      role: "reader",
      temporaryPassword: "temporary reader password",
    });
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await identity.authenticate({
        username: "locked-reader",
        password: `wrong password ${attempt}`,
      });
    }
    const members = await accounts.listMembers(administrator.member.id);
    const locked = members.find(
      ({ username }) => username === "locked-reader",
    )!;
    expect(locked).toMatchObject({ locked: true });
    expect(locked.lockedUntil).toEqual(new Date("2026-08-14T01:15:00.000Z"));

    await accounts.unlockMember({
      requestingUserId: administrator.member.id,
      userId: locked.id,
    });

    await expect(
      identity.authenticate({
        username: "locked-reader",
        password: "temporary reader password",
      }),
    ).resolves.toMatchObject({ kind: "authenticated" });
  });

  test("protects the current and final active administrator inside the module", async () => {
    database = new PGlite();
    await migrate(database);
    await bootstrapFirstAdministrator({
      database,
      username: "admin",
      displayName: null,
      password: "correct horse battery staple",
    });
    const identity = createIdentityModule({ database });
    const administrator = await identity.authenticate({
      username: "admin",
      password: "correct horse battery staple",
    });
    expect(administrator.kind).toBe("authenticated");
    if (administrator.kind !== "authenticated") return;
    await completeFirstPasswordChange(identity, administrator);
    const accounts = createAccountAdministrationModule({ database });

    await expect(
      accounts.disableMember({
        requestingUserId: administrator.member.id,
        userId: administrator.member.id,
      }),
    ).rejects.toThrow(/current account/i);
    await expect(
      accounts.changeRole({
        requestingUserId: administrator.member.id,
        userId: administrator.member.id,
        role: "reader",
      }),
    ).rejects.toThrow(/final active administrator/i);
    await expect(
      identity.assertAdministrator(administrator.member.id),
    ).resolves.toBeUndefined();
  });

  test("role and disablement changes take effect immediately when another administrator remains", async () => {
    database = new PGlite();
    await migrate(database);
    await bootstrapFirstAdministrator({
      database,
      username: "admin",
      displayName: null,
      password: "correct horse battery staple",
    });
    const identity = createIdentityModule({ database });
    const administrator = await identity.authenticate({
      username: "admin",
      password: "correct horse battery staple",
    });
    expect(administrator.kind).toBe("authenticated");
    if (administrator.kind !== "authenticated") return;
    await completeFirstPasswordChange(identity, administrator);
    const accounts = createAccountAdministrationModule({ database });
    await accounts.createMember({
      requestingUserId: administrator.member.id,
      username: "second-admin",
      displayName: null,
      role: "administrator",
      temporaryPassword: "second administrator password",
    });
    await accounts.createMember({
      requestingUserId: administrator.member.id,
      username: "editor",
      displayName: null,
      role: "editor",
      temporaryPassword: "temporary editor password",
    });
    const members = await accounts.listMembers(administrator.member.id);
    const secondAdmin = members.find(
      ({ username }) => username === "second-admin",
    )!;
    const editor = members.find(({ username }) => username === "editor")!;
    const editorLogin = await identity.authenticate({
      username: "editor",
      password: "temporary editor password",
    });
    expect(editorLogin.kind).toBe("authenticated");
    if (editorLogin.kind !== "authenticated") return;

    await accounts.changeRole({
      requestingUserId: administrator.member.id,
      userId: secondAdmin.id,
      role: "reader",
    });
    await expect(identity.assertAdministrator(secondAdmin.id)).rejects.toThrow(
      /administrator/i,
    );
    await accounts.disableMember({
      requestingUserId: administrator.member.id,
      userId: editor.id,
    });
    await expect(
      identity.resolveSession(editorLogin.session.token),
    ).resolves.toBeNull();
    await expect(
      identity.authenticate({
        username: "editor",
        password: "temporary editor password",
      }),
    ).resolves.toEqual({ kind: "disabled" });
  });

  test("every account mutation records actor and subject without password material", async () => {
    database = new PGlite();
    await migrate(database);
    await bootstrapFirstAdministrator({
      database,
      username: "admin",
      displayName: null,
      password: "correct horse battery staple",
    });
    const identity = createIdentityModule({ database });
    const administrator = await identity.authenticate({
      username: "admin",
      password: "correct horse battery staple",
    });
    expect(administrator.kind).toBe("authenticated");
    if (administrator.kind !== "authenticated") return;
    await completeFirstPasswordChange(identity, administrator);
    const accounts = createAccountAdministrationModule({ database });
    await accounts.createMember({
      requestingUserId: administrator.member.id,
      username: "audited-member",
      displayName: null,
      role: "reader",
      temporaryPassword: "initial audited password",
    });
    const member = (await accounts.listMembers(administrator.member.id)).find(
      ({ username }) => username === "audited-member",
    )!;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await identity.authenticate({
        username: "audited-member",
        password: `wrong audited password ${attempt}`,
      });
    }
    await accounts.unlockMember({
      requestingUserId: administrator.member.id,
      userId: member.id,
    });
    await accounts.resetPassword({
      requestingUserId: administrator.member.id,
      userId: member.id,
      temporaryPassword: "replacement audited password",
    });
    await accounts.changeRole({
      requestingUserId: administrator.member.id,
      userId: member.id,
      role: "editor",
    });
    await accounts.disableMember({
      requestingUserId: administrator.member.id,
      userId: member.id,
    });

    const audits = await database.query<{
      actor_user_id: string;
      subject_user_id: string;
      event_type: string;
      metadata: Record<string, unknown>;
    }>(
      `select actor_user_id, subject_user_id, event_type, metadata
       from identity_audit_events
       where event_type like 'account-%' or event_type = 'password-reset'
       order by occurred_at, event_type`,
    );
    expect(audits.rows.map(({ event_type }) => event_type).sort()).toEqual([
      "account-creation",
      "account-disablement",
      "account-role-change",
      "account-unlock",
      "password-reset",
    ]);
    expect(
      audits.rows.every(
        ({ actor_user_id, subject_user_id }) =>
          actor_user_id === administrator.member.id &&
          subject_user_id === member.id,
      ),
    ).toBe(true);
    expect(JSON.stringify(audits.rows)).not.toMatch(
      /initial audited password|replacement audited password|wrong audited password/,
    );
  });

  test("disabling an owner with published articles is blocked (GOV-04)", async () => {
    database = new PGlite();
    await migrate(database);
    await bootstrapFirstAdministrator({
      database,
      username: "admin",
      displayName: "品质管理员",
      password: "correct horse battery staple",
    });
    const identity = createIdentityModule({ database });
    const administrator = await identity.authenticate({
      username: "admin",
      password: "correct horse battery staple",
    });
    if (administrator.kind !== "authenticated") return;
    await completeFirstPasswordChange(identity, administrator);
    const accounts = createAccountAdministrationModule({ database });

    await accounts.createMember({
      requestingUserId: administrator.member.id,
      username: "owner-with-articles",
      displayName: "有文章负责人",
      role: "editor",
      temporaryPassword: "temporary owner password",
    });
    const members = await accounts.listMembers(administrator.member.id);
    const owner = members.find(
      (member) => member.username === "owner-with-articles",
    );
    if (!owner) return;

    // 该用户成为一篇文章的内容负责人（已发布）
    const { createDatabaseClient } = await import("@/db/client");
    const { articles } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    const client = createDatabaseClient(database);
    const now = new Date();
    await client.insert(articles).values({
      id: "00000000-0000-4000-8000-0000000000d1",
      stableId: "owner-article",
      title: "负责人文章",
      summary: "s",
      bodyMarkdown: "b",
      primaryTopicId: "00000000-0000-4000-8000-000000000c04",
      tags: [],
      contentOwnerId: owner.id,
      status: "published",
      nextReviewAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
      publishedAt: now,
      updatedAt: now,
      createdAt: now,
    });

    // 停用被阻止，提示先重分配（GOV-04）
    await expect(
      accounts.disableMember({
        requestingUserId: administrator.member.id,
        userId: owner.id,
      }),
    ).rejects.toThrow(/content owner|负责人|reassign|重分配/i);

    // 无文章负责人可正常停用
    const { createDatabaseClient: c2 } = await import("@/db/client");
    const { articles: a2 } = await import("@/db/schema");
    const { eq: e2 } = await import("drizzle-orm");
    await c2(database).delete(a2).where(e2(a2.stableId, "owner-article"));
    await expect(
      accounts.disableMember({
        requestingUserId: administrator.member.id,
        userId: owner.id,
      }),
    ).resolves.toBeUndefined();
  });
});

async function completeFirstPasswordChange(
  identity: ReturnType<typeof createIdentityModule>,
  administrator: Extract<
    Awaited<
      ReturnType<ReturnType<typeof createIdentityModule>["authenticate"]>
    >,
    { kind: "authenticated" }
  >,
) {
  await identity.changePassword({
    sessionId: administrator.session.id,
    currentPassword: "correct horse battery staple",
    newPassword: "lasting administrator password",
    confirmation: "lasting administrator password",
  });
}
