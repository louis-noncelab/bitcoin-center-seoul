// Tells IndexNow engines (Bing, Naver, Yandex) which public pages changed: https://www.indexnow.org/documentation
// Run daily from cron. Pass --all once after a release that changes every page.
const origin = "https://bitcoincenterseoul.com";
// Public by design: engines read the same value from public/<key>.txt to confirm the site owner sent the list.
const key = "bd3c32e6a41d9f277f56d3d42a79f3e6";
// An hour more than the daily interval, so a late run misses nothing.
const windowMs = 25 * 3_600_000;

export function changedUrls(sitemap, since) {
  return [...sitemap.matchAll(/<url>\s*<loc>([^<]+)<\/loc>([\s\S]*?)<\/url>/g)].flatMap(([, url, rest]) => {
    const modified = Date.parse(/<lastmod>([^<]+)</.exec(rest)?.[1] ?? "");
    return since === 0 || modified >= since ? [url] : [];
  });
}

if (import.meta.main) {
  const sitemap = await fetch(`${origin}/sitemap.xml`);
  if (!sitemap.ok) throw new Error(`Sitemap returned ${sitemap.status}`);
  const urlList = changedUrls(await sitemap.text(), process.argv.includes("--all") ? 0 : Date.now() - windowMs);
  if (urlList.length) {
    const response = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: new URL(origin).host, key, urlList }),
    });
    if (!response.ok) throw new Error(`IndexNow returned ${response.status}`);
  }
  console.log(`${urlList.length} changed pages sent`);
}
