import { connection } from "next/server";
import { buildNewsFeed } from "@/lib/news";
import { newsRss } from "@/lib/news-rss";
import { listHighlights } from "@/server/events";
import { listNotices } from "@/server/notices";

export async function GET() {
  await connection();
  const [notices, highlights] = await Promise.all([listNotices(), listHighlights()]);
  return new Response(newsRss(buildNewsFeed(notices, highlights).slice(0, 50)), { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
