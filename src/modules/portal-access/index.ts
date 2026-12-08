export const WUZHI_TRACE_APPLICATION_PATH = "/apps/wuzhi-trace";

const DEFAULT_APP_ONLY_IDENTITIES = [
  "8154",
  "8532",
  "6463",
  "9388",
  "10078",
  "22284",
  "9887",
  "18114",
  "王巧平",
] as const;

function normalized(value: string | null | undefined): string {
  return String(value ?? "")
    .trim()
    .toLocaleLowerCase("zh-CN");
}

export function configuredApplicationOnlyIdentities(
  environment: Record<string, string | undefined> = process.env,
): ReadonlySet<string> {
  const configured = environment.Q_NEXUS_APP_ONLY_USERNAMES;
  const source = configured
    ? configured.split(",")
    : [...DEFAULT_APP_ONLY_IDENTITIES];
  return new Set(source.map(normalized).filter(Boolean));
}

export function isApplicationOnlyMember(
  member: { username: string; displayName?: string | null },
  identities: ReadonlySet<string> = configuredApplicationOnlyIdentities(),
): boolean {
  return [member.username, member.displayName]
    .map(normalized)
    .some((identity) => identity && identities.has(identity));
}

export function normalizePortalPath(path: string): string {
  try {
    return new URL(path, "https://q-nexus.internal").pathname;
  } catch {
    return "/";
  }
}

export function isApplicationOnlyPath(path: string): boolean {
  const normalizedPath = normalizePortalPath(path);
  return (
    normalizedPath === WUZHI_TRACE_APPLICATION_PATH ||
    normalizedPath.startsWith(`${WUZHI_TRACE_APPLICATION_PATH}/`)
  );
}

export function resolvePortalLandingPath(
  requestedPath: string,
  appOnlyAccess: boolean,
): string {
  if (!appOnlyAccess) return requestedPath;
  return isApplicationOnlyPath(requestedPath)
    ? normalizePortalPath(requestedPath)
    : WUZHI_TRACE_APPLICATION_PATH;
}
