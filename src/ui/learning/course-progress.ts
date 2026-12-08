"use client";

import { useSyncExternalStore } from "react";

export type Choice = Record<string, number>;
export type Practice = { first: number; last: number; attempts: number };
export type Progress = {
  step: string;
  visited: string[];
  practice: Record<string, Practice>;
  drafts: { pre: Choice; post: Choice };
  results: { pre?: Choice; post?: Choice };
  lastStep?: string;
  completedCards?: string[];
  selfReviews?: Record<string, boolean[]>;
  writeUps?: Record<string, string>;
  completedAt?: string;
};

const initial: Progress = {
  step: "map",
  visited: ["map"],
  practice: {},
  drafts: { pre: {}, post: {} },
  results: {},
};
const changeEvent = "qnexus-course-progress";
const volatile = new Map<string, string>();

function read(key: string) {
  if (volatile.has(key)) return volatile.get(key) ?? "";
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

export function decode(raw: string): Progress {
  try {
    const value = JSON.parse(raw);
    if (
      typeof value?.step === "string" &&
      Array.isArray(value.visited) &&
      value.practice &&
      value.drafts?.pre &&
      value.drafts?.post &&
      value.results
    )
      return value;
  } catch {
    /* Start with an empty record when storage is unreadable. */
  }
  return initial;
}

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(changeEvent, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(changeEvent, listener);
  };
}

export function useCourseProgress(key: string) {
  return decode(
    useSyncExternalStore(
      subscribe,
      () => read(key),
      () => "",
    ),
  );
}

export function updateCourseProgress(
  key: string,
  change: (state: Progress) => Progress,
) {
  const next = JSON.stringify(change(decode(read(key))));
  try {
    localStorage.setItem(key, next);
    volatile.delete(key);
  } catch {
    volatile.set(key, next);
  }
  window.dispatchEvent(new Event(changeEvent));
}

export function isVolatile(key: string) {
  return volatile.has(key);
}
