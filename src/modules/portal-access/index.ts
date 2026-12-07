export const WUZHI_TRACE_APPLICATION_PATH = "/apps/wuzhi-trace";

export function normalizePortalPath(path: string): string {
  try {
    return new URL(path, "https://q-nexus.internal").pathname;
  } catch {
    return "/";
  }
}

export function isApplicationOnlyPath(path: string): boolean {
  const normalized = normalizePortalPath(path);
  return (
    normalized === WUZHI_TRACE_APPLICATION_PATH ||
    normalized.startsWith(`${WUZHI_TRACE_APPLICATION_PATH}/`)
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
