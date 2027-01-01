/**
 * Text for search engines, feeds and analytics: no word joiners, and styled Latin letters such as
 * 𝗕𝗶𝘁𝗰𝗼𝗶𝗻 become the plain ones people type.
 */
export function withoutWordJoiners(value: string): string {
  return value.replaceAll("\u2060", "").replace(/[\u{1D400}-\u{1D7FF}]+/gu, (styled) => styled.normalize("NFKC"));
}
