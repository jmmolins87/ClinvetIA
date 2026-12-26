import { NextResponse } from "next/server"

import { requireAdmin } from "@/lib/admin-auth"
import { buildControlIdeas, parseRangeDays, summarizeClicks, summarizeTraffic } from "@/lib/analytics"
import { demoAnalytics, loadAnalytics } from "@/lib/analytics-server"

export async function GET(req: Request) {
  const auth = await requireAdmin(req)
  if (!auth.ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const role = auth.data.admin.role
  const days = parseRangeDays(new URL(req.url).searchParams.get("days"))

  if (role !== "superadmin" && role !== "admin" && role !== "demo") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const mode = role === "demo" ? "demo" : "real"
  let data
  try {
    data = mode === "demo" ? demoAnalytics(days) : await loadAnalytics(days)
  } catch {
    return NextResponse.json({ error: "Analytics unavailable" }, { status: 503 })
  }

  const traffic = summarizeTraffic(data.pageviews, days)
  const clicks = summarizeClicks(data.clicks, days)

  return NextResponse.json(
    { mode, days, traffic, clicks, ideas: buildControlIdeas(traffic, clicks) },
    { headers: { "cache-control": "no-store" } }
  )
}
