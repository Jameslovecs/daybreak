const $ = (id) => document.getElementById(id);
const defaults = {
  site: "https://daybreak-brief.jamesbonds520.chatgpt.site",
  token: "",
  time: "07:45",
  enabled: false,
  xEnabled: true,
  lumaUrl: "https://luma.com/genai-sf",
};
async function load() {
  const s = { ...defaults, ...(await chrome.storage.local.get()) };
  for (const key of Object.keys(defaults)) {
    if (typeof defaults[key] === "boolean") $(key).checked = s[key];
    else $(key).value = s[key];
  }
  render(s);
}
function render(s) {
  $("sync").disabled = !!s.running;
  $("sync").textContent = s.running ? "Syncing…" : "Sync now";
  $("status").textContent =
    (s.lastSync
      ? "Last sync: " + new Date(s.lastSync).toLocaleString() + "\n"
      : "") +
    (s.lastResults || [])
      .map((r) => r.source + ": " + (r.error || r.count + " items delivered"))
      .join("\n");
}
async function save() {
  const s = {};
  for (const key of Object.keys(defaults))
    s[key] =
      typeof defaults[key] === "boolean" ? $(key).checked : $(key).value.trim();
  const url = new URL(s.site);
  if (url.protocol !== "https:" || url.username || url.password)
    throw new Error("Use an HTTPS site URL.");
  s.site = url.origin;
  if (!/^dbk_[a-f0-9]{64}$/.test(s.token))
    throw new Error("Paste a valid Daybreak ingest key.");
  if (s.lumaUrl) {
    const l = new URL(s.lumaUrl);
    if (l.protocol !== "https:" || !["luma.com", "lu.ma"].includes(l.hostname))
      throw new Error("Use a luma.com calendar URL.");
  }
  if (!s.xEnabled && !s.lumaUrl) throw new Error("Choose at least one source.");
  const permission = await chrome.permissions.request({
    origins: [s.site + "/*"],
  });
  if (!permission)
    throw new Error("Website access is needed to deliver your findings.");
  await chrome.storage.local.set(s);
  await chrome.runtime.sendMessage({ type: "schedule" });
  $("saveMessage").textContent = "Settings saved.";
}
$("save").addEventListener("click", () =>
  save().catch((e) => ($("saveMessage").textContent = e.message)),
);
$("sync").addEventListener("click", async () => {
  try {
    await save();
    $("sync").disabled = true;
    $("sync").textContent = "Syncing…";
    const r = await chrome.runtime.sendMessage({ type: "sync" });
    if (r.error) $("saveMessage").textContent = r.error;
    render(await chrome.storage.local.get());
  } catch (e) {
    $("saveMessage").textContent = e.message;
    $("sync").disabled = false;
    $("sync").textContent = "Sync now";
  }
});
chrome.storage.onChanged.addListener(async () =>
  render(await chrome.storage.local.get()),
);
load();
