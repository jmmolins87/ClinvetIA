import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const findById = vi.fn()
const updateOne = vi.fn()

vi.mock("@/models/Booking", () => ({
  Booking: {
    findById: (...args: unknown[]) => findById(...args),
    updateOne: (...args: unknown[]) => updateOne(...args),
  },
}))

import {
  CUSTOMER_DELIVERY_EMAIL,
  appendBookingEmailEvent,
  buildGoogleMeetLink,
  buildInternalBookingUrl,
  ensureBookingGoogleMeetLink,
} from "./booking-communication"

const validId = "507f1f77bcf86cd799439011"

function mockFindByIdResult(value: unknown) {
  findById.mockReturnValue({
    select: () => ({ lean: async () => value }),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  updateOne.mockResolvedValue({ acknowledged: true })
  delete process.env.NEXT_PUBLIC_APP_URL
  delete process.env.APP_URL
})

afterEach(() => {
  delete process.env.NEXT_PUBLIC_APP_URL
  delete process.env.APP_URL
})

describe("buildGoogleMeetLink", () => {
  it("builds a meet link anchored to the booking", () => {
    expect(buildGoogleMeetLink("abc123")).toBe("https://meet.google.com/new#booking-abc123")
    expect(CUSTOMER_DELIVERY_EMAIL).toBe("info@clinvetia.com")
  })
})

describe("buildInternalBookingUrl", () => {
  it("returns a relative path without app url or token", () => {
    expect(buildInternalBookingUrl("abc123")).toBe("/contacto?booking_id=abc123")
  })

  it("adds the access token when present", () => {
    expect(buildInternalBookingUrl("abc123", "tok")).toBe("/contacto?booking_id=abc123&booking_token=tok")
    expect(buildInternalBookingUrl("abc123", null)).toBe("/contacto?booking_id=abc123")
  })

  it("prefixes the app url trimming trailing slashes", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://www.clinvetia.com///"
    expect(buildInternalBookingUrl("abc123")).toBe("https://www.clinvetia.com/contacto?booking_id=abc123")
  })

  it("falls back to APP_URL", () => {
    process.env.APP_URL = "https://clinvetia.example"
    expect(buildInternalBookingUrl("abc123")).toBe("https://clinvetia.example/contacto?booking_id=abc123")
  })
})

describe("ensureBookingGoogleMeetLink", () => {
  it("returns a generated link without touching the database for invalid ids", async () => {
    await expect(ensureBookingGoogleMeetLink("not-an-object-id")).resolves.toBe(
      "https://meet.google.com/new#booking-not-an-object-id",
    )
    expect(findById).not.toHaveBeenCalled()
    expect(updateOne).not.toHaveBeenCalled()
  })

  it("returns the existing link when the booking already has one", async () => {
    mockFindByIdResult({ googleMeetLink: "https://meet.google.com/existing" })
    await expect(ensureBookingGoogleMeetLink(validId)).resolves.toBe("https://meet.google.com/existing")
    expect(updateOne).not.toHaveBeenCalled()
  })

  it("handles array results from lean()", async () => {
    mockFindByIdResult([{ googleMeetLink: "https://meet.google.com/from-array" }])
    await expect(ensureBookingGoogleMeetLink(validId)).resolves.toBe("https://meet.google.com/from-array")
  })

  it("creates and persists a link when missing, only if still empty", async () => {
    mockFindByIdResult({ googleMeetLink: null })
    const link = await ensureBookingGoogleMeetLink(validId)
    expect(link).toBe(`https://meet.google.com/new#booking-${validId}`)
    expect(updateOne).toHaveBeenCalledWith(
      {
        _id: validId,
        $or: [{ googleMeetLink: null }, { googleMeetLink: "" }, { googleMeetLink: { $exists: false } }],
      },
      { $set: { googleMeetLink: link } },
    )
  })

  it("creates a link when the booking is not found", async () => {
    mockFindByIdResult(null)
    await expect(ensureBookingGoogleMeetLink(validId)).resolves.toBe(
      `https://meet.google.com/new#booking-${validId}`,
    )
    expect(updateOne).toHaveBeenCalledOnce()
  })
})

describe("appendBookingEmailEvent", () => {
  it("does nothing for invalid booking ids", async () => {
    await appendBookingEmailEvent({
      bookingId: "nope",
      category: "confirmation",
      subject: "Demo confirmada",
      deliveredTo: "lucia@example.com",
      status: "sent",
    })
    expect(updateOne).not.toHaveBeenCalled()
  })

  it("pushes the event with null defaults and no meet link update", async () => {
    await appendBookingEmailEvent({
      bookingId: validId,
      category: "confirmation",
      subject: "Demo confirmada",
      deliveredTo: "lucia@example.com",
      status: "sent",
    })
    expect(updateOne).toHaveBeenCalledOnce()
    const [filter, update] = updateOne.mock.calls[0]
    expect(filter).toEqual({ _id: validId })
    expect(update.$set).toBeUndefined()
    expect(update.$push.emailEvents).toMatchObject({
      category: "confirmation",
      subject: "Demo confirmada",
      intendedRecipient: null,
      deliveredTo: "lucia@example.com",
      status: "sent",
      error: null,
      message: null,
    })
    expect(update.$push.emailEvents.sentAt).toBeInstanceOf(Date)
  })

  it("also sets the meet link and records failures with error detail", async () => {
    await appendBookingEmailEvent({
      bookingId: validId,
      category: "reminder",
      subject: "Recordatorio",
      intendedRecipient: "lucia@example.com",
      deliveredTo: "info@clinvetia.com",
      status: "failed",
      error: "SMTP down",
      message: "retry later",
      googleMeetLink: "https://meet.google.com/abc",
    })
    const [, update] = updateOne.mock.calls[0]
    expect(update.$set).toEqual({ googleMeetLink: "https://meet.google.com/abc" })
    expect(update.$push.emailEvents).toMatchObject({
      intendedRecipient: "lucia@example.com",
      status: "failed",
      error: "SMTP down",
      message: "retry later",
    })
  })
})
