import { readFile } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { getCurrentSession } from "@/app/session";
import { loginPath } from "@/app/return-path";
import { recordApplicationLaunch } from "@/modules/learning-stats/center-activity";
import {
  getFlatnessHeatmapProjectDefinition,
  isFlatnessHeatmapProjectId,
} from "@/modules/flatness-heatmap";
import { isApplicationOnlyMember } from "@/modules/portal-access";

const privateHeaders = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ project: string }> },
): Promise<NextResponse> {
  const session = await getCurrentSession();
  if (!session) {
    return new NextResponse(null, {
      status: 307,
      headers: {
        ...privateHeaders,
        Location: loginPath(new URL(request.url).pathname),
      },
    });
  }
  if (isApplicationOnlyMember(session.member)) {
    return new NextResponse("账号仅允许访问物资申领与消耗追溯应用", {
      status: 403,
      headers: privateHeaders,
    });
  }

  const { project } = await params;
  if (!isFlatnessHeatmapProjectId(project)) {
    return new NextResponse("未找到热力图项目", {
      status: 404,
      headers: privateHeaders,
    });
  }

  try {
    const definition = getFlatnessHeatmapProjectDefinition(project);
    const html = await readFile(
      path.join(
        process.cwd(),
        "app-assets",
        "flatness-heatmap",
        definition.file,
      ),
      "utf8",
    );
    await recordApplicationLaunch(request, session, "flatness-heatmap");
    return new NextResponse(html, {
      headers: {
        ...privateHeaders,
        "Content-Type": "text/html; charset=utf-8",
      },
    });
  } catch (error) {
    console.error("Flatness heatmap response failed", error);
    return new NextResponse("热力图工具暂时不可用", {
      status: 500,
      headers: privateHeaders,
    });
  }
}
