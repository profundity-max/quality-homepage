"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { updateCourseProgress, useCourseProgress } from "./course-progress";
import styles from "./learning.module.css";

export function CourseEntry({
  href,
  title,
  storageKey,
}: {
  href: string;
  title: string;
  storageKey: string;
}) {
  const progress = useCourseProgress(storageKey);
  const position =
    progress.lastStep ??
    progress.visited.filter((step) => step !== "map").at(-1);
  return (
    <Link
      className={`${styles.courseAction} ${styles.primary}`}
      href={href}
      onClick={() => {
        if (position && progress.step === "map") {
          updateCourseProgress(storageKey, (state) => ({
            ...state,
            step: state.lastStep ?? position,
          }));
        }
      }}
    >
      {position ? "继续学习" : "进入"} {title}
      <ArrowRight size={20} aria-hidden="true" />
    </Link>
  );
}
