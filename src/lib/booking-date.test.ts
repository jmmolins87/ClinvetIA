import { describe, expect, it } from "vitest"
import {
  DATE_KEY_REGEX,
  buildBookingDateTime,
  buildBookingRange,
  endOfUtcDay,
  formatBookingDate,
  formatLocalDateKey,
  parseDateKey,
  startOfUtcDay,
} from "./booking-date"

describe("formatLocalDateKey", () => {
  it("pads month and day", () => {
    expect(formatLocalDateKey(new Date(2026, 0, 5))).toBe("2026-01-05")
    expect(formatLocalDateKey(new Date(2026, 11, 25))).toBe("2026-12-25")
  })
})

describe("parseDateKey", () => {
  it("parses a valid date key as UTC midnight", () => {
    expect(parseDateKey("2026-12-21").toISOString()).toBe("2026-12-21T00:00:00.000Z")
  })

  it("rejects malformed keys", () => {
    expect(() => parseDateKey("21/12/2026")).toThrow("Invalid date key")
    expect(() => parseDateKey("2026-12-21T10:00")).toThrow("Invalid date key")
    expect(() => parseDateKey("")).toThrow("Invalid date key")
  })

  it("DATE_KEY_REGEX only matches yyyy-mm-dd", () => {
    expect(DATE_KEY_REGEX.test("2026-01-31")).toBe(true)
    expect(DATE_KEY_REGEX.test("2026-1-31")).toBe(false)
  })
})

describe("buildBookingDateTime and buildBookingRange", () => {
  it("sets the UTC time without mutating the input date", () => {
    const date = new Date("2026-12-21T00:00:00.000Z")
    const result = buildBookingDateTime(date, "09:30")
    expect(result.toISOString()).toBe("2026-12-21T09:30:00.000Z")
    expect(date.toISOString()).toBe("2026-12-21T00:00:00.000Z")
  })

  it("builds a range with the given duration in minutes", () => {
    const { start, end } = buildBookingRange(new Date("2026-12-21T00:00:00.000Z"), "09:30", 45)
    expect(start.toISOString()).toBe("2026-12-21T09:30:00.000Z")
    expect(end.toISOString()).toBe("2026-12-21T10:15:00.000Z")
  })

  it("crosses midnight when the duration overflows the day", () => {
    const { end } = buildBookingRange(new Date("2026-12-21T00:00:00.000Z"), "23:30", 60)
    expect(end.toISOString()).toBe("2026-12-22T00:30:00.000Z")
  })
})

describe("startOfUtcDay and endOfUtcDay", () => {
  it("bounds the UTC day", () => {
    const date = new Date("2026-12-21T15:42:10.123Z")
    expect(startOfUtcDay(date).toISOString()).toBe("2026-12-21T00:00:00.000Z")
    expect(endOfUtcDay(date).toISOString()).toBe("2026-12-21T23:59:59.999Z")
    expect(date.toISOString()).toBe("2026-12-21T15:42:10.123Z")
  })
})

describe("formatBookingDate", () => {
  it("formats Date and string inputs in UTC", () => {
    const options: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit", year: "numeric" }
    expect(formatBookingDate(new Date("2026-12-21T23:30:00.000Z"), "es-ES", options)).toBe("21/12/2026")
    expect(formatBookingDate("2026-12-21T00:30:00.000Z", "es-ES", options)).toBe("21/12/2026")
  })

  it("works without options", () => {
    expect(formatBookingDate("2026-12-21T12:00:00.000Z", "en-GB")).toContain("2026")
  })
})
