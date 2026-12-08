import { randomUUID } from "node:crypto";

import { createDatabaseClient, type DatabaseConnection } from "@/db/client";
import { getDatabase } from "@/db/database";
import { learningCenterEvents, type CenterActivityKind } from "@/db/schema";
import { getApplication } from "@/modules/application-catalog";
import { getArticleCourse } from "@/modules/learning/article-courses";

export const centerActivityLabels = {
  "learning-center": "访问学习中心",
  "application-center": "访问应用中心",
  "course-open": "打开课程",
  "course-complete": "完成课程",
  "application-launch": "启动应用",
} satisfies Record<CenterActivityKind, string>;

export async function recordCenterActivity(
  database: DatabaseConnection,
  userId: string,
  kind: CenterActivityKind,
  target: string,
  id: string = randomUUID(),
) {
  let title: string;
  let version = "";
  if (kind === "application-launch") {
    const application = getApplication(target);
    if (!application) return false;
    ({ name: title, version } = application);
  } else if (kind === "course-open" || kind === "course-complete") {
    const entry = getArticleCourse(target);
    if (!entry) return false;
    ({ title, version } = entry.course);
  } else {
    target = kind;
    title = kind === "learning-center" ? "学习中心" : "应用中心";
  }
  await createDatabaseClient(database)
    .insert(learningCenterEvents)
    .values({ id, userId, kind, target, title, version })
    .onConflictDoNothing();
  return true;
}

export async function recordApplicationLaunch(
  request: Request,
  session: { member: { id: string }; mustChangePassword: boolean },
  applicationId: string,
) {
  if (
    request.method !== "GET" ||
    session.mustChangePassword ||
    request.headers.has("next-router-prefetch") ||
    request.headers.has("next-router-segment-prefetch") ||
    /prefetch|prerender/i.test(
      `${request.headers.get("purpose") ?? ""} ${request.headers.get("sec-purpose") ?? ""}`,
    )
  )
    return;
  try {
    await recordCenterActivity(
      getDatabase(),
      session.member.id,
      "application-launch",
      applicationId,
    );
  } catch (error) {
    console.error("Failed to record application launch", error);
  }
}
