export type ReferrerGroup = "direct" | "search" | "social" | "other"
export type DeviceKind = "mobile" | "tablet" | "desktop"
export type ClickKind =
  | "demo"
  | "contact"
  | "whatsapp"
  | "email"
  | "phone"
  | "calculator"
  | "login"
  | "internal"
  | "external"

export const CLICK_KINDS: readonly ClickKind[] = [
  "demo",
  "contact",
  "whatsapp",
  "email",
  "phone",
  "calculator",
  "login",
  "internal",
  "external",
]

export const ANALYTICS_CONSENT_EVENT = "clinvetia:cookie-consent-changed"

export interface PageviewRow {
  day: string
  path: string
  referrerGroup: string
  device: string
  views: number
  visits: number
}

export interface ClickRow {
  day: string
  sourcePath: string
  targetPath: string
  targetHost: string
  kind: string
  clicks: number
}

const SEARCH_HOSTS = ["google.", "bing.com", "duckduckgo.com", "yahoo.", "ecosia.org", "brave.com", "startpage.com"]
const SOCIAL_HOSTS = [
  "facebook.com",
  "instagram.com",
  "linkedin.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "youtu.be",
  "tiktok.com",
  "whatsapp.com",
  "telegram.org",
  "t.me",
  "threads.net",
  "bsky.app",
]

export function classifyReferrer(referrer: string | null | undefined, siteHost: string): ReferrerGroup {
  if (!referrer) return "direct"
  let host: string
  try {
    host = new URL(referrer).hostname.toLowerCase()
  } catch {
    return "direct"
  }
  if (!host || host === siteHost.toLowerCase()) return "direct"
  if (SEARCH_HOSTS.some((part) => host.includes(part))) return "search"
  if (SOCIAL_HOSTS.some((part) => host === part || host.endsWith(`.${part}`))) return "social"
  return "other"
}

export function deviceFromUserAgent(userAgent: string | null | undefined): DeviceKind {
  const ua = (userAgent ?? "").toLowerCase()
  if (/ipad|tablet|playbook|silk/.test(ua) || (/android/.test(ua) && !/mobile/.test(ua))) return "tablet"
  if (/mobi|iphone|ipod|android|windows phone/.test(ua)) return "mobile"
  return "desktop"
}

const BOT_PATTERN =
  /bot|crawler|spider|slurp|headless|lighthouse|pagespeed|pingdom|uptime|monitor|curl|wget|python-requests|axios|node-fetch/i

export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  return BOT_PATTERN.test(userAgent ?? "")
}

export function isExcludedPath(path: string): boolean {
  return path === "/admin" || path.startsWith("/admin/") || path.startsWith("/api/")
}

export function normalizeTrackedPath(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 300) return null
  const path = value.split(/[?#]/)[0]
  if (!/^\/(?:[a-z0-9\-._~!$&'()*+,;=:@%]+\/?)*$/i.test(path)) return null
  if (isExcludedPath(path)) return null
  return path.length > 1 ? path.replace(/\/$/, "") : path
}

export function hasAnalyticsConsent(cookieHeader: string | null | undefined): boolean {
  if (!cookieHeader) return false
  return cookieHeader
    .split(";")
    .some((part) => {
      const [name, ...rest] = part.trim().split("=")
      return name === "cookie_analytics" && rest.join("=") === "1"
    })
}

export function classifyClickKind(targetUrl: string, siteHost: string): ClickKind | null {
  let url: URL
  try {
    url = new URL(targetUrl)
  } catch {
    return null
  }
  if (url.protocol === "mailto:") return "email"
  if (url.protocol === "tel:") return "phone"
  if (!["https:", "http:"].includes(url.protocol)) return null
  const host = url.hostname.toLowerCase()
  if (host === "wa.me" || host.endsWith(".whatsapp.com") || host === "whatsapp.com" || host === "api.whatsapp.com") {
    return "whatsapp"
  }
  if (host !== siteHost.toLowerCase()) return "external"
  const path = url.pathname.replace(/\/$/, "") || "/"
  if (path === "/demo" || path.startsWith("/demo/")) return "demo"
  if (path === "/contacto" || path.startsWith("/contacto/")) return "contact"
  if (path === "/calculadora" || path.startsWith("/calculadora/")) return "calculator"
  if (path === "/admin/login") return "login"
  return "internal"
}

export function isClickKind(value: unknown): value is ClickKind {
  return typeof value === "string" && (CLICK_KINDS as readonly string[]).includes(value)
}

export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function lastDays(count: number, today = new Date()): string[] {
  const days: string[] = []
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset))
    days.push(dayKey(date))
  }
  return days
}

export function parseRangeDays(value: string | string[] | null | undefined): 7 | 30 | 90 {
  return value === "7" ? 7 : value === "90" ? 90 : 30
}

function sumBy<T>(rows: readonly T[], key: (row: T) => string, value: (row: T) => number) {
  const totals = new Map<string, number>()
  for (const row of rows) totals.set(key(row), (totals.get(key(row)) ?? 0) + value(row))
  return [...totals.entries()].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total)
}

export interface TrafficSummary {
  series: { day: string; views: number; visits: number }[]
  totalViews: number
  totalVisits: number
  previousViews: number
  previousVisits: number
  topPages: { name: string; total: number }[]
  referrers: { name: string; total: number }[]
  devices: { name: string; total: number }[]
}

export function summarizeTraffic(rows: readonly PageviewRow[], rangeDays: number, today = new Date()): TrafficSummary {
  const days = lastDays(rangeDays, today)
  const previousDays = lastDays(rangeDays * 2, today).slice(0, rangeDays)
  const inRange = rows.filter((row) => days.includes(row.day))
  const previous = rows.filter((row) => previousDays.includes(row.day))
  return {
    series: days.map((day) => ({
      day,
      views: inRange.filter((row) => row.day === day).reduce((sum, row) => sum + row.views, 0),
      visits: inRange.filter((row) => row.day === day).reduce((sum, row) => sum + row.visits, 0),
    })),
    totalViews: inRange.reduce((sum, row) => sum + row.views, 0),
    totalVisits: inRange.reduce((sum, row) => sum + row.visits, 0),
    previousViews: previous.reduce((sum, row) => sum + row.views, 0),
    previousVisits: previous.reduce((sum, row) => sum + row.visits, 0),
    topPages: sumBy(inRange, (row) => row.path, (row) => row.views).slice(0, 15),
    referrers: sumBy(inRange, (row) => row.referrerGroup, (row) => row.views),
    devices: sumBy(inRange, (row) => row.device, (row) => row.views),
  }
}

export interface ClickSummary {
  series: { day: string; clicks: number }[]
  totalClicks: number
  previousClicks: number
  byKind: { name: string; total: number }[]
  bySource: { name: string; total: number }[]
  byTarget: { name: string; total: number }[]
}

export function summarizeClicks(rows: readonly ClickRow[], rangeDays: number, today = new Date()): ClickSummary {
  const days = lastDays(rangeDays, today)
  const previousDays = lastDays(rangeDays * 2, today).slice(0, rangeDays)
  const inRange = rows.filter((row) => days.includes(row.day))
  return {
    series: days.map((day) => ({
      day,
      clicks: inRange.filter((row) => row.day === day).reduce((sum, row) => sum + row.clicks, 0),
    })),
    totalClicks: inRange.reduce((sum, row) => sum + row.clicks, 0),
    previousClicks: rows.filter((row) => previousDays.includes(row.day)).reduce((sum, row) => sum + row.clicks, 0),
    byKind: sumBy(inRange, (row) => row.kind, (row) => row.clicks),
    bySource: sumBy(inRange, (row) => row.sourcePath, (row) => row.clicks).slice(0, 15),
    byTarget: sumBy(inRange, (row) => row.targetPath || row.targetHost, (row) => row.clicks).slice(0, 15),
  }
}

export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return Math.round(((current - previous) / previous) * 100)
}

export function clicksPer100Views(clicks: number, views: number): number {
  if (views <= 0) return 0
  return Math.round((clicks / views) * 1000) / 10
}

function share(part: number, total: number): number {
  return total <= 0 ? 0 : Math.round((part / total) * 100)
}

export function buildControlIdeas(traffic: TrafficSummary, clicks: ClickSummary): string[] {
  const ideas: string[] = []
  if (traffic.totalViews === 0) {
    return [
      "Todavía no hay visitas medidas: solo cuentan las personas que aceptan las cookies analíticas, así que revisa que el banner se vea bien en móvil y escritorio.",
      "Comprueba dentro de unos días si empiezan a entrar visitas y desde qué origen llegan.",
    ]
  }
  const kindTotal = (kind: ClickKind) => clicks.byKind.find((row) => row.name === kind)?.total ?? 0
  const demoClicks = kindTotal("demo")
  const contactClicks = kindTotal("contact") + kindTotal("whatsapp") + kindTotal("email") + kindTotal("phone")
  ideas.push(
    `Conversión a demo: ${demoClicks} clics a la demo por ${traffic.totalViews} páginas vistas (${clicksPer100Views(demoClicks, traffic.totalViews)} por cada 100). Si baja, revisa el botón de demo de la portada y de las páginas más vistas.`,
  )
  ideas.push(
    `Contacto directo: ${contactClicks} clics (contacto, WhatsApp, correo y teléfono), el ${share(contactClicks, clicks.totalClicks)} % de todos los clics. Vigila que WhatsApp y contacto sigan visibles sin hacer scroll en móvil.`,
  )
  const topPage = traffic.topPages[0]
  if (topPage) {
    ideas.push(
      `Página que más tira: ${topPage.name} concentra el ${share(topPage.total, traffic.totalViews)} % de las páginas vistas. Es la primera a revisar si cambias textos o llamadas a la acción.`,
    )
  }
  const mobile = traffic.devices.find((row) => row.name === "mobile")?.total ?? 0
  ideas.push(
    `Móvil: el ${share(mobile, traffic.totalViews)} % de las páginas vistas viene del móvil. Prueba en un teléfono real la portada, la demo y el contacto cada vez que toques el diseño.`,
  )
  const search = traffic.referrers.find((row) => row.name === "search")?.total ?? 0
  const social = traffic.referrers.find((row) => row.name === "social")?.total ?? 0
  ideas.push(
    `Origen: buscadores ${share(search, traffic.totalViews)} % y redes sociales ${share(social, traffic.totalViews)} % de las páginas vistas. Si publicas en Instagram o LinkedIn, mira aquí si se nota en los días siguientes.`,
  )
  const change = percentChange(traffic.totalVisits, traffic.previousVisits)
  if (change !== null && traffic.previousVisits > 0) {
    ideas.push(
      change >= 0
        ? `Tendencia: las visitas suben un ${change} % frente al periodo anterior. Anota qué publicaste o cambiaste para repetir lo que funciona.`
        : `Tendencia: las visitas bajan un ${Math.abs(change)} % frente al periodo anterior. Revisa si alguna página dejó de recibir tráfico de buscadores o redes.`,
    )
  }
  return ideas
}
