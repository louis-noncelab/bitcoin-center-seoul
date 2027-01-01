import type { Locale } from "@/i18n/routing";
import { isCalendarDate, type EventRecord } from "@/lib/events-contract";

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

/** True only while the event page shows a working registration button. */
export function eventBookingOpen(event: Pick<EventRecord, "link" | "date" | "registrationClosed">, today: string, paymentHref?: string): boolean {
  if (event.registrationClosed || paymentHref === soldOutBookingHref) return false;
  return Boolean(paymentHref || eventBookingHref(event.link, event.date, today));
}

/** The fee as shown on the registration button, or an empty string when none is set. */
export function eventFeeLabel(event: Pick<EventRecord, "ticketPriceKrw" | "ticketPriceSats">, locale: Locale): string {
  const ko = locale === "ko";
  const amount = event.ticketPriceSats || event.ticketPriceKrw;
  if (!amount) return "";
  if (amount === "0") return ko ? "무료" : "Free";
  const price = new Intl.NumberFormat(ko ? "ko-KR" : "en-GB").format(BigInt(amount));
  return event.ticketPriceSats ? `${price} sats` : ko ? `${price}원` : `₩${price}`;
}

export function isSaturdayBlockUrl(link: string): boolean {
  const hostname = bookingUrl(link)?.hostname;
  return hostname === "saturdayblock.com" || hostname === "www.saturdayblock.com";
}
