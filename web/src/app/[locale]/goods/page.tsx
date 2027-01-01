import { cache } from "react";
import { connection } from "next/server";
import { listCollection } from "@/server/collection";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { subpageMetadata } from "@/content/site";
import { GoodsContent } from "@/components/site/goods-content";

type Props = { readonly params: Promise<{ locale: string }> };
const readItems = cache(async () => {
  await connection();
  return listCollection(false, ["goods"]);
});
export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return subpageMetadata(locale, {
    path: "/goods",
    title: locale === "ko" ? "비센서 굿즈" : "Center goods",
    description: locale === "ko" ? "비트코인 센터 서울 굿즈와 판매처 안내" : "Bitcoin Center Seoul goods and purchasing information",
    listed: (await readItems()).length > 0,
  });
}
export default async function GoodsPage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return <GoodsContent locale={locale} records={await readItems()} />;
}
