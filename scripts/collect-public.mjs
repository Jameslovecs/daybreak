// Runs on a free GitHub Actions runner, or locally for an explicit verification.
// Only public catalog URLs are fetched. The collector key cannot read private data.
import { SOURCES } from "../lib/types.ts";
import { fetchSource, enrichHuggingFace } from "../lib/feeds.ts";
const site = process.env.SITE_URL;
const key = process.env.PUBLIC_SYNC_KEY;
if (!site || !key)
  throw new Error("SITE_URL and PUBLIC_SYNC_KEY are required.");
const origin = new URL(site).origin;
if (!origin.startsWith("https://"))
  throw new Error("Use an HTTPS destination.");
let success = 0;
for (const source of SOURCES) {
  try {
    const items = await fetchSource(source);
    if (source.id === "huggingface") await enrichHuggingFace(items);
    const r = await fetch(origin + "/api/source-sync", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ source_id: source.id, items }),
      signal: AbortSignal.timeout(25000),
    });
    if (!r.ok) throw new Error("Delivery returned HTTP " + r.status);
    const receipt = await r.json();
    console.log(
      source.id + ": " + receipt.accepted + " public items delivered.",
    );
    success++;
  } catch (e) {
    const error = String(e.message).slice(0, 250);
    console.error(source.id + ": " + error);
    await fetch(origin + "/api/source-sync", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ source_id: source.id, error, items: [] }),
      signal: AbortSignal.timeout(15000),
    }).catch(() => {});
  }
  // Deliberately space requests rather than retrying a rate-limited provider.
  await new Promise((r) => setTimeout(r, 1500));
}
if (success !== SOURCES.length) process.exitCode = 1;
