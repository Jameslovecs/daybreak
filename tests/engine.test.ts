import { test } from "node:test";
import assert from "node:assert/strict";
import {
  rank,
  selectBrief,
  calendar,
  plain,
  safeUrl,
  canonicalUrl,
  topicMatches,
} from "../lib/engine.ts";
import { parseRss, parseLuma, blogExcerpt, makeItem } from "../lib/feeds.ts";
import { DEFAULTS, SOURCES } from "../lib/types.ts";
const at = Date.parse("2026-12-10T12:00:00Z");
const make = async (o = {}) =>
  makeItem({
    title: "AI agent developer launch",
    url: "https://example.com/story",
    source_id: "hn",
    published_at: "2026-12-10T11:00:00Z",
    ...o,
  });
test("rank respects disabled sources, hidden and muted entries", async () => {
  const item = await make();
  assert.equal(
    rank([item], { ...DEFAULTS, sources: [] }, new Set(), at).length,
    0,
  );
  assert.equal(rank([item], DEFAULTS, new Set([item.id]), at).length, 0);
  assert.equal(
    rank([item], { ...DEFAULTS, muted: ["developer"] }, new Set(), at).length,
    0,
  );
});
test("canonical duplicate URLs are merged and keywords change ranking", async () => {
  const a = await make({ url: "https://example.com/a?utm_source=x" }),
    b = await make({ url: "https://example.com/a" }),
    c = await make({
      url: "https://example.com/c",
      title: "A founder explains DenaliDB",
    });
  const r = rank(
    [a, b, c],
    { ...DEFAULTS, keywords: "DenaliDB" },
    new Set(),
    at,
  );
  assert.equal(r.length, 2);
  assert.equal(r[0].title, c.title);
});
test("past events and unrelated city events do not enter brief", async () => {
  const past = await make({ kind: "event", start_at: "2026-12-09T10:00:00Z" }),
    unrelated = await make({
      kind: "event",
      url: "https://example.com/party",
      title: "A holiday dance party",
      start_at: "2026-12-15T10:00:00Z",
    });
  assert.equal(rank([past, unrelated], DEFAULTS, new Set(), at).length, 0);
});
test("a generic community event is not evidence of an open-source interest", async () => {
  const unrelated = await make({
    kind: "event",
    url: "https://example.com/community-event",
    title: "Community gathering and remembrance",
    author: "Community",
    location: "San Francisco",
    start_at: "2026-12-15T10:00:00Z",
  });
  const profile = {events: 1, signals: 1, topics: [{name: "Open source", weight: 10, examples: []}], cities: [{name: "sf", weight: 10}], updated_at: null, explanation: ""};
  assert.equal(rank([unrelated], {...DEFAULTS, topics: ["Open source"]}, new Set(), at, profile).length, 0);
  assert.deepEqual(topicMatches("Running production with agents"), ["AI agents"]);
  assert.ok(topicMatches("Open-source developer community").includes("Open source"));
  assert.ok(topicMatches("Product designers and creative interfaces").includes("Design"));
});
test("private agent items are not filtered out by public source selection", async () => {
  const item = await makeItem(
    {
      title: "Private AI finding",
      url: "https://example.com/private",
      source_id: "agent:Grok",
    },
    "user-a",
  );
  assert.equal(
    rank([item], { ...DEFAULTS, sources: [] }, new Set(), at).length,
    1,
  );
});
test("daily selection gives multiple sources room", async () => {
  const items = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      make({
        url: "https://example.com/" + i,
        source_id: i < 6 ? "hn" : "huggingface",
      }),
    ),
  );
  const chosen = selectBrief(items, 5);
  assert.equal(chosen.length, 5);
  assert.equal(chosen.filter((i) => i.source_id === "huggingface").length, 2);
});
test("RSS strips markup, decodes entities, and rejects unsafe links", async () => {
  const xml =
    "<rss><channel><item><title><![CDATA[AI &amp; coding]]></title><link>https://example.com/a</link><description><![CDATA[<p>Actual description</p><script>alert(1)</script>]]></description><pubDate>Thu, 10 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Unsafe</title><link>javascript:alert(1)</link></item></channel></rss>";
  const items = await parseRss(xml, SOURCES[1]);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "AI & coding");
  assert.equal(items[0].summary, "Actual description");
});
test("Luma parses dates and protects hidden street addresses", async () => {
  const event = {
    name: "AI founders",
    url: "founders",
    visibility: "public",
    start_at: "2026-12-11T18:00:00Z",
    end_at: "2026-12-11T20:00:00Z",
    geo_address_visibility: "private",
    geo_address_info: {
      address: "SECRET ADDRESS",
      city_state: "San Francisco, CA",
    },
    waitlist_status: "active",
  };
  const html =
    '<script id="__NEXT_DATA__">' +
    JSON.stringify({
      props: {
        pageProps: {
          initialData: {
            data: { events: [{ event, calendar: { name: "Community" } }] },
          },
        },
      },
    }) +
    "</script>";
  const items = await parseLuma(html, SOURCES[2]);
  assert.equal(items.length, 1);
  assert.equal(items[0].location, "San Francisco, CA");
  assert.match(items[0].summary, /Waitlist/);
});
test("calendar escapes injected lines, commas and folds long unicode safely", async () => {
  const e = await make({
    title: "AI, founders;\nBEGIN:VEVENT " + "创业".repeat(40),
    kind: "event",
    start_at: "2026-12-11T18:00:00Z",
    end_at: "2026-12-11T20:00:00Z",
  });
  const ics = calendar([e]);
  assert.match(ics, /DTSTART:20261211T180000Z/);
  assert.equal(ics.split("\r\n").filter((s) => s === "BEGIN:VEVENT").length, 1);
  assert.ok(ics.split("\r\n").every((s) => Buffer.byteLength(s) <= 75));
});
test("links cannot execute script or embed credentials", () => {
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl("https://user:password@example.com"), "");
  assert.equal(
    canonicalUrl("https://example.com/a?utm_medium=x#fragment"),
    "https://example.com/a",
  );
  assert.equal(plain("<script>bad()</script><b>Good</b>"), "Good");
  assert.equal(
    plain("We&#x27;ve decoded &#X1F305; correctly."),
    "We've decoded 🌅 correctly.",
  );
  assert.equal(
    plain("&lt;script&gt;bad()&lt;/script&gt;&lt;b&gt;Good&lt;/b&gt;"),
    "Good",
  );
  assert.equal(plain("&#x110000;&#99999999;Safe"), "Safe");
});

test("blog excerpts are source paragraphs, not navigation or script", () => {
  const html =
    '<p>Navigation paragraph that should be ignored even if it is sufficiently long to qualify.</p><div class="blog-content"><p>This is the actual article introduction about an AI agent. It contains useful source context.</p><script>bad()</script></div>';
  assert.match(blogExcerpt(html), /actual article/);
  assert.ok(!blogExcerpt(html).includes("Navigation"));
});

test("personal posts and reading survive a calendar-heavy brief", async () => {
  const events = await Promise.all(
    Array.from({ length: 12 }, (_, n) =>
      make({
        url: "https://example.com/event" + n,
        kind: "event",
        source_id: n % 2 ? "luma-sf" : "luma-bond",
        score: 100 - n,
      }),
    ),
  );
  const post = await make({
    url: "https://example.com/post",
    kind: "post",
    source_id: "agent:X",
    score: 12,
  });
  const article = await make({
    url: "https://example.com/article",
    kind: "article",
    score: 15,
  });
  const result = selectBrief([...events, article, post], 8);
  assert.ok(result.some((i) => i.kind === "post"));
  assert.ok(result.some((i) => i.kind === "article"));
  assert.equal(result.length, 8);
});
