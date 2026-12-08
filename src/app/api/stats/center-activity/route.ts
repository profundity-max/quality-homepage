import { getCurrentSession } from "@/app/session";
import { getArticleCourse } from "@/modules/learning/article-courses";
import { getDatabase } from "@/db/database";
import { createKnowledgePublishingService } from "@/modules/knowledge-publishing";
import { isApplicationOnlyMember } from "@/modules/portal-access";
import { recordCenterActivity } from "@/modules/learning-stats/center-activity";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  // A cross-origin browser request with this custom header requires a CORS
  // preflight. This handler does not grant cross-origin access.
  if (
    request.headers.get("x-qnexus-activity") !== "1" ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return new Response(null, { status: 403 });
  const session = await getCurrentSession();
  if (!session || session.mustChangePassword)
    return new Response(null, { status: 401 });

  if (isApplicationOnlyMember(session.member))
    return new Response(null, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > 512)
    return new Response(null, { status: 400 });

  const text = await request.text().catch(() => "");
  if (text.length > 512) return new Response(null, { status: 400 });
  let body: {
    id?: unknown;
    kind?: unknown;
    target?: unknown;
    version?: unknown;
  } | null = null;
  try {
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  const { id, kind, target, version } = body ?? {};
  if (typeof id !== "string" || !uuid.test(id) || typeof target !== "string")
    return new Response(null, { status: 400 });
  const db = getDatabase();
  if (kind === "course-open" || kind === "course-complete") {
    const course = getArticleCourse(target)?.course;
    if (!course || version !== course.version)
      return new Response(null, { status: 404 });
    const article =
      await createKnowledgePublishingService(db).getPublishedArticleByStableId(
        target,
      );
    if (!article) return new Response(null, { status: 404 });
  } else if (kind !== "learning-center" && kind !== "application-center") {
    return new Response(null, { status: 400 });
  }
  const accepted = await recordCenterActivity(
    db,
    session.member.id,
    kind,
    target,
    id,
  );
  return new Response(null, { status: accepted ? 204 : 404 });
}
