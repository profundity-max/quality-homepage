import { redirect } from "next/navigation";

import {
  isApplicationOnlyMember,
  normalizePortalPath,
  resolvePortalLandingPath,
} from "@/modules/portal-access";

import { loginPath, passwordChangePath } from "./return-path";
import { getCurrentSession } from "./session";

export async function requirePortalSession(requestedPath: string) {
  const session = await getCurrentSession();
  if (!session) redirect(loginPath(requestedPath));
  if (session.mustChangePassword) redirect(passwordChangePath(requestedPath));
  const appOnlyAccess = isApplicationOnlyMember(session.member);
  const landingPath = resolvePortalLandingPath(requestedPath, appOnlyAccess);
  if (appOnlyAccess && landingPath !== normalizePortalPath(requestedPath)) {
    redirect(landingPath);
  }
  return session;
}
