"use client"

import { usePathname } from "next/navigation"
import { useEffect, useRef } from "react"

import { ANALYTICS_CONSENT_EVENT, hasAnalyticsConsent, isExcludedPath } from "@/lib/analytics"

const VISIT_KEY = "clinvetia-analytics-visit"

function analyticsAccepted(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean }
  if (nav.doNotTrack === "1" || nav.globalPrivacyControl) return false
  if (hasAnalyticsConsent(document.cookie)) return true
  try {
    const stored = window.localStorage.getItem("cookie_consent")
    if (!stored) return false
    return (JSON.parse(stored) as { analytics?: unknown }).analytics === true
  } catch {
    return false
  }
}

function send(payload: Record<string, unknown>) {
  const body = JSON.stringify(payload)
  if (navigator.sendBeacon) {
    navigator.sendBeacon("/api/analytics", new Blob([body], { type: "application/json" }))
  } else {
    void fetch("/api/analytics", {
      method: "POST",
      body,
      headers: { "content-type": "application/json" },
      keepalive: true,
    }).catch(() => undefined)
  }
}

export function AnalyticsTracker() {
  const pathname = usePathname()
  const lastTracked = useRef<string | null>(null)

  useEffect(() => {
    if (!pathname || isExcludedPath(pathname)) return

    const trackPageview = () => {
      if (!analyticsAccepted()) return
      if (lastTracked.current === pathname) return
      lastTracked.current = pathname
      let isVisit = false
      try {
        if (!window.sessionStorage.getItem(VISIT_KEY)) {
          window.sessionStorage.setItem(VISIT_KEY, "1")
          isVisit = true
        }
      } catch {
        isVisit = false
      }
      send({ type: "pageview", path: pathname, referrer: document.referrer || null, isVisit })
    }

    trackPageview()
    window.addEventListener(ANALYTICS_CONSENT_EVENT, trackPageview)
    return () => window.removeEventListener(ANALYTICS_CONSENT_EVENT, trackPageview)
  }, [pathname])

  useEffect(() => {
    if (!pathname || isExcludedPath(pathname)) return
    const onClick = (event: MouseEvent) => {
      if (!analyticsAccepted()) return
      const target = event.target as HTMLElement | null
      const marked = target?.closest?.("[data-analytics-click]") as HTMLElement | null
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null
      const kind = marked?.dataset.analyticsClick
      const href = anchor?.href ?? marked?.dataset.analyticsTarget
      if (!href) return
      if (!href.startsWith("http") && !href.startsWith("mailto:") && !href.startsWith("tel:")) return
      send({ type: "click", path: pathname, target: href, ...(kind ? { kind } : {}) })
    }
    document.addEventListener("click", onClick, { capture: true })
    return () => document.removeEventListener("click", onClick, { capture: true })
  }, [pathname])

  return null
}
