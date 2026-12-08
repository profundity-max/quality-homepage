import type { CenterActivityKind } from "@/db/schema";

export type StatsFilter = {
  period?: string;
  from?: string;
  to?: string;
  q?: string;
  sort?: string;
  userId?: string;
  articleId?: string;
  templateId?: string;
  centerTarget?: string;
  page?: string;
};
export type PersonStats = {
  id: string;
  username: string;
  name: string;
  disabled: boolean;
  visits: number;
  effectiveReads: number | null;
  effectiveArticles: number | null;
  activeSeconds: number | null;
  activeDays: number;
  downloads: number;
  distinctTemplates: number;
  favorites: number;
  logins: number;
  lastLoginAt: Date | null;
  lastActiveAt: Date | null;
  learningCenterVisits: number | null;
  applicationCenterVisits: number | null;
  courseOpens: number | null;
  courseCompletions: number | null;
  applicationLaunches: number | null;
};
export type ArticleStats = {
  id: string;
  stableId: string;
  title: string;
  visits: number;
  readers: number;
  effectiveReads: number | null;
  effectiveReaders: number | null;
  activeSeconds: number | null;
  favorites: number;
};
export type TemplateStats = {
  id: string;
  stableId: string;
  name: string;
  downloads: number;
  downloaders: number;
};
export type LearningReport = {
  range: { start: Date; end: Date; from: string; to: string };
  collectedSince: Date | null;
  centerCollectedSince: Date | null;
  centers: {
    learningVisits: number | null;
    applicationVisits: number | null;
    learners: number | null;
    courseOpens: number | null;
    courseCompletions: number | null;
    applicationUsers: number | null;
    applicationLaunches: number | null;
    courses: CenterTargetStats[];
    applications: CenterTargetStats[];
  };
  people: PersonStats[];
  articles: ArticleStats[];
  templates: TemplateStats[];
  overview: {
    activeUsers: number;
    visits: number;
    effectiveReads: number | null;
    activeSeconds: number | null;
    downloads: number;
    logins: number;
  };
  trend: {
    day: string;
    courseOpens: number | null;
    applicationLaunches: number | null;
    activeUsers: number;
    visits: number;
    activeSeconds: number | null;
    downloads: number;
  }[];
  details: {
    page: number;
    pageSize: number;
    totalReads: number;
    totalDownloads: number;
    totalLogins: number;
    totalCenterEvents: number;
    centerEvents: {
      id: string;
      name: string;
      kind: CenterActivityKind;
      title: string;
      version: string;
      occurredAt: Date;
    }[];
    reads: {
      id: string;
      userId: string;
      name: string;
      articleId: string;
      articleTitle: string;
      readAt: Date;
      activeSeconds: number | null;
      qualified: boolean | null;
    }[];
    downloads: {
      id: string;
      userId: string;
      name: string;
      templateId: string;
      templateName: string;
      versionLabel: string;
      downloadedAt: Date;
    }[];
    logins: { id: string; userId: string; name: string; occurredAt: Date }[];
  };
};

export type PeopleReport = Pick<
  LearningReport,
  "range" | "collectedSince" | "centerCollectedSince" | "people"
>;

type CenterTargetStats = {
  target: string;
  title: string;
  opens: number;
  people: number;
  completions: number;
};
