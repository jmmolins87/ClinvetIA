import { createHash } from "node:crypto"

import { getAdminCookieName } from "@/lib/admin-auth"
import {
  classifyClickKind,
  classifyReferrer,
  deviceFromUserAgent,
  hasAnalyticsConsent,
  isBotUserAgent,
  isClickKind,
  normalizeTrackedPath,
} from "@/lib/analytics"
import { recordClick, recordPageview } from "@/lib/analytics-server"

const buckets = new Map<string, { count: number; resetAt: number }>()
const RATE_LIMIT = 120
const RATE_WINDOW_MS = 60_000

function rateLimited(request: Request): boolean {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown"
  const key = createHash("sha256").update(ip).digest("hex")
  const now = Date.now()
  const bucket = buckets.get(key)
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS })
    if (buckets.size > 5000) buckets.clear()
    return false
  }
  bucket.count += 1
  return bucket.count > RATE_LIMIT
}

function noContent(status = 204) {
  return new Response(null, { status, headers: { "cache-control": "no-store" } })
}

export async function POST(request: Request) {
  const url = new URL(request.url)
  const origin = request.headers.get("origin")
  if (origin) {
    try {
      if (new URL(origin).host !== url.host) return noContent(403)
    } catch {
      return noContent(403)
    }
  }
  if (rateLimited(request)) return noContent(429)
  if (isBotUserAgent(request.headers.get("user-agent"))) return noContent()
  if (request.headers.get("dnt") === "1" || request.headers.get("sec-gpc") === "1") return noContent()
  if (!hasAnalyticsConsent(request.headers.get("cookie"))) return noContent()

  let payload: Record<string, unknown>
  try {
    const text = await request.text()
    if (text.length > 4096) return noContent(413)
    payload = JSON.parse(text) as Record<string, unknown>
  } catch {
    return noContent(400)
  }

  const path = normalizeTrackedPath(payload.path)
  if (!path) return noContent()

  const cookieHeader = request.headers.get("cookie") ?? ""
  const adminCookie = `${getAdminCookieName()}=`
  if (cookieHeader.split(";").some((part) => part.trim().startsWith(adminCookie))) return noContent()

  if (payload.type === "pageview") {
    await recordPageview({
      path,
      referrerGroup: classifyReferrer(
        typeof payload.referrer === "string" ? payload.referrer.slice(0, 500) : null,
        url.hostname
      ),
      device: deviceFromUserAgent(request.headers.get("user-agent")),
      isVisit: payload.isVisit === true,
    }).catch(() => undefined)
    return noContent()
  }

  if (payload.type === "click") {
    const target = typeof payload.target === "string" ? payload.target.slice(0, 500) : ""
    if (!target) return noContent()
    let targetUrl: URL
    try {
      targetUrl = new URL(target)
    } catch {
      return noContent()
    }
    const kind = isClickKind(payload.kind) ? payload.kind : classifyClickKind(targetUrl.toString(), url.hostname)
    if (!kind) return noContent()
    const isWeb = ["https:", "http:"].includes(targetUrl.protocol)
    await recordClick({
      sourcePath: path,
      targetPath: isWeb && targetUrl.hostname.toLowerCase() === url.hostname.toLowerCase()
        ? (normalizeTrackedPath(targetUrl.pathname) ?? targetUrl.pathname.slice(0, 200))
        : "",
      targetHost: isWeb ? targetUrl.hostname.toLowerCase().slice(0, 200) : targetUrl.protocol.replace(":", ""),
      kind,
    }).catch(() => undefined)
    return noContent()
  }

  return noContent(400)
}
