import type { Item, Preferences } from "./types.ts";
import type { LearnedProfile, EventHistory } from "./personal.ts";

const patterns: Record<string, RegExp> = {
  "AI agents":
    /\bagents?\b|agentic|\bmcp\w*\b|grok|claude|chatgpt|codex|人工智能|智能体/i,
  Startups:
    /startup|founder|fundrais|venture|pitch|launch|investor|entrepreneur|创业|融资/i,
  Research:
    /research|paper|benchmark|training|inference|\bllm\b|model|研究|模型/i,
  "Developer tools":
    /\bdevelopers?\b|\bcoding\b|\bcode\b|\bapi\b|\bsdk\b|\bdatabases?\b|\bengineering\b|\bgithub\b|开发|编程/i,
  Design: /\bdesign(?:er)?s?\b|\bcreatives?\b|\bux\b|\binterfaces?\b|\bproducts?\b|设计|产品/i,
  "Open source": /\bopen[\s-](?:source|weights?)\b|\bhugging\s?face\b|\bgithub\b|开源/i,
};
export function plain(input: unknown, max = 2000): string {
  return String(input ?? "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const codepoint = Number.parseInt(hex, 16);
      return codepoint <= 0x10ffff ? String.fromCodePoint(codepoint) : "";
    })
    .replace(/&#(\d+);/g, (_, n) =>
      Number(n) <= 0x10ffff ? String.fromCodePoint(Number(n)) : "",
    )
    .replace(/&nbsp;/g, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}
export function safeUrl(value: unknown): string {
  try {
    const u = new URL(String(value));
    return u.protocol === "https:" && !u.username && !u.password ? u.href : "";
  } catch {
    return "";
  }
}
export function canonicalUrl(value: string): string {
  try {
    const u = new URL(value);
    u.hash = "";
    for (const k of [...u.searchParams.keys()])
      if (/^utm_|^(ref|source|fbclid|gclid)$/.test(k)) u.searchParams.delete(k);
    return u.href.replace(/\/$/, "");
  } catch {
    return value;
  }
}
export function topicMatches(text: string): string[] {
  return Object.entries(patterns)
    .filter(([, re]) => re.test(text))
    .map(([k]) => k);
}
export function rank(
  items: Item[],
  prefs: Preferences,
  hidden: Set<string> = new Set(),
  now = Date.now(),
  profile?: LearnedProfile,
  history: EventHistory[] = [],
): Item[] {
  const out: Item[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (hidden.has(item.id)) continue;
    const learned = prefs.learn_from_history !== false ? profile : undefined;
    if (item.owner === "public" && !prefs.sources.includes(item.source_id) &&
      !(item.source_id.startsWith("luma-") && learned?.cities.some(c => c.weight >= 3 && item.source_id === `luma-${c.name}`)))
      continue;
    if (history.some(e => e.url && canonicalUrl(e.url) === canonicalUrl(item.url) && ["confirmed","cancelled"].includes(e.status))) continue;
    const text = `${item.title} ${item.summary} ${item.author}`;
    if (
      prefs.muted.some(
        (w) => w.trim() && text.toLowerCase().includes(w.toLowerCase()),
      )
    )
      continue;
    if (
      item.kind === "event" &&
      (!item.start_at || Date.parse(item.end_at || item.start_at) < now)
    )
      continue;
    const key = canonicalUrl(item.url);
    if (seen.has(key)) continue;
    seen.add(key);
    const topics = topicMatches(text),
      matches = topics.filter((t) => prefs.topics.includes(t));
    const keywords = prefs.keywords
      .split(",")
      .map((w) => w.trim())
      .filter(Boolean)
      .filter((w) => text.toLowerCase().includes(w.toLowerCase()));
    const age = Math.max(0, (now - Date.parse(item.published_at)) / 3600000);
    const reasons = [
      ...matches.map((t) => `topic:${t}`),
      ...keywords.map((t) => `keyword:${t}`),
    ];
    let score =
      matches.length * 15 + keywords.length * 55 + Math.max(0, 12 - age / 24);
    const interests = learned?.topics.filter(t => topics.includes(t.name)) || [];
    for (const interest of interests) score += Math.min(18, interest.weight * 2);
    if (interests.length) reasons.unshift(`history:${interests[0].name}`);
    if (item.kind === "event") {
      // Do not turn a broad city calendar into a list of unrelated social events.
      if (!matches.length && !keywords.length && !interests.length) continue;
      const local = `${item.location} ${item.title}`;
      const cities: Record<string, RegExp> = { seattle: /seattle|bellevue|redmond/i, sf: /san francisco|bay area|palo alto|mountain view|san jose/i, nyc: /new york|brooklyn|manhattan/i, london: /london/i };
      const matchedCity = learned?.cities.find(c => cities[c.name]?.test(local));
      if (matchedCity) { score += Math.min(22, matchedCity.weight * 3); reasons.unshift(`history-city:${matchedCity.name}`); }
      const hours = (Date.parse(item.start_at!) - now) / 3600000;
      score += Math.max(0, 15 - hours / 24);
      if (hours < 72) {
        reasons.push("soon");
        score += 5;
      }
    }
    if (item.owner !== "public") {
      score += 8;
      reasons.push("personal");
    }
    if (!reasons.length) reasons.push("source");
    out.push({ ...item, topics, reasons, score });
  }
  return out.sort(
    (a, b) =>
      (b.score || 0) - (a.score || 0) ||
      b.published_at.localeCompare(a.published_at),
  );
}
export function selectBrief(items: Item[], limit: number): Item[] {
  const selected: Item[] = [];
  const counts: Record<string, number> = {};
  const kinds: Record<string, number> = {};
  // Reserve room for reading and personal posts before filling from plentiful calendars.
  for (const kind of ["post", "article", "event"]) {
    const first = items.find((i) => i.kind === kind);
    if (first && selected.length < limit) {
      selected.push(first);
      counts[first.source_id] = (counts[first.source_id] || 0) + 1;
      kinds[kind] = 1;
    }
  }
  for (const i of items) {
    if (selected.some((x) => x.id === i.id)) continue;
    if ((counts[i.source_id] || 0) >= Math.ceil(limit / 2)) continue;
    if (i.kind === "event" && (kinds.event || 0) >= Math.ceil(limit / 3))
      continue;
    selected.push(i);
    counts[i.source_id] = (counts[i.source_id] || 0) + 1;
    kinds[i.kind] = (kinds[i.kind] || 0) + 1;
    if (selected.length >= limit) break;
  }
  for (const i of items)
    if (selected.length < limit && !selected.some((x) => x.id === i.id))
      selected.push(i);
  return selected.sort((a, b) => (b.score || 0) - (a.score || 0));
}
export function markdown(items: Item[], day: string): string {
  return (
    `# Daybreak · ${day}\n\n${items.length} things worth your attention.\n\n` +
    items
      .map(
        (i) =>
          `## ${i.title}\n\n${i.summary}\n\n${i.start_at ? `When: ${i.start_at}\nWhere: ${i.location || "See event page"}\n\n` : ""}Source: [${i.author || i.source_id}](${i.url})\n`,
      )
      .join("\n") +
    "\nPrepared from source excerpts and your interests. Check original sources for full context.\n"
  );
}
const icsEscape = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
export function calendar(items: Item[]): string {
  const dt = (s: string) =>
    new Date(s)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Daybreak//Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];
  for (const i of items.filter((i) => i.start_at))
    lines.push(
      "BEGIN:VEVENT",
      `UID:${i.id}@daybreak`,
      `DTSTAMP:${dt(new Date().toISOString())}`,
      `DTSTART:${dt(i.start_at!)}`,
      `DTEND:${dt(i.end_at || new Date(Date.parse(i.start_at!) + 3600000).toISOString())}`,
      `SUMMARY:${icsEscape(i.title)}`,
      `LOCATION:${icsEscape(i.location)}`,
      `DESCRIPTION:${icsEscape(i.summary + "\n" + i.url)}`,
      `URL:${i.url}`,
      "END:VEVENT",
    );
  lines.push("END:VCALENDAR");
  return (
    lines
      .map((line) => {
        const parts: string[] = [];
        let part = "";
        let bytes = 0;
        for (const c of line) {
          const n = new TextEncoder().encode(c).length;
          if (bytes + n > 73) {
            parts.push(part);
            part = " ";
            bytes = 1;
          }
          part += c;
          bytes += n;
        }
        parts.push(part);
        return parts.join("\r\n");
      })
      .join("\r\n") + "\r\n"
  );
}
