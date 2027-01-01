import { ArrowLeft } from "lucide-react";
import { notFound, permanentRedirect } from "next/navigation";
import { connection } from "next/server";
import { hasLocale } from "next-intl";
import { TrackViewItem } from "@/components/analytics/track-view-item";
import { EventDetail } from "@/components/site/events-public";
import { PageMotion } from "@/components/site/page-motion";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { EventJsonLd } from "@/components/seo/event-json-ld";
import { ExploreLinks } from "@/components/site/explore-links";
import { shareCardPath } from "@/content/share";
import { eventFacts, recordMetadata } from "@/content/site";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { seoulDate } from "@/lib/center-status";
import { eventBookingOpen } from "@/lib/event-booking";
import { getEventByPath } from "@/server/events";
import { meetupPaymentHrefs } from "@/server/events/tickets";
import "@/styles/events-public.css";
import "@/styles/event-booking.css";
import "@/styles/reviews.css";
import "@/styles/site.css";

type Props = { readonly params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale, id: value } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  await connection();
  const event = await getEventByPath(value);
  if (!event) notFound();
  const title = locale === "ko" ? event.title : event.titleEn || event.title;
  const description = locale === "ko" ? event.description : event.descriptionEn || event.description;
  const image = event.images[0] || event.image;
  return recordMetadata(locale, "programs", event.slug || event.id, title, description, image ? shareCardPath("programs", event.slug || event.id) : undefined, eventFacts(event, locale));
}

export default async function EventPage({ params }: Props) {
  const { locale, id: value } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  await connection();
  const event = await getEventByPath(value);
  if (!event) notFound();
  const canonical = String(event.slug || event.id);
  if (value !== canonical) permanentRedirect(`/${locale}/programs/${canonical}`);
  const title = locale === "ko" ? event.title : event.titleEn || event.title;
  const today = seoulDate();
  const paymentHref = (await meetupPaymentHrefs([event.id]))[event.id];
  return (
    <>
      <SiteHeader locale={locale} section="programs" />
      <main id="main" className="container detail-page event-page" tabIndex={-1}>
        <Link href="/programs" locale={locale} className="button event-back" data-variant="secondary"><ArrowLeft className="icon" aria-hidden="true" />{locale === "ko" ? "프로그램으로" : "Back to programs"}</Link>
        <div className="detail-heading">
          <h1>{title}</h1>
        </div>
        <EventJsonLd locale={locale} event={event} bookingOpen={eventBookingOpen(event, today, paymentHref)} />
        <TrackViewItem kind="meetup" itemId={canonical} itemName={event.title} locale={locale} />
        <EventDetail event={event} locale={locale} today={today} paymentHref={paymentHref} />
        <ExploreLinks locale={locale} from="event" />
        <PageMotion pageKey={`${locale}-program-${event.id}`} />
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}
