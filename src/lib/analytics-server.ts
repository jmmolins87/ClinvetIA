import { dbConnect } from "@/lib/db"
import { dayKey, lastDays, type ClickRow, type PageviewRow } from "@/lib/analytics"
import { AnalyticsClick, AnalyticsPageview } from "@/models/AnalyticsDaily"

export async function recordPageview(input: {
  path: string
  referrerGroup: string
  device: string
  isVisit: boolean
}): Promise<void> {
  await dbConnect()
  await AnalyticsPageview.updateOne(
    { day: dayKey(new Date()), path: input.path, referrerGroup: input.referrerGroup, device: input.device },
    { $inc: { views: 1, visits: input.isVisit ? 1 : 0 } },
    { upsert: true }
  )
}

export async function recordClick(input: {
  sourcePath: string
  targetPath: string
  targetHost: string
  kind: string
}): Promise<void> {
  await dbConnect()
  await AnalyticsClick.updateOne(
    {
      day: dayKey(new Date()),
      sourcePath: input.sourcePath,
      targetPath: input.targetPath,
      targetHost: input.targetHost,
      kind: input.kind,
    },
    { $inc: { clicks: 1 } },
    { upsert: true }
  )
}

export interface AnalyticsData {
  pageviews: PageviewRow[]
  clicks: ClickRow[]
}

export async function loadAnalytics(rangeDays: number): Promise<AnalyticsData> {
  const since = lastDays(rangeDays * 2)[0]
  await dbConnect()
  const [pageviews, clicks] = await Promise.all([
    AnalyticsPageview.find({ day: { $gte: since } })
      .select("day path referrerGroup device views visits -_id")
      .lean<PageviewRow[]>(),
    AnalyticsClick.find({ day: { $gte: since } })
      .select("day sourcePath targetPath targetHost kind clicks -_id")
      .lean<ClickRow[]>(),
  ])
  return { pageviews, clicks }
}

export function demoAnalytics(rangeDays: number, today = new Date()): AnalyticsData {
  const days = lastDays(rangeDays * 2, today)
  const pageviews: PageviewRow[] = []
  const clicks: ClickRow[] = []
  const pages = ["/", "/solucion", "/demo", "/contacto", "/calculadora", "/como-funciona"]
  const referrers = ["search", "social", "direct", "other"]
  const devices = ["mobile", "desktop", "tablet"]
  days.forEach((day, index) => {
    pages.forEach((path, pageIndex) => {
      const views = 4 + ((index * 7 + pageIndex * 13) % 29)
      pageviews.push({
        day,
        path,
        referrerGroup: referrers[(index + pageIndex) % referrers.length],
        device: devices[(index + pageIndex) % devices.length],
        views,
        visits: Math.max(1, Math.round(views * 0.7)),
      })
    })
    const kinds: [string, string][] = [
      ["demo", "/demo"],
      ["contact", "/contacto"],
      ["whatsapp", "wa.me"],
      ["calculator", "/calculadora"],
      ["internal", "/solucion"],
    ]
    kinds.forEach(([kind, target], kindIndex) => {
      clicks.push({
        day,
        sourcePath: pages[(index + kindIndex) % pages.length],
        targetPath: target.startsWith("/") ? target : "",
        targetHost: target.startsWith("/") ? "" : target,
        kind,
        clicks: 1 + ((index * 3 + kindIndex * 5) % 11),
      })
    })
  })
  return { pageviews, clicks }
}
