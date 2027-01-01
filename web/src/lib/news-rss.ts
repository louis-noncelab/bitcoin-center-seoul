import { centerContent } from "@/content/center";
import { siteOrigin } from "@/content/site";
import { markdownExcerpt } from "./markdown";
import type { NewsItem } from "./news";
import { withoutWordJoiners } from "./text";

const escapes: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
const xml = (value: string) => value.replace(/[&<>]/g, (character) => escapes[character]!);

/** Korean notices and highlights as RSS 2.0, which Naver accepts next to the sitemap. */
export function newsRss(items: readonly NewsItem[]): string {
  const entries = items.map((item) => {
    const link = `${siteOrigin}/ko${item.href}`;
    return `<item><title>${xml(withoutWordJoiners(item.title))}</title><link>${link}</link><guid>${link}</guid><description>${xml(markdownExcerpt(item.description))}</description>${
      item.date ? `<pubDate>${new Date(`${item.date}T00:00:00+09:00`).toUTCString()}</pubDate>` : ""}</item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${centerContent.ko.hero.title} 소식</title><link>${siteOrigin}/ko/news</link><description>비트코인 센터 서울의 공지사항과 현장 스케치</description><language>ko</language><atom:link href="${siteOrigin}/rss.xml" rel="self" type="application/rss+xml"/>
${entries.join("\n")}
</channel></rss>
`;
}
