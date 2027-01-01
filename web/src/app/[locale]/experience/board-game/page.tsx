import { cache } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { hasLocale } from "next-intl";
import { CollectionFrame, CollectionGrid, boardGameCopy } from "@/components/site/collection-public";
import { subpageMetadata } from "@/content/site";
import { routing } from "@/i18n/routing";
import { listCollection } from "@/server/collection";

const readItems = cache(async () => {
  await connection();
  return listCollection(false, ["boardgame"]);
});
type Props = { readonly params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const { title, introduction } = boardGameCopy[locale];
  return subpageMetadata(locale, { path: "/experience/board-game", title, description: introduction, listed: (await readItems()).length > 0 });
}
export default async function BoardGamePage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return <CollectionFrame locale={locale} section="boardgame" title={boardGameCopy[locale].title}><CollectionGrid records={await readItems()} locale={locale} empty={boardGameCopy[locale].empty} /></CollectionFrame>;
}
