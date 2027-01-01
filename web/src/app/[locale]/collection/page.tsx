import { cache } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { hasLocale } from "next-intl";
import {
  CollectionFrame,
  CollectionGallery,
  collectionCopy,
} from "@/components/site/collection-public";
import { subpageMetadata } from "@/content/site";
import { routing } from "@/i18n/routing";
import { listCollection } from "@/server/collection";

type Props = {
  readonly params: Promise<{ locale: string }>;
  readonly searchParams: Promise<{ kind?: string | string[] }>;
};
const readItems = cache(async () => {
  await connection();
  return listCollection(false, ["book", "artwork", "boardgame"]);
});
export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return subpageMetadata(locale, {
    path: "/collection",
    title: locale === "ko" ? "비트코인 도서와 작품" : "Bitcoin books and art",
    description: locale === "ko" ? "비트코인 센터 서울에 비치한 비트코인 도서와 작품, 보드게임을 소개합니다" : "Bitcoin books, art and board games kept at Bitcoin Center Seoul",
    listed: (await readItems()).length > 0,
  });
}
export default async function CollectionPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const { kind } = await searchParams;
  return (
    <CollectionFrame
      locale={locale}
      section="library"
      title={collectionCopy[locale].title}
    >
      <CollectionGallery
        records={await readItems()}
        locale={locale}
        kind={typeof kind === "string" ? kind : "all"}
      />
    </CollectionFrame>
  );
}
