import { connection } from "next/server";
import { centerContent } from "@/content/center";
import { eventFacts, pageMetadata, publicSections, siteOrigin } from "@/content/site";
import { visitAnswers } from "@/content/visit-faq";
import { seoulDate } from "@/lib/center-status";
import { withoutWordJoiners } from "@/lib/text";
import { listEvents } from "@/server/events";

const locales = ["en", "ko"] as const;

const headings = {
  ko: { pages: "한국어 페이지", events: "다가오는 행사", wallet: "하드웨어 지갑 체험", notices: "공지사항" },
  en: { pages: "English pages", events: "Upcoming events", wallet: "Hardware wallet demo", notices: "Notices" },
} as const;

// Plain facts for AI assistants in the https://llmstxt.org format, built from the same copy as the pages.
export async function GET() {
  await connection();
  const today = seoulDate();
  const upcoming = (await listEvents()).filter((event) => event.date.trim().replaceAll(".", "-") >= today);
  const facts = locales.map((locale) => {
    const { address, contact, hours } = centerContent[locale].visit;
    return [
      `- ${address.label}: ${address.value} (${address.note})`,
      `- ${hours.label}: ${hours.lines.join(", ")}`,
      `- ${contact.label}: ${contact.email.label}, ${contact.phone.label}`,
      ...visitAnswers(locale).map(({ question, answer }) => `- ${question} ${answer}`),
    ].join("\n");
  });
  const links = locales.flatMap((locale) => {
    const text = headings[locale];
    const page = (path: string, title: string, note = "") => `- [${title}](${siteOrigin}/${locale}${path})${note && `: ${note}`}`;
    return [
      `## ${text.pages}\n\n${[
        ...publicSections.map((section) => page(`/${section}`, centerContent[locale][section].title, String(pageMetadata(locale, section).description))),
        page("/experience/wallet", text.wallet),
        page("/notices", text.notices),
      ].join("\n")}`,
      ...(upcoming.length ? [`## ${text.events}\n\n${upcoming.map((event) => page(`/programs/${event.slug || event.id}`, (locale === "en" && event.titleEn) || event.title, eventFacts(event, locale))).join("\n")}`] : []),
    ];
  });
  const body = [
    `# ${centerContent.en.hero.title} (${centerContent.ko.hero.title})`,
    `> ${pageMetadata("en").description}`,
    `Official website: ${siteOrigin}`,
    ...facts,
    ...links,
  ].join("\n\n");
  return new Response(`${withoutWordJoiners(body).replaceAll("\u2011", "-")}\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
