import { plain, safeUrl } from "./engine.ts";
import type { Item, Source } from "./types.ts";

export async function hash(text: string): Promise<string> {
  return [
    ...new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
    ),
  ]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}
export async function makeItem(
  input: Partial<Item> & { url: string; title: string; source_id: string },
  owner = "public",
): Promise<Item> {
  const now = new Date().toISOString();
  return {
    owner,
    kind: "article",
    summary: "",
    author: "",
    published_at: now,
    fetched_at: now,
    start_at: null,
    end_at: null,
    location: "",
    image: "",
    extra: "{}",
    ...input,
    id: (await hash(input.url)).slice(0, 32),
  };
}
function tag(xml: string, name: string): string {
  const value =
    xml.match(
      new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, "i"),
    )?.[1] || "";
  return value.replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1");
}
export async function parseRss(xml: string, source: Source): Promise<Item[]> {
  const entries = [
    ...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi),
  ].slice(0, 60);
  return (
    await Promise.all(
      entries.map(async ([, , chunk]) => {
        const url = safeUrl(
          plain(tag(chunk, "link")) ||
            chunk.match(/<link[^>]*href=["']([^"']+)["']/)?.[1],
        );
        const title = plain(tag(chunk, "title"), 300);
        if (!url || !title) return null;
        const raw =
          tag(chunk, "description") ||
          tag(chunk, "summary") ||
          tag(chunk, "content:encoded");
        let summary = plain(raw, 650);
        if (source.id === "hn")
          summary =
            summary.replace(/Article URL:.*$/, "").trim() ||
            "A conversation from Hacker News. Open the original for the full story and context.";
        const date = Date.parse(
          tag(chunk, "pubDate") ||
            tag(chunk, "published") ||
            tag(chunk, "updated"),
        );
        return makeItem({
          source_id: source.id,
          url,
          title,
          summary,
          author:
            plain(tag(chunk, "dc:creator") || tag(chunk, "author"), 100) ||
            source.name,
          published_at: Number.isFinite(date)
            ? new Date(date).toISOString()
            : new Date().toISOString(),
          extra: JSON.stringify({
            provenance: "public-feed",
            sourceUrl: source.url,
            comments: safeUrl(tag(chunk, "comments")),
          }),
        });
      }),
    )
  ).filter((x): x is Item => !!x);
}
export async function parseLuma(html: string, source: Source): Promise<Item[]> {
  const raw = html.match(
    /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/,
  )?.[1];
  if (!raw)
    throw new Error("The event page format changed or access was blocked.");
  const data = JSON.parse(raw)?.props?.pageProps?.initialData?.data;
  const entries = data?.events || data?.upcoming?.entries || [];
  if (!Array.isArray(entries))
    throw new Error("The event calendar could not be read.");
  return (
    await Promise.all(
      entries.slice(0, 100).map(async (row: any) => {
        const e = row.event;
        if (!e?.name || !e?.url || !e?.start_at || e.visibility !== "public")
          return null;
        const start = Date.parse(e.start_at),
          end = Date.parse(e.end_at || e.start_at);
        if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
        const url = safeUrl(`https://luma.com/${e.url}`);
        const hosts = (row.hosts || [])
          .map((h: any) => h.name)
          .filter(Boolean)
          .join(", ");
        const author = plain(row.calendar?.name || hosts || source.name, 140);
        const location = plain(
          e.geo_address_info?.city_state ||
            e.geo_address_info?.city ||
            (e.location_type === "online" ? "Online" : ""),
          180,
        );
        const venue =
          e.geo_address_visibility === "public"
            ? plain(e.geo_address_info?.address || "", 150)
            : "";
        const status =
          e.waitlist_status === "active"
            ? "Waitlist"
            : row.ticket_info?.is_sold_out
              ? "Sold out"
              : "";
        return makeItem({
          source_id: source.id,
          kind: "event",
          url,
          title: plain(e.name, 300),
          summary: plain(
            e.description_short ||
              `${author}${location ? ` · ${location}` : ""}. ${status ? status + ". " : ""}See the event page for the agenda, availability, and registration.`,
            650,
          ),
          author,
          location: venue ? `${venue}, ${location}` : location,
          image: safeUrl(e.cover_url),
          start_at: new Date(start).toISOString(),
          end_at: new Date(end).toISOString(),
          extra: JSON.stringify({
            provenance: "public-calendar",
            sourceUrl: source.url,
            timezone: e.timezone,
            city: source.city,
            status,
          }),
        });
      }),
    )
  ).filter((x): x is Item => !!x);
}
export async function fetchSource(source: Source): Promise<Item[]> {
  if (source.id === "hn") {
    try {
      return await fetchRssOrLuma(source);
    } catch {
      const endpoint =
        "https://hn.algolia.com/api/v1/search_by_date?query=AI&tags=story&hitsPerPage=40";
      const response = await fetch(endpoint, {
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok)
        throw new Error(
          `Hacker News RSS and search are unavailable (HTTP ${response.status}). Previous results are kept.`,
        );
      const data = (await response.json()) as { hits: any[] };
      if (!Array.isArray(data.hits) || !data.hits.length)
        throw new Error("Hacker News search returned no stories.");
      return Promise.all(
        data.hits
          .filter((h) => h.title)
          .slice(0, 40)
          .map((h) =>
            makeItem({
              source_id: source.id,
              title: plain(h.title, 300),
              url:
                safeUrl(h.url) ||
                `https://news.ycombinator.com/item?id=${encodeURIComponent(h.objectID)}`,
              summary:
                plain(h.story_text || "", 650) ||
                "A conversation from Hacker News. Open the original for the full story and context.",
              author: plain(h.author, 100),
              published_at: new Date(h.created_at).toISOString(),
              extra: JSON.stringify({
                provenance: "public-search",
                sourceUrl: endpoint,
                comments: `https://news.ycombinator.com/item?id=${encodeURIComponent(h.objectID)}`,
              }),
            }),
          ),
      );
    }
  }
  return fetchRssOrLuma(source);
}
export function blogExcerpt(html: string): string {
  const start = html.indexOf("blog-content");
  if (start < 0) return "";
  const paragraphs = [
    ...html.slice(start).matchAll(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/gi),
  ]
    .map((m) => plain(m[1], 800))
    .filter((p) => p.length > 70);
  const text = paragraphs.slice(0, 2).join(" ");
  if (text.length <= 420) return text;
  return text.slice(0, 420).replace(/\s+\S*$/, "") + "…";
}
export async function enrichHuggingFace(items: Item[]): Promise<void> {
  const pending = items
    .filter(
      (i) =>
        !i.summary &&
        new URL(i.url).hostname === "huggingface.co" &&
        new URL(i.url).pathname.startsWith("/blog/"),
    )
    .slice(0, 36);
  for (let n = 0; n < pending.length; n += 2) {
    await Promise.all(
      pending.slice(n, n + 2).map(async (item) => {
        try {
          const r = await fetch(item.url, {
            redirect: "manual",
            signal: AbortSignal.timeout(8000),
          });
          if (!r.ok) return;
          const html = await r.text();
          if (html.length > 2000000) return;
          item.summary = blogExcerpt(html);
        } catch {
          /* Feed item remains usable; no invented excerpt. */
        }
      }),
    );
  }
}
async function fetchRssOrLuma(source: Source): Promise<Item[]> {
  const response = await fetch(source.url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (compatible; Daybreak/1.0; public-feed-reader)",
      Accept:
        source.type === "luma"
          ? "text/html"
          : "application/rss+xml, application/xml, text/xml",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(18000),
  });
  if (!response.ok)
    throw new Error(
      `Source returned HTTP ${response.status}. Your last successful results are kept.`,
    );
  const text = await response.text();
  if (text.length > 3000000) throw new Error("Source response is too large.");
  const items =
    source.type === "luma"
      ? await parseLuma(text, source)
      : await parseRss(text, source);
  if (!items.length)
    throw new Error("No readable entries returned. Previous results are kept.");
  return items;
}
