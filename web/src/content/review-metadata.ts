import type { Metadata } from "next";
import type { ReviewRecord } from "@/lib/reviews-contract";
import type { Locale } from "@/i18n/routing";
import { markdownExcerpt } from "@/lib/markdown";
import { withoutWordJoiners } from "@/lib/text";
import { defaultShareImage, shareCardPath } from "./share";
import { siteOrigin, subpageMetadata } from "./site";
import { visitReview } from "./visit-reviews";

export function reviewMetadata(record: ReviewRecord, locale: Locale): Metadata {
  const review = visitReview(record);
  return subpageMetadata(locale, {
    path: `/reviews/${record.slug}`,
    title: review.title[locale],
    description: markdownExcerpt(review.summary[locale]),
    image: record.image ? shareCardPath("reviews", record.slug) : undefined,
    article: true,
  });
}

export function reviewStructuredData(record: ReviewRecord, locale: Locale) {
  const review = visitReview(record);
  const url = `${siteOrigin}/${locale}/reviews/${record.slug}`;
  return {
    "@context": "https://schema.org", "@graph": [
      {
        "@type": "Article", "@id": `${url}#article`, mainEntityOfPage: url,
        headline: withoutWordJoiners(review.title[locale]), description: markdownExcerpt(review.summary[locale]),
        inLanguage: locale === "en" && record.descriptionEn ? "en" : "ko",
        author: { "@type": "Person", name: review.author },
        publisher: { "@type": "Organization", "@id": `${siteOrigin}/#organization`, name: "Bitcoin Center Seoul", url: siteOrigin },
        citation: record.url,
        image: [`${siteOrigin}${record.image ? shareCardPath("reviews", record.slug) : defaultShareImage}`],
      },
      {
        "@type": "BreadcrumbList", itemListElement: [
          { "@type": "ListItem", position: 1, name: locale === "ko" ? "홈" : "Home", item: `${siteOrigin}/${locale}` },
          { "@type": "ListItem", position: 2, name: locale === "ko" ? "방문 후기" : "Visitor stories", item: `${siteOrigin}/${locale}/reviews` },
          { "@type": "ListItem", position: 3, name: withoutWordJoiners(review.title[locale]), item: url },
        ],
      },
    ],
  };
}
