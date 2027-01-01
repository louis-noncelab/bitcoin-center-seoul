import assert from "node:assert/strict";
import test from "node:test";
import { changedUrls } from "../scripts/indexnow.mjs";
import { eventStructuredData } from "../src/components/seo/event-json-ld.tsx";
import { centerHours } from "../src/content/center.ts";
import { eventFacts, pageMetadata, publicSections, recordMetadata, subpageMetadata } from "../src/content/site.ts";
import { eventBookingOpen, soldOutBookingHref } from "../src/lib/event-booking.ts";
import { newsRss } from "../src/lib/news-rss.ts";
import { withoutWordJoiners } from "../src/lib/text.ts";

const meetup = {
  id: 46, slug: "developer-meetup", title: "12월 개발자 밋업", titleEn: "December developer meetup",
  date: "2026-12-20", time: "14:00 ~ 16:00", venueType: "center", location: "비트코인 센터 서울 (서울 마포구 신촌로2안길 30, 2층)", locationEn: "",
  description: "**메신저**를 함께 살펴봅니다", descriptionEn: "We look at messengers together", image: "", images: [], tags: [], link: "",
  ticketPriceKrw: "", ticketPriceSats: "20000", externalPayment: false, registrationClosed: false, isOnline: false,
};

test("readers of other languages are offered English, and Korean pages announce the news feed", () => {
  for (const [path, metadata] of [
    ["", (locale) => pageMetadata(locale)],
    ["/visit", (locale) => pageMetadata(locale, "visit")],
    ["/news", (locale) => subpageMetadata(locale, { path: "/news", title: "소식", description: "소식" })],
    ["/programs/meetup", (locale) => recordMetadata(locale, "programs", "meetup", "밋업", "밋업")],
  ]) {
    for (const locale of ["ko", "en"]) {
      const { alternates } = metadata(locale);
      assert.equal(alternates.canonical, `/${locale}${path}`);
      assert.deepEqual(alternates.languages, { ko: `/ko${path}`, en: `/en${path}`, "x-default": `/en${path}` });
      assert.equal(alternates.types?.["application/rss+xml"]?.[0].url, locale === "ko" ? "/rss.xml" : undefined);
    }
  }
});

test("each section has its own search description and the visiting facts come from the shared hours", () => {
  for (const locale of ["ko", "en"]) {
    const descriptions = [undefined, ...publicSections].map((section) => pageMetadata(locale, section).description);
    assert.equal(new Set(descriptions).size, publicSections.length + 1);
    for (const section of [undefined, "visit"]) {
      const { description } = pageMetadata(locale, section);
      assert.match(description, new RegExp(`${centerHours.opens}.${centerHours.closes}`));
      assert.match(description, /3,000 sats/);
    }
  }
});

test("subpage titles end with the center name in the page language", () => {
  const page = { path: "/news", title: "비트\u2060코인 소식", description: "소식" };
  assert.equal(subpageMetadata("ko", page).title, "비트코인 소식 | 비트코인 센터 서울");
  assert.equal(subpageMetadata("en", page).title, "비트코인 소식 | Bitcoin Center Seoul");
});

test("an empty listing leaves the index but keeps its links crawlable", (context) => {
  const previous = process.env.BCS_PUBLIC_INDEXING;
  context.after(() => {
    if (previous === undefined) delete process.env.BCS_PUBLIC_INDEXING;
    else process.env.BCS_PUBLIC_INDEXING = previous;
  });
  process.env.BCS_PUBLIC_INDEXING = "true";
  const page = { path: "/collection", title: "컬렉션", description: "컬렉션" };
  assert.deepEqual(subpageMetadata("ko", page).robots, { index: true, follow: true });
  assert.deepEqual(subpageMetadata("ko", { ...page, listed: false }).robots, { index: false, follow: true });
  delete process.env.BCS_PUBLIC_INDEXING;
  assert.deepEqual(subpageMetadata("ko", page).robots, { index: false, follow: false });
});

test("event summaries open with the date, place and known fee", () => {
  assert.equal(eventFacts(meetup, "ko"), "2026년 12월 20일 일요일 14:00 ~ 16:00 | 비트코인 센터 서울 | 참가비 20,000 sats");
  assert.match(eventFacts(meetup, "en"), /^Sunday,? 20 December 2026 14:00 ~ 16:00 KST \| Bitcoin Center Seoul \| 20,000 sats$/);
  assert.match(eventFacts({ ...meetup, ticketPriceSats: "", ticketPriceKrw: "0" }, "ko"), /\| 무료$/);
  assert.match(eventFacts({ ...meetup, ticketPriceSats: "", ticketPriceKrw: "15000" }, "ko"), /\| 참가비 15,000원$/);
  // The page shows no fee when an outside site takes the registration, so neither does the summary.
  assert.equal(eventFacts({ ...meetup, time: "", externalPayment: true }, "ko"), "2026년 12월 20일 일요일 | 비트코인 센터 서울");
  assert.match(eventFacts({ ...meetup, isOnline: true }, "ko"), /\| 온라인 \|/);
  assert.match(eventFacts({ ...meetup, venueType: "external", location: "부산 Base21" }, "en"), /\| 부산 Base21 \|/);

  const { description } = recordMetadata("ko", "programs", meetup.slug, meetup.title, meetup.description, undefined, eventFacts(meetup, "ko"));
  assert.equal(description, `${eventFacts(meetup, "ko")} | 메신저를 함께 살펴봅니다`);
});

test("event data states when the meetup ends and whether a seat can still be booked", () => {
  const event = eventStructuredData(meetup, "ko", true)["@graph"][0];
  assert.equal(event.startDate, "2026-12-20T14:00:00+09:00");
  assert.equal(event.endDate, "2026-12-20T16:00:00+09:00");
  assert.equal(event.offers.availability, "https://schema.org/InStock");
  assert.equal(eventStructuredData(meetup, "ko", false)["@graph"][0].offers.availability, "https://schema.org/SoldOut");
  assert.equal("endDate" in eventStructuredData({ ...meetup, time: "14:00" }, "ko", true)["@graph"][0], false);
});

test("booking is open only while the visible button works", () => {
  const checkout = "/checkout?variant=1&quantity=1&kind=meetup";
  const external = { ...meetup, link: "https://example.com/apply" };
  assert.equal(eventBookingOpen(meetup, "2026-12-19", checkout), true);
  assert.equal(eventBookingOpen(meetup, "2026-12-19", soldOutBookingHref), false);
  assert.equal(eventBookingOpen({ ...meetup, registrationClosed: true }, "2026-12-19", checkout), false);
  assert.equal(eventBookingOpen(external, "2026-12-19"), true);
  assert.equal(eventBookingOpen(external, "2026-12-20"), false);
  assert.equal(eventBookingOpen(meetup, "2026-12-19"), false);
});

test("search text reads styled Latin letters as plain ones and leaves other symbols alone", () => {
  assert.equal(withoutWordJoiners("𝗕𝗶𝘁𝗰𝗼𝗶𝗻 \u2060밋업 𝟮𝟬𝟮𝟲 ① … ㎡"), "Bitcoin 밋업 2026 ① … ㎡");
});

test("the news feed escapes titles and dates entries in Seoul", () => {
  const xml = newsRss([{
    key: "notice-1", kind: "notice", href: "/notices/a-b", title: "A & B <새 소식>", titleEn: "", description: "**본문** & 안내", descriptionEn: "", date: "2026-12-23",
  }]);
  assert.match(xml, /<title>A &amp; B &lt;새 소식&gt;<\/title>/);
  assert.match(xml, /<description>본문 &amp; 안내<\/description>/);
  assert.match(xml, /<link>https:\/\/bitcoincenterseoul\.com\/ko\/notices\/a-b<\/link>/);
  assert.match(xml, /<pubDate>Tue, 22 Dec 2026 15:00:00 GMT<\/pubDate>/);
});

test("IndexNow receives only the addresses that changed in the window", () => {
  const entry = (path, modified) => `<url>\n<loc>https://bitcoincenterseoul.com${path}</loc>\n<xhtml:link rel="alternate" hreflang="ko" href="https://bitcoincenterseoul.com/ko" />\n${modified ? `<lastmod>${modified}</lastmod>\n` : ""}</url>`;
  const xml = `<urlset>${entry("/ko/programs/new", "2027-01-01T03:00:00.000Z")}${entry("/ko/programs/old", "2026-12-01T03:00:00.000Z")}${entry("/ko/about")}</urlset>`;
  assert.deepEqual(changedUrls(xml, Date.parse("2026-12-31T00:00:00Z")), ["https://bitcoincenterseoul.com/ko/programs/new"]);
  assert.equal(changedUrls(xml, 0).length, 3);
});
