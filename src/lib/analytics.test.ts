import { describe, expect, it } from "vitest"

import {
  buildControlIdeas,
  classifyClickKind,
  classifyReferrer,
  clicksPer100Views,
  deviceFromUserAgent,
  hasAnalyticsConsent,
  isBotUserAgent,
  isExcludedPath,
  lastDays,
  normalizeTrackedPath,
  parseRangeDays,
  percentChange,
  summarizeClicks,
  summarizeTraffic,
  type ClickRow,
  type PageviewRow,
} from "./analytics"

const HOST = "clinvetia.com"
const TODAY = new Date("2026-12-26T12:00:00Z")

describe("consent and exclusions", () => {
  it("only counts visitors who accepted the analytics category", () => {
    expect(hasAnalyticsConsent("cookie_analytics=1; cookie_consent=all")).toBe(true)
    expect(hasAnalyticsConsent("cookie_analytics=0")).toBe(false)
    expect(hasAnalyticsConsent("cookie_consent=all")).toBe(false)
    expect(hasAnalyticsConsent("")).toBe(false)
    expect(hasAnalyticsConsent(null)).toBe(false)
  })

  it("excludes admin and api paths", () => {
    expect(isExcludedPath("/admin")).toBe(true)
    expect(isExcludedPath("/admin/estadisticas")).toBe(true)
    expect(isExcludedPath("/api/analytics")).toBe(true)
    expect(isExcludedPath("/demo")).toBe(false)
    expect(normalizeTrackedPath("/admin/dashboard")).toBeNull()
    expect(normalizeTrackedPath("/solucion?x=1#y")).toBe("/solucion")
    expect(normalizeTrackedPath("/")).toBe("/")
    expect(normalizeTrackedPath("https://evil.example/")).toBeNull()
    expect(normalizeTrackedPath(42)).toBeNull()
  })

  it("detects bots", () => {
    expect(isBotUserAgent("Googlebot/2.1")).toBe(true)
    expect(isBotUserAgent("Mozilla/5.0 (compatible; bingbot/2.0)")).toBe(true)
    expect(isBotUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe(false)
    expect(isBotUserAgent(null)).toBe(false)
  })
})

describe("classification", () => {
  it("groups referrers without storing them", () => {
    expect(classifyReferrer(null, HOST)).toBe("direct")
    expect(classifyReferrer("https://www.google.es/search?q=clinvetia", HOST)).toBe("search")
    expect(classifyReferrer("https://www.instagram.com/clinvetia", HOST)).toBe("social")
    expect(classifyReferrer("https://clinvetia.com/solucion", HOST)).toBe("direct")
    expect(classifyReferrer("https://example.org/post", HOST)).toBe("other")
    expect(classifyReferrer("not a url", HOST)).toBe("direct")
  })

  it("classifies devices from the user agent only", () => {
    expect(deviceFromUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Mobile")).toBe("mobile")
    expect(deviceFromUserAgent("Mozilla/5.0 (iPad; CPU OS 18_0)")).toBe("tablet")
    expect(deviceFromUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X)")).toBe("desktop")
  })

  it("classifies clicks by type", () => {
    expect(classifyClickKind("https://clinvetia.com/demo", HOST)).toBe("demo")
    expect(classifyClickKind("https://clinvetia.com/contacto", HOST)).toBe("contact")
    expect(classifyClickKind("https://clinvetia.com/calculadora", HOST)).toBe("calculator")
    expect(classifyClickKind("https://clinvetia.com/admin/login", HOST)).toBe("login")
    expect(classifyClickKind("https://clinvetia.com/solucion", HOST)).toBe("internal")
    expect(classifyClickKind("https://wa.me/34600000000", HOST)).toBe("whatsapp")
    expect(classifyClickKind("mailto:hola@clinvetia.com", HOST)).toBe("email")
    expect(classifyClickKind("tel:+34600000000", HOST)).toBe("phone")
    expect(classifyClickKind("https://example.org/", HOST)).toBe("external")
    expect(classifyClickKind("javascript:alert(1)", HOST)).toBeNull()
  })
})

describe("summaries", () => {
  const pageviews: PageviewRow[] = [
    { day: "2026-12-26", path: "/", referrerGroup: "search", device: "mobile", views: 10, visits: 8 },
    { day: "2026-12-26", path: "/demo", referrerGroup: "social", device: "desktop", views: 4, visits: 3 },
    { day: "2026-12-20", path: "/", referrerGroup: "direct", device: "mobile", views: 6, visits: 5 },
    { day: "2026-12-10", path: "/", referrerGroup: "search", device: "mobile", views: 100, visits: 90 },
  ]
  const clicks: ClickRow[] = [
    { day: "2026-12-26", sourcePath: "/", targetPath: "/demo", targetHost: HOST, kind: "demo", clicks: 3 },
    { day: "2026-12-26", sourcePath: "/", targetPath: "", targetHost: "wa.me", kind: "whatsapp", clicks: 2 },
    { day: "2026-12-10", sourcePath: "/", targetPath: "/contacto", targetHost: HOST, kind: "contact", clicks: 50 },
  ]

  it("summarizes the last 7 days against the previous 7", () => {
    const traffic = summarizeTraffic(pageviews, 7, TODAY)
    expect(traffic.totalViews).toBe(20)
    expect(traffic.totalVisits).toBe(16)
    expect(traffic.previousViews).toBe(0)
    expect(traffic.series).toHaveLength(7)
    expect(traffic.topPages[0]).toEqual({ name: "/", total: 16 })
    expect(traffic.devices[0]).toEqual({ name: "mobile", total: 16 })
    expect(traffic.referrers.map((row) => row.name)).toContain("search")
  })

  it("summarizes clicks by kind, source and target", () => {
    const summary = summarizeClicks(clicks, 7, TODAY)
    expect(summary.totalClicks).toBe(5)
    expect(summary.byKind[0]).toEqual({ name: "demo", total: 3 })
    expect(summary.bySource[0]).toEqual({ name: "/", total: 5 })
    expect(summary.byTarget.map((row) => row.name)).toContain("wa.me")
  })

  it("builds control ideas from the data", () => {
    const ideas = buildControlIdeas(summarizeTraffic(pageviews, 7, TODAY), summarizeClicks(clicks, 7, TODAY))
    expect(ideas.length).toBeGreaterThanOrEqual(4)
    expect(ideas.join(" ")).toContain("demo")
    expect(ideas.join(" ")).toContain("Móvil")
  })

  it("explains the empty state instead of inventing data", () => {
    const ideas = buildControlIdeas(summarizeTraffic([], 30, TODAY), summarizeClicks([], 30, TODAY))
    expect(ideas[0]).toContain("Todavía no hay visitas medidas")
  })

  it("parses ranges and computes changes", () => {
    expect(parseRangeDays("7")).toBe(7)
    expect(parseRangeDays("90")).toBe(90)
    expect(parseRangeDays("12")).toBe(30)
    expect(parseRangeDays(null)).toBe(30)
    expect(lastDays(3, TODAY)).toEqual(["2026-12-24", "2026-12-25", "2026-12-26"])
    expect(percentChange(150, 100)).toBe(50)
    expect(percentChange(0, 0)).toBe(0)
    expect(percentChange(5, 0)).toBeNull()
    expect(clicksPer100Views(5, 20)).toBe(25)
    expect(clicksPer100Views(5, 0)).toBe(0)
  })
})
