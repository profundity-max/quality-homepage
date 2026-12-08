import { recordApplicationLaunch } from "@/modules/learning-stats/center-activity";
import { NextResponse } from "next/server";

import { loginPath } from "../../../return-path";
import { getCurrentSession } from "../../../session";
import { isApplicationOnlyMember } from "@/modules/portal-access";

const dashboardUrl = "http://192.168.87.214:30112/quality/ipqc-timeliness";
const privateHeaders = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(request: Request): Promise<NextResponse> {
  const session = await getCurrentSession();
  if (!session) {
    return new NextResponse(null, {
      status: 307,
      headers: {
        ...privateHeaders,
        Location: loginPath("/apps/ipqc-timeliness/launch"),
      },
    });
  }
  if (isApplicationOnlyMember(session.member)) {
    return new NextResponse("账号仅允许访问物资申领与消耗追溯应用", {
      status: 403,
      headers: privateHeaders,
    });
  }

  await recordApplicationLaunch(request, session, "ipqc-timeliness");
  return new NextResponse(null, {
    status: 302,
    headers: {
      ...privateHeaders,
      Location: dashboardUrl,
    },
  });
}
