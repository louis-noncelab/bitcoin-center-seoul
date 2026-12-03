import { isCalendarDate } from "@/lib/events-contract";

export const soldOutBookingHref = "#sold-out";

function bookingUrl(link: string): URL | undefined {
  try {
    const url = new URL(link.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url : undefined;
  } catch {
    return undefined;
  }
}

// Registration for every channel closes at Seoul midnight when the event day begins.
export function beforeEventDay(date: string, today: string): boolean {
  return isCalendarDate(date) && isCalendarDate(today) && date.trim().replaceAll(".", "-") > today.trim().replaceAll(".", "-");
}

export function eventBookingHref(link: string, date: string, today: string, registrationClosed = false): string | undefined {
  if (registrationClosed || !beforeEventDay(date, today)) return undefined;
  return bookingUrl(link) ? link.trim() : undefined;
}

export function isSaturdayBlockUrl(link: string): boolean {
  const hostname = bookingUrl(link)?.hostname;
  return hostname === "saturdayblock.com" || hostname === "www.saturdayblock.com";
}
