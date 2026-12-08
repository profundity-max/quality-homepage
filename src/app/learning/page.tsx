import { CenterActivityTracker } from "@/ui/center-activity-tracker";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { getDatabase } from "@/db/database";
import { createKnowledgePublishingService } from "@/modules/knowledge-publishing";
import { articleCourses } from "@/modules/learning/article-courses";
import { CourseEntry } from "@/ui/learning/course-entry";
import styles from "@/ui/learning/learning.module.css";

import { requirePortalSession } from "../authorization";
import { PortalShell } from "../portal-shell";

export default async function LearningCenterPage() {
  const session = await requirePortalSession("/learning");
  const service = createKnowledgePublishingService(getDatabase());
  const catalog = await Promise.all(
    articleCourses.map(async (entry) => ({
      ...entry,
      article: await service.getPublishedArticleByStableId(
        entry.articleStableId,
      ),
    })),
  );
  const published = catalog
    .filter(({ article }) => article !== null)
    .sort(
      (a, b) =>
        Number(Boolean(b.course.selfStudy)) -
        Number(Boolean(a.course.selfStudy)),
    );

  return (
    <PortalShell currentPath="/learning">
      <CenterActivityTracker kind="learning-center" />
      <main id="main-content" tabIndex={-1} className={styles.shell}>
        <section className={styles.panel}>
          <h1>学习中心</h1>
          {published.length > 0 ? (
            <ul className={styles.catalog}>
              {published.map(({ articleStableId, course }) => (
                <li key={articleStableId}>
                  <h2>{course.title}</h2>
                  <p>{course.intro}</p>
                  <p className={styles.muted}>{course.minutes}</p>
                  {course.selfStudy && <p>适合初学者。</p>}
                  {course.selfStudy ? (
                    <CourseEntry
                      title={course.title}
                      href={`/articles/${articleStableId}/learn`}
                      storageKey={`qnexus:learning:${session.member.id}:${articleStableId}:${course.id}:${course.version}`}
                    />
                  ) : (
                    <Link
                      className={`${styles.courseAction} ${styles.primary}`}
                      href={`/articles/${articleStableId}/learn`}
                    >
                      进入 {course.title}
                      <ArrowRight size={20} aria-hidden="true" />
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p>暂无已发布课程。</p>
          )}
        </section>
      </main>
    </PortalShell>
  );
}
