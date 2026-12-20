export type GoogleCalendarConfig = {
  calendarId: string
  clientEmail: string
  privateKey: string
  impersonatedUser?: string
  timeZone: string
}

export type GoogleCalendarSyncResult = {
  eventId: string
  htmlLink: string | null
  googleMeetLink: string | null
}

type GoogleCalendarBookingParams = {
  bookingId: string
  date: Date
  time: string
  duration: number
  eventId?: string | null
  summary?: string
  description?: string
}

export function readGoogleCalendarConfig(): GoogleCalendarConfig | null {
  const calendarId = process.env.GOOGLE_CALENDAR_ID?.trim()
  const clientEmail = process.env.GOOGLE_CALENDAR_CLIENT_EMAIL?.trim()
  const privateKey = process.env.GOOGLE_CALENDAR_PRIVATE_KEY?.trim().replace(/\\n/g, "\n")

  if (!calendarId || !clientEmail || !privateKey) {
    return null
  }

  const impersonatedUser = process.env.GOOGLE_CALENDAR_IMPERSONATED_USER?.trim()
  const timeZone = process.env.GOOGLE_CALENDAR_TIMEZONE?.trim() || "Europe/Madrid"

  return {
    calendarId,
    clientEmail,
    privateKey,
    ...(impersonatedUser ? { impersonatedUser } : {}),
    timeZone,
  }
}

export async function syncBookingToGoogleCalendar(params: GoogleCalendarBookingParams): Promise<GoogleCalendarSyncResult | null> {
  void params
  return null
}

export async function deleteBookingFromGoogleCalendar(eventId?: string | null) {
  void eventId
  return true
}
