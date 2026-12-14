import { NextResponse } from "next/server";
import { getPreMatchNews } from "@/src/lib/free-match-news";
import { checkRateLimit, rateLimitHeaders } from "@/src/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = await checkRateLimit(request, { keyPrefix: "match-news", limit: 30, windowMs: 5 * 60_000 });
  if (!limited.ok) {
    return NextResponse.json(
      { ok: false, error: "赛前资讯请求过于频繁，请稍后再试。" },
      { status: 429, headers: rateLimitHeaders(limited) }
    );
  }

  const url = new URL(request.url);
  const teamA = (url.searchParams.get("teamA") ?? "").trim().slice(0, 80);
  const teamB = (url.searchParams.get("teamB") ?? "").trim().slice(0, 80);
  if (teamA.length < 2 || teamB.length < 2) {
    return NextResponse.json(
      { ok: false, error: "需要提供 teamA 和 teamB 参数。" },
      { status: 400, headers: rateLimitHeaders(limited) }
    );
  }

  try {
    const feed = await getPreMatchNews(teamA, teamB);
    return NextResponse.json(feed, {
      headers: {
        ...rateLimitHeaders(limited),
        "Cache-Control": "public, max-age=120, stale-while-revalidate=300"
      }
    });
  } catch {
    return NextResponse.json(
      { ok: true, teamA, teamB, fetchedAt: new Date().toISOString(), sources: [], items: [] },
      { headers: rateLimitHeaders(limited) }
    );
  }
}
