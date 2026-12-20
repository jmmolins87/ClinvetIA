import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"

import { dbConnect } from "@/lib/db"
import { User } from "@/models/User"
import { hashPassword } from "@/lib/auth"
import { recordAdminAudit } from "@/lib/admin-audit"
import { AdminUserActionToken } from "@/models/AdminUserActionToken"
import { sendBrevoEmail } from "@/lib/brevo"
import { adminUserResetPasswordEmail } from "@/lib/emails"
import { verifyRecaptchaToken } from "@/lib/recaptcha-server"

const schema = z.object({
  email: z.string().email(),
  recaptchaToken: z.string().min(10),
})

const GENERIC_MESSAGE =
  "Si existe una cuenta activa con ese email, recibirás un correo para restablecer la contraseña."

function resolveAuthServerForgotPasswordUrl() {
  const explicitUrl = process.env.AUTHSERVER_FORGOT_PASSWORD_URL?.trim()
  if (explicitUrl) return explicitUrl

  const baseUrl = process.env.AUTHSERVER_URL?.trim()
  if (!baseUrl) return null

  return `${baseUrl.replace(/\/+$/, "")}/forgot-password`
}

export async function GET(req: NextRequest) {
  const target = resolveAuthServerForgotPasswordUrl()
  const requestUrl = new URL(req.url)
  const email = requestUrl.searchParams.get("email")?.trim()

  if (!target) {
    const loginUrl = new URL("/admin/login", requestUrl.origin)
    loginUrl.searchParams.set("notice", "forgot-password")
    return NextResponse.redirect(loginUrl)
  }

  const redirectUrl = new URL(target)
  if (email) {
    redirectUrl.searchParams.set("email", email)
  }
  return NextResponse.redirect(redirectUrl)
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const parsed = schema.parse(body)
    const email = parsed.email.trim().toLowerCase()
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null

    const recaptcha = await verifyRecaptchaToken({
      token: parsed.recaptchaToken,
      action: "password_reset",
      minScore: 0.5,
      ip,
      userAgent: req.headers.get("user-agent"),
    })
    if (!recaptcha.ok) {
      return NextResponse.json({ error: recaptcha.reason || "reCAPTCHA validation failed" }, { status: 400 })
    }

    await dbConnect()
    const user = await User.findOne({ email })

    if (!user || user.status !== "active" || user.role === "demo") {
      return NextResponse.json({ ok: true, message: GENERIC_MESSAGE })
    }

    const recent = await AdminUserActionToken.findOne({
      type: "reset_user_password",
      status: "pending",
      "payload.targetUserId": user._id,
      createdAt: { $gte: new Date(Date.now() - 15 * 60 * 1000) },
    })
    if (recent) {
      return NextResponse.json({ ok: true, message: GENERIC_MESSAGE })
    }

    const generatedPassword = crypto.randomUUID().replace(/-/g, "").slice(0, 12)
    const token = crypto.randomUUID()
    const expiresAt = new Date()
    expiresAt.setHours(expiresAt.getHours() + 24)

    await AdminUserActionToken.create({
      token,
      type: "reset_user_password",
      status: "pending",
      expiresAt,
      requestedByAdminId: user._id,
      requestedByRole: user.role,
      payload: {
        email: user.email,
        targetUserId: user._id,
        passwordHash: hashPassword(generatedPassword),
      },
    })

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin
    const confirmUrl = `${appUrl.replace(/\/+$/, "")}/admin/confirm-user-action?token=${encodeURIComponent(token)}`
    const supportEmail = process.env.BREVO_REPLY_TO || "info@clinvetia.com"
    const emailResult = await sendBrevoEmail({
      to: [{ email: user.email, name: user.name }],
      subject: "Restablece la contraseña de tu acceso a Clinvetia",
      htmlContent: adminUserResetPasswordEmail({
        brandName: "Clinvetia",
        senderName: "Clinvetia",
        senderEmail: supportEmail,
        senderRole: "system",
        recipientName: user.name,
        recipientEmail: user.email,
        recipientRole: user.role,
        generatedPassword,
        confirmUrl,
        supportEmail,
      }),
      replyTo: { email: supportEmail },
    })

    if (!emailResult.ok) {
      await AdminUserActionToken.deleteOne({ token })
      console.error("forgot password email failed", emailResult.error || "unknown error")
      return NextResponse.json({ ok: true, message: GENERIC_MESSAGE })
    }

    await recordAdminAudit({
      adminId: String(user._id),
      actorLabel: user.email,
      action: "REQUEST_RESET_PASSWORD",
      targetType: "user",
      targetId: String(user._id),
      metadata: { email: user.email, selfService: true, ip, expiresAt: expiresAt.toISOString() },
    })

    return NextResponse.json({ ok: true, message: GENERIC_MESSAGE })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid payload", details: error.flatten() }, { status: 400 })
    }
    console.error("forgot password failed", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Server error" }, { status: 500 })
  }
}
