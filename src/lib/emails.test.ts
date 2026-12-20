import { describe, expect, it } from "vitest"
import {
  adminUserInviteEmail,
  adminUserResetPasswordEmail,
  bookingConfirmationEmail,
  contactConfirmationEmail,
  customerReplyEmail,
  internalLeadNotificationEmail,
  leadSummaryEmail,
} from "./emails"

const brand = { brandName: "ClinvetIA", supportEmail: "info@clinvetia.com" }

describe("bookingConfirmationEmail", () => {
  it("includes name, date, time and duration", () => {
    const html = bookingConfirmationEmail({
      ...brand,
      name: "Lucía",
      dateLabel: "lunes 21 de diciembre",
      timeLabel: "09:30",
      duration: 30,
    })
    expect(html).toContain("Tu demo está confirmada")
    expect(html).toContain("Hola Lucía")
    expect(html).toContain("lunes 21 de diciembre")
    expect(html).toContain("09:30 · 30 min")
    expect(html).toContain("info@clinvetia.com")
  })
})

describe("contactConfirmationEmail", () => {
  it("greets the sender and promises a reply", () => {
    const html = contactConfirmationEmail({ ...brand, name: "Marco" })
    expect(html).toContain("Hemos recibido tu mensaje")
    expect(html).toContain("Hola Marco")
    expect(html).toContain("menos de 24 horas")
  })
})

describe("internalLeadNotificationEmail", () => {
  const lead = {
    brandName: "ClinvetIA",
    nombre: "Lucía",
    email: "lucia@example.com",
    telefono: "600123123",
    clinica: "Clínica Vet Sur",
    mensaje: "Quiero una demo",
  }

  it("renders contact data, booking and ROI when present", () => {
    const html = internalLeadNotificationEmail({
      ...lead,
      booking: { bookingId: "abc", dateLabel: "21/12/2026", timeLabel: "09:30", duration: 30 },
      roi: { monthlyPatients: 120, averageTicket: 65, conversionLoss: 20, roi: 340 },
    })
    expect(html).toContain("Nuevo lead recibido")
    expect(html).toContain("Clínica Vet Sur")
    expect(html).toContain("Reserva demo")
    expect(html).toContain("21/12/2026")
    expect(html).toContain("120")
    expect(html).toContain("65€")
    expect(html).toContain("20%")
    expect(html).toContain("340%")
  })

  it("omits the booking block and shows dashes without booking or ROI", () => {
    const html = internalLeadNotificationEmail({ ...lead, booking: null, roi: null })
    expect(html).not.toContain("Reserva demo")
    expect(html).toContain("Resumen ROI")
    expect(html).not.toContain("€")
  })
})

describe("leadSummaryEmail", () => {
  const summary = {
    ...brand,
    nombre: "Lucía",
    email: "lucia@example.com",
    telefono: "600123123",
    clinica: "Clínica Vet Sur",
    mensaje: "Quiero una demo",
  }

  it("includes booking, meeting link and ROI", () => {
    const html = leadSummaryEmail({
      ...summary,
      booking: {
        dateLabel: "21/12/2026",
        timeLabel: "09:30",
        duration: 30,
        meetingLink: "https://meet.google.com/abc-defg-hij",
      },
      roi: { monthlyPatients: 120, averageTicket: 65, conversionLoss: 20, roi: 340 },
    })
    expect(html).toContain("Resumen de tu solicitud")
    expect(html).toContain("https://meet.google.com/abc-defg-hij")
    expect(html).toContain("65€")
    expect(html).toContain("340%")
  })

  it("omits booking and meeting link when absent", () => {
    const html = leadSummaryEmail({ ...summary, booking: null })
    expect(html).not.toContain("Resumen demo")
    expect(html).not.toContain("Google Meet")
    const withoutLink = leadSummaryEmail({
      ...summary,
      booking: { dateLabel: "21/12/2026", timeLabel: "09:30", duration: 30 },
    })
    expect(withoutLink).toContain("Resumen demo")
    expect(withoutLink).not.toContain("Google Meet")
  })
})

describe("adminUserInviteEmail", () => {
  const invite = {
    ...brand,
    senderName: "Juanma",
    senderEmail: "admin@clinvetia.com",
    senderRole: "superadmin",
    recipientName: "Lucía",
    recipientEmail: "lucia@clinvetia.com",
    role: "manager",
    generatedPassword: "ClaveTemporal1",
    confirmUrl: "https://www.clinvetia.com/admin/confirm?token=abc",
  }

  it("includes role, credentials and confirmation link", () => {
    const html = adminUserInviteEmail(invite)
    expect(html).toContain("Invitación de acceso")
    expect(html).toContain("Hola Lucía")
    expect(html).toContain("manager")
    expect(html).toContain("ClaveTemporal1")
    expect(html).toContain("https://www.clinvetia.com/admin/confirm?token=abc")
  })

  it("falls back to the recipient email when there is no name", () => {
    const html = adminUserInviteEmail({ ...invite, recipientName: "" })
    expect(html).toContain("Hola lucia@clinvetia.com")
  })
})

describe("adminUserResetPasswordEmail", () => {
  const reset = {
    ...brand,
    senderName: "Juanma",
    senderEmail: "admin@clinvetia.com",
    senderRole: "superadmin",
    recipientName: "Lucía",
    recipientEmail: "lucia@clinvetia.com",
    generatedPassword: "NuevaClave1",
    confirmUrl: "https://www.clinvetia.com/admin/confirm?token=xyz",
  }

  it("includes the new password, role and confirmation link", () => {
    const html = adminUserResetPasswordEmail({ ...reset, recipientRole: "worker" })
    expect(html).toContain("Solicitud de cambio de password")
    expect(html).toContain("NuevaClave1")
    expect(html).toContain("(rol worker)")
    expect(html).toContain("https://www.clinvetia.com/admin/confirm?token=xyz")
  })

  it("omits the role and falls back to email without name or role", () => {
    const html = adminUserResetPasswordEmail({ ...reset, recipientName: "" })
    expect(html).toContain("Hola lucia@clinvetia.com")
    expect(html).not.toContain("(rol ")
  })
})

describe("customerReplyEmail", () => {
  it("escapes HTML in subject, name and message and keeps line breaks", () => {
    const html = customerReplyEmail({
      ...brand,
      customerName: "<script>alert(1)</script>",
      customerEmail: "lucia@example.com",
      subject: "Re: tu <demo> & \"cita\"",
      message: "Primera línea\nSegunda con <b>html</b> y ClinvetIA",
    })
    expect(html).not.toContain("<script>alert(1)</script>")
    expect(html).toContain("&lt;script&gt;")
    expect(html).toContain("Re: tu &lt;demo&gt; &amp; &quot;cita&quot;")
    expect(html).toContain("Primera línea<br />Segunda con &lt;b&gt;html&lt;/b&gt;")
    expect(html).toContain("background:linear-gradient(90deg,#43e97b")
  })

  it("falls back to the customer email when there is no name", () => {
    const html = customerReplyEmail({
      ...brand,
      customerName: "",
      customerEmail: "lucia@example.com",
      subject: "Hola",
      message: "Mensaje",
    })
    expect(html).toContain("Hola lucia@example.com")
  })
})
