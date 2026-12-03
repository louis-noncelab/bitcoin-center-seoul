import { seoulDate } from "@/lib/center-status";
import { beforeEventDay } from "@/lib/event-booking";
export { ticketEventId } from "@/lib/commerce-kind";

// Times are free-form display text; only the event date decides when registration closes.
export function eventAcceptsTickets(event: {
  readonly date: string; readonly registrationClosed: boolean; readonly externalPayment: boolean; readonly ticketPriceKrw: string; readonly ticketPriceSats: string;
}, now = new Date()): boolean {
  const amount = event.ticketPriceSats || event.ticketPriceKrw;
  return !event.registrationClosed && !event.externalPayment && !(event.ticketPriceKrw && event.ticketPriceSats) && /^(?:0|[1-9]\d*)$/.test(amount)
    && beforeEventDay(event.date, seoulDate(now));
}
