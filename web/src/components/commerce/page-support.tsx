import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { routing, type Locale } from "@/i18n/routing";
import { subpageMetadata } from "@/content/site";
import { centerContent } from "@/content/center";
import { markdownExcerpt } from "@/lib/markdown";
import "@/styles/commerce.css";

export function pageLocale(value: string): Locale {
  if (!hasLocale(routing.locales, value)) notFound();
  return value;
}
export function commerceMetadata(locale: Locale, page: { readonly path: string; readonly title: string; readonly description?: string }, options?: { readonly indexed?: boolean; readonly image?: string }): Metadata {
  const description = (page.description ? markdownExcerpt(page.description) : "") || centerContent[locale].hero.title;
  const metadata = subpageMetadata(locale, { ...page, description, image: options?.image });
  return options?.indexed === false
    ? { ...metadata, robots: { index: false, follow: false }, alternates: { canonical: `/${locale}${page.path}` } }
    : metadata;
}
export function safeLink(value: string): string | null {
  try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null; }
  catch { return null; }
}
