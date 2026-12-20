import { NextResponse } from "next/server"

import { dbConnect } from "@/lib/db"

export const dynamic = "force-dynamic"

export async function GET() {
  const checks = {
    databaseConfigured: Boolean(process.env.MONGODB_URI?.trim()),
    databaseConnected: false,
    emailConfigured: Boolean(process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL),
    recaptchaConfigured: Boolean(
      process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY &&
        (process.env.RECAPTCHA_SECRET_KEY ||
          (process.env.RECAPTCHA_ENTERPRISE_PROJECT_ID && process.env.RECAPTCHA_ENTERPRISE_API_KEY)),
    ),
  }

  try {
    const conn = await dbConnect()
    await conn.connection.db?.admin().ping()
    checks.databaseConnected = true
  } catch (error) {
    console.error("health check database failed", error instanceof Error ? error.message : error)
  }

  const ok = checks.databaseConnected && checks.recaptchaConfigured
  return NextResponse.json({ ok, checks }, { status: ok ? 200 : 503 })
}
