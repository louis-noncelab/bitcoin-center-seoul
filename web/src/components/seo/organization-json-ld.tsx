import { connection } from "next/server";
import { centerContent, centerPostalAddress, centerSocialLinks } from "@/content/center";
import { defaultShareImage } from "@/content/share";
import { pageMetadata, siteOrigin } from "@/content/site";
import type { Locale } from "@/i18n/routing";
import { CENTER_OPENED_ON } from "@/lib/anniversary";
import { getCenterOpeningHours } from "@/server/center-status";

export async function OrganizationJsonLd({ locale, answers = [] }: {
  readonly locale: Locale;
  readonly answers?: readonly { readonly question: string; readonly answer: string }[];
}) {
  await connection();
  const { hero, visit } = centerContent[locale];
  const alternateName = [centerContent[locale === "ko" ? "en" : "ko"].hero.title, "비트코인센터서울", "비센서"];
  const identity = {
    "@context": "https://schema.org",
    "@graph": [{
    "@type": "LocalBusiness",
    "@id": `${siteOrigin}/#organization`,
    name: hero.title,
    alternateName,
    url: siteOrigin,
    logo: `${siteOrigin}/brand/bcs-horizontal-color.png`,
    description: pageMetadata(locale).description,
    foundingDate: CENTER_OPENED_ON,
    parentOrganization: { "@type": "Organization", name: locale === "ko" ? "논스랩 주식회사" : "Nonce Lab Inc.", url: "https://noncelab.com" },
    priceRange: "3,000 sats",
    email: visit.contact.email.label,
    telephone: visit.contact.phone.label,
    image: `${siteOrigin}${defaultShareImage}`,
    address: centerPostalAddress(locale),
    geo: { "@type": "GeoCoordinates", latitude: 37.5570564, longitude: 126.9285327 },
    hasMap: visit.mapLinks[0].href,
    sameAs: Object.values(centerSocialLinks),
    ...(await getCenterOpeningHours()),
    }, {
      "@type": "WebSite",
      "@id": `${siteOrigin}/#website`,
      url: siteOrigin,
      name: hero.title,
      alternateName,
      inLanguage: ["ko", "en"],
      publisher: { "@id": `${siteOrigin}/#organization` },
    }, ...(answers.length ? [{
      "@type": "FAQPage",
      "@id": `${siteOrigin}/${locale}/visit#faq`,
      inLanguage: locale,
      mainEntity: answers.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })),
    }] : [])],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(identity).replace(/</g, "\\u003c"),
      }}
    />
  );
}
