import { recordApplicationLaunch } from "@/modules/learning-stats/center-activity";
import { NextResponse } from "next/server";

import { loginPath } from "../../../return-path";
import { getCurrentSession } from "../../../session";
import { isApplicationOnlyMember } from "@/modules/portal-access";

const dashboardUrl = "http://192.168.88.11:7777/ProcessSPCMonitor";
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
        Location: loginPath("/apps/spc-ctq-monitor/launch"),
      },
    });
  }
  if (isApplicationOnlyMember(session.member)) {
    return new NextResponse("账号仅允许访问物资申领与消耗追溯应用", {
      status: 403,
      headers: privateHeaders,
    });
  }

  await recordApplicationLaunch(request, session, "spc-ctq-monitor");
  return new NextResponse(null, {
    status: 302,
    headers: {
      ...privateHeaders,
      Location: dashboardUrl,
    },
  });
}
