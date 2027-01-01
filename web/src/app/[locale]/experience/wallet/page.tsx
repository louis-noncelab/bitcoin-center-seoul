import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { WalletGuide } from "@/components/wallet-guide/wallet-guide";
import { WalletOverview } from "@/components/wallet-guide/wallet-overview";
import { ExploreLinks } from "@/components/site/explore-links";
import { subpageMetadata } from "@/content/site";
import { walletCopy } from "@/content/wallet-guide";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import "@/styles/site.css";
import "@/styles/site-sections.css";
import "@/styles/wallet-guide.css";

type Props = { readonly params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return subpageMetadata(locale, {
    path: "/experience/wallet",
    title: locale === "ko" ? "하드웨어 지갑(하드월렛) 체험" : "Hardware wallet demo in Seoul",
    description: locale === "ko"
      ? "SeedSigner, Jade Plus, Krux, Keystone 3 Pro, Coldcard Q를 테스트 비트코인으로 써 보는 체험 안내입니다 | 입장 후 언제든 체험 | 홍대입구역 6번 출구 도보 3분"
      : "Try SeedSigner, Jade Plus, Krux, Keystone 3 Pro and Coldcard Q with test bitcoin in Hongdae, Seoul | Available any time after admission | 3-minute walk from Hongik University Station Exit 6",
  });
}

export default async function WalletPage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return (
    <>
      <SiteHeader locale={locale} section="experience" />
      <main id="main" className="container detail-page wallet-page" tabIndex={-1}>
        <div className="detail-heading">
          <Link href="/experience" locale={locale} className="button" data-variant="secondary">
            <ArrowLeft className="icon" aria-hidden="true" />
            {locale === "ko" ? "전시 및 체험으로" : "Back to experience"}
          </Link>
          <h1>{walletCopy[locale].welcome.title}</h1>
        </div>
        <WalletGuide locale={locale} />
        <WalletOverview locale={locale} />
        <ExploreLinks locale={locale} from="wallet" />
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}
