declare global {
  interface Window {
    grecaptcha?: {
      ready: (cb: () => void) => void
      execute: (siteKey: string, options: { action: string }) => Promise<string>
      enterprise?: {
        ready: (cb: () => void) => void
        execute: (siteKey: string, options: { action: string }) => Promise<string>
      }
    }
  }
}

const DEV_BYPASS_TOKEN = "recaptcha-dev-bypass-token"

function shouldBypassRecaptcha() {
  if (typeof window === "undefined") return false
  if (process.env.NODE_ENV === "production") return false

  const hostname = window.location.hostname
  return hostname === "localhost" || hostname === "127.0.0.1"
}

const scriptPromises = new Map<string, Promise<void>>()

function loadRecaptchaScript(siteKey: string, enterprise: boolean): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("No browser environment"))
  if (enterprise ? window.grecaptcha?.enterprise : window.grecaptcha) return Promise.resolve()
  const cached = scriptPromises.get(enterprise ? "enterprise" : "classic")
  if (cached) return cached

  const promise = new Promise<void>((resolve, reject) => {
    const selector = enterprise ? 'script[data-recaptcha="enterprise"]' : 'script[data-recaptcha="classic"]'
    const existing = document.querySelector<HTMLScriptElement>(selector)
    const script = existing ?? document.createElement("script")
    script.addEventListener("load", () => resolve(), { once: true })
    script.addEventListener(
      "error",
      () => {
        scriptPromises.delete(enterprise ? "enterprise" : "classic")
        reject(new Error("Failed to load reCAPTCHA"))
      },
      { once: true },
    )
    if (!existing) {
      const file = enterprise ? "enterprise.js" : "api.js"
      script.src = `https://www.google.com/recaptcha/${file}?render=${encodeURIComponent(siteKey)}`
      script.async = true
      script.defer = true
      script.dataset.recaptcha = enterprise ? "enterprise" : "classic"
      document.head.appendChild(script)
    }
  })
  scriptPromises.set(enterprise ? "enterprise" : "classic", promise)
  return promise
}

async function executeEnterprise(siteKey: string, action: string) {
  await loadRecaptchaScript(siteKey, true)
  const enterprise = window.grecaptcha?.enterprise
  if (!enterprise) throw new Error("reCAPTCHA unavailable")
  return new Promise<string>((resolve, reject) => {
    enterprise.ready(() => {
      enterprise.execute(siteKey, { action }).then(resolve).catch(() => reject(new Error("reCAPTCHA execute failed")))
    })
  })
}

async function executeClassic(siteKey: string, action: string) {
  document.querySelector('script[data-recaptcha="enterprise"]')?.remove()
  ;(window as { grecaptcha?: unknown }).grecaptcha = undefined
  scriptPromises.delete("enterprise")
  await loadRecaptchaScript(siteKey, false)
  const grecaptcha = window.grecaptcha
  if (!grecaptcha) throw new Error("reCAPTCHA unavailable")
  return new Promise<string>((resolve, reject) => {
    grecaptcha.ready(() => {
      grecaptcha.execute(siteKey, { action }).then(resolve).catch(() => reject(new Error("reCAPTCHA execute failed")))
    })
  })
}

export async function getRecaptchaToken(action: string) {
  if (shouldBypassRecaptcha()) {
    return DEV_BYPASS_TOKEN
  }

  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY
  if (!siteKey) {
    if (process.env.NODE_ENV !== "production") {
      return DEV_BYPASS_TOKEN
    }
    throw new Error("Missing NEXT_PUBLIC_RECAPTCHA_SITE_KEY")
  }

  let token = ""
  try {
    token = await executeEnterprise(siteKey, action)
  } catch {
    token = await executeClassic(siteKey, action)
  }

  if (!token) {
    throw new Error("reCAPTCHA token not generated")
  }

  return token
}
