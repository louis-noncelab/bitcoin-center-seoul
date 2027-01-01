import type { Metadata } from "next";
import type { Locale } from "@/i18n/routing";
import { markdownExcerpt } from "@/lib/markdown";
import { publicIndexingEnabled } from "@/lib/public-indexing";
import { eventFeeLabel } from "@/lib/event-booking";
import { dateLabel, eventListLocation } from "@/lib/event-location";
import type { EventRecord } from "@/lib/events-contract";
import { withoutWordJoiners } from "@/lib/text";
import { centerContent, centerHours } from "./center";
import { defaultShareAlt, defaultShareImage, shareImages } from "./share";

export const publicSections = [
  "about",
  "programs",
  "journal",
  "experience",
  "visit",
] as const;
export type PublicSection = (typeof publicSections)[number];
export const siteOrigin = centerContent.ko.visit.website.href;

const searchTitles = {
  ko: {
    home: "홍대의 비트코인 모임과 체험 공간",
    about: "서울의 비트코인 문화 공간",
    programs: "비트코인 강의와 밋업 일정",
    experience: "비트코인 전시와 하드웨어 지갑 체험",
    journal: "비트코인 밋업과 행사 기록",
    visit: "홍대입구 오시는 길과 운영시간",
  },
  en: {
    home: "Meetups and a community space in Hongdae",
    about: "A Bitcoin community space in Seoul",
    programs: "Bitcoin classes and meetups in Seoul",
    experience: "Bitcoin art and hardware wallet demos",
    journal: "Bitcoin meetup stories and photos",
    visit: "Directions and opening hours in Hongdae",
  },
} as const;

const hoursKo = `매일 ${centerHours.opens}~${centerHours.closes} (법정 공휴일 휴무)`;
const hoursEn = `Open daily ${centerHours.opens}-${centerHours.closes}, closed on public holidays`;

// The line under a search result: one sentence about the page, then the facts people look for.
const searchDescriptions = {
  ko: {
    home: `비트코인 강의와 밋업이 열리고 도서와 작품 전시, 하드웨어 지갑 체험이 있는 서울 마포의 비트코인 공간입니다 | 홍대입구역 6번 출구 도보 3분 | ${hoursKo} | 입장료 3,000 sats`,
    about: "라운지와 비트코인 서재, 작품 전시, 하드웨어 지갑 체험존, 강의와 밋업이 열리는 홀을 갖춘 비트코인 문화 공간입니다 | 2025년 10월 개관 | 서울 마포구 신촌로2안길 30 2층",
    programs: "서울에서 열리는 비트코인 입문 강의와 개발자 밋업, 워크숍, 영화 모임 일정입니다 | 행사별 날짜와 장소, 참가비, 신청 방법",
    experience: "비트코인 도서와 작품을 둘러보고 테스트 비트코인으로 하드웨어 지갑을 직접 써 볼 수 있습니다 | 입장 후 언제든 체험 | 홍대입구역 6번 출구 도보 3분",
    journal: "서울에서 열린 비트코인 강의와 개발자 밋업, 워크숍, 모임을 사진과 글로 기록합니다 | 비트코인 센터 서울의 지난 행사 이야기",
    visit: `서울 마포구 신촌로2안길 30 2층, 홍대입구역 6번 출구에서 걸어서 3분 거리에 있습니다 | ${hoursKo} | 예약 없이 방문 | 입장료 3,000 sats`,
  },
  en: {
    home: `A Bitcoin space in Hongdae, Seoul with classes, meetups, books, art and hardware wallet demos | 3-minute walk from Hongik University Station Exit 6 | ${hoursEn} | Admission 3,000 sats`,
    about: "A Bitcoin community space in Seoul with a lounge, a library, art, a hardware wallet demo area and a hall for classes and meetups | Opened in October 2025 | 2F, 30 Sinchon-ro 2an-gil, Mapo-gu",
    programs: "Bitcoin classes, developer meetups, workshops and film gatherings in Seoul | Dates, venues, fees and registration for each event",
    experience: "Browse Bitcoin books and art, and try hardware wallets with test bitcoin | Available any time after admission | 3-minute walk from Hongik University Station Exit 6",
    journal: "Photos and stories from Bitcoin classes, developer meetups, workshops and gatherings held in Seoul | Past events at Bitcoin Center Seoul",
    visit: `2F, 30 Sinchon-ro 2an-gil, Mapo-gu, a 3-minute walk from Hongik University Station Exit 6 | ${hoursEn} | No reservation needed | Admission 3,000 sats`,
  },
} as const;

export function localeAlternates(locale: Locale, path: string): NonNullable<Metadata["alternates"]> {
  return {
    canonical: `/${locale}${path}`,
    // Readers of any other language get the English page.
    languages: { ko: `/ko${path}`, en: `/en${path}`, "x-default": `/en${path}` },
    ...(locale === "ko" ? { types: { "application/rss+xml": [{ url: "/rss.xml", title: `${centerContent.ko.hero.title} 소식` }] } } : {}),
  };
}

export function pageMetadata(
  locale: Locale,
  section?: PublicSection,
): Metadata {
  const path = section ? `/${section}` : "";
  const siteName = centerContent[locale].hero.title;
  const pageTitle = searchTitles[locale][section ?? "home"];
  const title = section ? `${pageTitle} | ${siteName}` : `${siteName} | ${pageTitle}`;
  const description = searchDescriptions[locale][section ?? "home"];

  return {
    metadataBase: new URL(siteOrigin),
    title,
    description,
    robots: { index: publicIndexingEnabled(), follow: publicIndexingEnabled() },
    alternates: localeAlternates(locale, path),
    openGraph: {
      title,
      description,
      siteName,
      url: `/${locale}${path}`,
      locale: locale === "ko" ? "ko_KR" : "en_US",
      alternateLocale: locale === "ko" ? "en_US" : "ko_KR",
      type: "website",
      images: shareImages(defaultShareImage, defaultShareAlt(locale)),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [defaultShareImage],
    },
  };
}

/** Metadata for every public page outside the home page and its main sections. */
export function subpageMetadata(locale: Locale, page: {
  readonly path: string;
  readonly title: string;
  readonly description: string;
  readonly image?: string | undefined;
  readonly article?: boolean;
  /** False while a listing has nothing to show, so an empty page does not enter search results. */
  readonly listed?: boolean;
}): Metadata {
  const base = pageMetadata(locale);
  const title = withoutWordJoiners(page.title);
  const { path, description, image, article = false, listed = true } = page;
  return {
    ...base,
    title: `${title} | ${centerContent[locale].hero.title}`,
    description,
    robots: { index: listed && publicIndexingEnabled(), follow: publicIndexingEnabled() },
    alternates: localeAlternates(locale, path),
    openGraph: {
      ...base.openGraph, type: article ? "article" : "website", title, description, url: `/${locale}${path}`,
      ...(image ? { images: shareImages(image, title) } : {}),
    },
    twitter: { ...base.twitter, title, description, ...(image ? { images: [image] } : {}) },
  };
}

/** Date, time, place and fee, so a search result or a shared link answers the first questions. */
export function eventFacts(event: EventRecord, locale: Locale): string {
  const time = event.time.trim();
  const fee = event.externalPayment ? "" : eventFeeLabel(event, locale);
  return [
    [dateLabel(event.date, locale, true), time, time && locale === "en" ? "KST" : ""].filter(Boolean).join(" "),
    eventListLocation(event, locale) || centerContent[locale].hero.title,
    locale === "ko" && /\d/.test(fee) ? `참가비 ${fee}` : fee,
  ].filter(Boolean).join(" | ");
}

export function recordMetadata(
  locale: Locale,
  section: Extract<PublicSection, "programs" | "journal">,
  identifier: string | number,
  title: string,
  description: string,
  image?: string,
  facts = "",
): Metadata {
  return subpageMetadata(locale, {
    path: `/${section}/${identifier}`,
    title,
    description: [facts, markdownExcerpt(description)].filter(Boolean).join(" | "),
    image,
    article: section === "journal",
  });
}
