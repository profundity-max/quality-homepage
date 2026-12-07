"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  getAccountAdministrationModule,
  type Role,
} from "@/modules/account-administration";
import { getDatabase } from "@/db/database";
import { createKnowledgeEditingService } from "@/modules/knowledge-editing";

import { requirePortalSession } from "../authorization";

const managementPath = "/manage";

export async function createMemberAction(formData: FormData): Promise<void> {
  const username = readString(formData, "username");
  const displayName = readString(formData, "displayName");
  const role = readString(formData, "role") as Role;
  const appOnlyAccess = readString(formData, "appOnlyAccess") !== "false";
  const temporaryPassword = readString(formData, "temporaryPassword");
  await runManagementAction("账号已创建。", async (requestingUserId) => {
    await getAccountAdministrationModule().createMember({
      requestingUserId,
      username,
      displayName,
      role,
      appOnlyAccess,
      temporaryPassword,
    });
  });
}

export async function setApplicationOnlyAccessAction(
  formData: FormData,
): Promise<void> {
  const userId = readString(formData, "userId");
  const appOnlyAccess = readString(formData, "appOnlyAccess") === "true";
  await runManagementAction(
    appOnlyAccess
      ? "账号已限制为仅访问物资追溯应用。"
      : "账号已恢复品集完整门户访问。",
    (requestingUserId) =>
      getAccountAdministrationModule().setApplicationOnlyAccess({
        requestingUserId,
        userId,
        appOnlyAccess,
      }),
  );
}

export async function resetPasswordAction(formData: FormData): Promise<void> {
  const userId = readString(formData, "userId");
  const temporaryPassword = readString(formData, "temporaryPassword");
  await runManagementAction(
    "临时密码已重置，原会话已撤销。",
    (requestingUserId) =>
      getAccountAdministrationModule().resetPassword({
        requestingUserId,
        userId,
        temporaryPassword,
      }),
  );
}

/** 修改账号用户名与显示名称（不改密码与角色），改动记审计。 */
export async function updateMemberIdentityAction(
  formData: FormData,
): Promise<void> {
  const userId = readString(formData, "userId");
  const username = readString(formData, "username");
  const displayName = readString(formData, "displayName");
  await runManagementAction("账号用户名/显示名称已更新。", (requestingUserId) =>
    getAccountAdministrationModule().updateMemberIdentity({
      requestingUserId,
      userId,
      username,
      displayName,
    }),
  );
}

export async function unlockMemberAction(formData: FormData): Promise<void> {
  const userId = readString(formData, "userId");
  await runManagementAction("账号已解除锁定。", (requestingUserId) =>
    getAccountAdministrationModule().unlockMember({
      requestingUserId,
      userId,
    }),
  );
}

export async function disableMemberAction(formData: FormData): Promise<void> {
  const userId = readString(formData, "userId");
  await runManagementAction("账号已禁用，原会话已撤销。", (requestingUserId) =>
    getAccountAdministrationModule().disableMember({
      requestingUserId,
      userId,
    }),
  );
}

export async function restoreMemberAction(formData: FormData): Promise<void> {
  const userId = readString(formData, "userId");
  await runManagementAction(
    "账号已恢复，请重新登录；历史记录保留。",
    (requestingUserId) =>
      getAccountAdministrationModule().restoreMember({
        requestingUserId,
        userId,
      }),
  );
}

export async function setLearningStatsExclusionAction(
  formData: FormData,
): Promise<void> {
  const userId = readString(formData, "userId");
  const excluded = readString(formData, "excluded") === "true";
  await runManagementAction(
    excluded ? "测试账号已排除学习统计。" : "账号已纳入学习统计。",
    (requestingUserId) =>
      getAccountAdministrationModule().setLearningStatsExclusion({
        requestingUserId,
        userId,
        excluded,
      }),
  );
}

export async function changeRoleAction(formData: FormData): Promise<void> {
  const userId = readString(formData, "userId");
  const role = readString(formData, "role") as Role;
  await runManagementAction("账号角色已更新。", (requestingUserId) =>
    getAccountAdministrationModule().changeRole({
      requestingUserId,
      userId,
      role,
    }),
  );
}

async function runManagementAction(
  successMessage: string,
  operation: (
    requestingUserId: Awaited<
      ReturnType<typeof requirePortalSession>
    >["member"]["id"],
  ) => Promise<void>,
  returnTo = managementPath,
) {
  const session = await requirePortalSession(managementPath);
  let errorMessage: string | null = null;
  try {
    await operation(session.member.id);
  } catch (error) {
    errorMessage = managementErrorMessage(error);
  }
  revalidatePath(managementPath);
  revalidatePath("/manage/articles");
  redirect(
    `${returnTo}?${errorMessage ? "error" : "notice"}=${encodeURIComponent(errorMessage ?? successMessage)}`,
  );
}

function managementErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (/current account/i.test(message)) return "不能禁用当前登录账号。";
  if (/final active administrator/i.test(message))
    return "必须保留至少一位有效管理员。";
  if (/actively locked/i.test(message)) return "该账号当前没有有效锁定。";
  if (/administrator/i.test(message)) return "没有账号管理权限。";
  if (/reassign|重分配|GOV-04/i.test(message))
    return "该账号仍有已发布文章，请先重分配内容负责人再停用（GOV-04）。";
  if (/username|unique/i.test(message)) return "用户名已存在或格式无效。";
  return "操作未完成，请检查输入后重试。";
}

function readString(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function confirmReviewAction(formData: FormData): Promise<void> {
  const stableId = readString(formData, "stableId");
  await runManagementAction(
    "内容复核已更新。",
    async (requestingUserId) => {
      await createKnowledgeEditingService(getDatabase()).confirmStillValid(
        requestingUserId,
        stableId,
      );
    },
    readString(formData, "returnTo") === "/manage/articles"
      ? "/manage/articles"
      : managementPath,
  );
}
