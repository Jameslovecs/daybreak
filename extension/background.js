const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const ALARM = "daybreak-daily";
const defaultSettings = {
  site: "https://daybreak-brief.jamesbonds520.chatgpt.site",
  token: "",
  time: "07:45",
  enabled: false,
  xEnabled: true,
  lumaUrl: "https://luma.com/genai-sf",
};
async function schedule() {
  const s = { ...defaultSettings, ...(await chrome.storage.local.get()) };
  await chrome.alarms.clear(ALARM);
  if (!s.enabled) return;
  const next = new Date();
  const [h, m] = s.time.split(":").map(Number);
  next.setHours(h, m, 0, 0);
  if (next.getTime() <= Date.now()) next.setDate(next.getDate() + 1);
  await chrome.alarms.create(ALARM, { when: next.getTime() });
}
chrome.runtime.onInstalled.addListener(() => schedule());
chrome.runtime.onStartup.addListener(async () => {
  await chrome.storage.local.set({ running: false });
  await schedule();
});
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM) {
    try {
      await sync();
    } finally {
      await schedule();
    }
  }
});
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if (m.type === "schedule") {
    schedule().then(() => reply({ ok: true }));
    return true;
  }
  if (m.type === "sync") {
    sync()
      .then((result) => reply(result))
      .catch((e) => reply({ error: e.message }));
    return true;
  }
});
async function waitForTab(id) {
  for (let n = 0; n < 40; n++) {
    const t = await chrome.tabs.get(id);
    if (t.status === "complete") return;
    await sleep(500);
  }
  throw new Error("Page loading timed out.");
}
async function readX() {
  const tab = await chrome.tabs.create({
    url: "https://x.com/home?f=live",
    active: false,
  });
  try {
    await waitForTab(tab.id);
    await sleep(4000);
    // Refuse to mistake For You for Following. The user remains in control of login.
    const selected = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const tabs = [...document.querySelectorAll('[role="tab"]')];
        const following = tabs.find((t) =>
          /^(Following|正在关注|已关注|关注中|フォロー中)$/i.test(
            t.textContent.trim(),
          ),
        );
        if (following) {
          following.click();
          return true;
        }
        return false;
      },
    });
    if (!selected[0]?.result)
      throw new Error(
        "Following tab not found. Sign in to X in Chrome and resolve any verification screen.",
      );
    await sleep(2500);
    const verified = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const active = document.querySelector('[role="tab"][aria-selected="true"]');
        return !!active && /^(Following|正在关注|已关注|关注中|フォロー中)$/i.test(
          active.textContent.trim(),
        );
      },
    });
    if (!verified[0]?.result)
      throw new Error("X did not switch to Following. No posts were collected.");
    const items = new Map();
    for (let pass = 0; pass < 6; pass++) {
      const result = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () =>
          [...document.querySelectorAll('article[data-testid="tweet"]')]
            .map((el) => {
              const time = el.querySelector("time");
              const anchor = time?.closest("a");
              const text =
                el.querySelector('[data-testid="tweetText"]')?.innerText || "";
              const author =
                el
                  .querySelector('[data-testid="User-Name"]')
                  ?.innerText?.split("\n")
                  .slice(0, 2)
                  .join(" ") || "";
              if (!anchor || !text) return null;
              return {
                url: new URL(anchor.getAttribute("href"), location.origin).href,
                title: text.slice(0, 170) + (text.length > 170 ? "…" : ""),
                summary: text.slice(0, 2500),
                author: author.slice(0, 140),
                published_at: time.dateTime,
                kind: "post",
              };
            })
            .filter(Boolean),
      });
      for (const item of result[0]?.result || []) items.set(item.url, item);
      if (items.size >= 60) break;
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => window.scrollBy(0, Math.round(innerHeight * 1.7)),
      });
      await sleep(1200);
    }
    if (!items.size)
      throw new Error(
        "No readable X posts. Check your login or try again later.",
      );
    return [...items.values()].slice(0, 60);
  } finally {
    await chrome.tabs.remove(tab.id).catch(() => {});
  }
}
async function readLuma(url) {
  const u = new URL(url);
  if (!["luma.com", "lu.ma"].includes(u.hostname) || u.protocol !== "https:")
    throw new Error("Use an HTTPS luma.com calendar URL.");
  const tab = await chrome.tabs.create({ url: u.href, active: false });
  try {
    await waitForTab(tab.id);
    await sleep(1500);
    const result = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const raw = document.querySelector("#__NEXT_DATA__")?.textContent;
        if (!raw) return [];
        const d = JSON.parse(raw)?.props?.pageProps?.initialData?.data;
        const rows = d?.events || d?.upcoming?.entries || [];
        return rows
          .map((row) => {
            const e = row.event;
            if (!e?.url || !e?.start_at || e.visibility !== "public")
              return null;
            const author =
              row.calendar?.name ||
              (row.hosts || []).map((h) => h.name).join(", ") ||
              "Luma";
            return {
              kind: "event",
              title: e.name.slice(0, 300),
              url: "https://luma.com/" + e.url,
              summary: (
                e.description_short ||
                author +
                  " · See the event page for the full agenda and registration."
              ).slice(0, 2500),
              author: author.slice(0, 140),
              start_at: e.start_at,
              end_at: e.end_at || e.start_at,
              location: (
                e.geo_address_info?.city_state ||
                e.geo_address_info?.city ||
                ""
              ).slice(0, 200),
            };
          })
          .filter(Boolean)
          .slice(0, 100);
      },
    });
    const items = result[0]?.result || [];
    if (!items.length)
      throw new Error("No public events found in this Luma calendar.");
    return items;
  } finally {
    await chrome.tabs.remove(tab.id).catch(() => {});
  }
}
async function send(settings, agent, items) {
  const site = new URL(settings.site);
  if (site.protocol !== "https:" || site.username || site.password)
    throw new Error("Daybreak URL must use HTTPS.");
  const r = await fetch(site.origin + "/api/ingest", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + settings.token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ agent, items }),
    signal: AbortSignal.timeout(25000),
  });
  const b = await r.json();
  if (!r.ok) throw new Error(b.error || "Delivery failed");
  return b.accepted;
}
async function sync() {
  const state = await chrome.storage.local.get();
  if (state.running && Date.now() - (state.runningAt || 0) < 150000)
    return { error: "A sync is already running." };
  const s = { ...defaultSettings, ...state };
  if (!s.token) throw new Error("Add an ingest key first.");
  await chrome.storage.local.set({
    running: true,
    runningAt: Date.now(),
    lastError: "",
  });
  const results = [];
  try {
    if (s.xEnabled) {
      try {
        results.push({
          source: "X Following",
          count: await send(s, "X Following", await readX()),
        });
      } catch (e) {
        results.push({ source: "X Following", error: e.message });
      }
    }
    if (s.lumaUrl) {
      try {
        results.push({
          source: "Luma",
          count: await send(s, "Luma companion", await readLuma(s.lumaUrl)),
        });
      } catch (e) {
        results.push({ source: "Luma", error: e.message });
      }
    }
    const error = results
      .filter((r) => r.error)
      .map((r) => r.source + ": " + r.error)
      .join("\n");
    await chrome.storage.local.set({
      lastSync: new Date().toISOString(),
      lastResults: results,
      lastError: error,
    });
    return { results, error };
  } finally {
    await chrome.storage.local.set({ running: false });
  }
}
