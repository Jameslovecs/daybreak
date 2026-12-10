"use client";
import { useState, useEffect, useMemo } from "react";
import {
  Sunrise,
  BookOpen,
  CalendarDays,
  Bookmark,
  Radio,
  Cable,
  SlidersHorizontal,
  RefreshCw,
  Plus,
  Check,
  X,
  ExternalLink,
  Download,
  Copy,
  Search,
  ChevronRight,
  Clock,
  MapPin,
  Menu,
  LogOut,
  History,
  AlertCircle,
  FileText,
  EyeOff,
  Code2,
  Rss,
  KeyRound,
  Globe,
  Send,
  ShieldCheck,
  Trash2,
  LoaderCircle,
} from "lucide-react";
import { DEFAULTS, TOPICS, type Item, type Preferences } from "@/lib/types";
import { rank, selectBrief, markdown, calendar } from "@/lib/engine";
type Tab =
  | "today"
  | "events"
  | "saved"
  | "sources"
  | "connections"
  | "settings"
  | "history";
type Feedback = { item_id: string; action: string };
type SourceState = {
  id: string;
  name: string;
  description: string;
  url: string;
  type: string;
  count?: number;
  error?: string;
  success_at?: string;
};
interface Workspace {
  items: Item[];
  saved: Item[];
  preferences: Preferences;
  feedback: Feedback[];
  sources: SourceState[];
  user: { id: string; email: string } | null;
  imports: { id: string; agent: string; count: number; created_at: string }[];
  generated_at: string;
}
const KEY = "daybreak-v1";
const ZH: Record<string, string> = {
  "AI agents": "AI 智能体",
  Startups: "创业",
  Research: "研究",
  "Developer tools": "开发工具",
  Design: "设计",
  "Open source": "开源",
};
function download(name: string, content: string, type = "text/plain") {
  const u = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
async function api(path: string, method = "GET", value?: unknown) {
  const r = await fetch("/api/" + path, {
    method,
    headers: method === "POST" ? { "Content-Type": "application/json" } : {},
    body: value === undefined ? undefined : JSON.stringify(value),
  });
  const d: any = await r.json();
  if (!r.ok) throw new Error(d.error || `Request failed (${r.status})`);
  return d;
}
export default function Daybreak() {
  const [data, setData] = useState<Workspace | null>(null),
    [prefs, setPrefs] = useState<Preferences>(DEFAULTS),
    [feedback, setFeedback] = useState<Feedback[]>([]),
    [tab, setTab] = useState<Tab>("today");
  const [loading, setLoading] = useState(true),
    [refreshing, setRefreshing] = useState(false),
    [error, setError] = useState(""),
    [toast, setToast] = useState(""),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [menu, setMenu] = useState(false);
  const [modal, setModal] = useState<
      "import" | "privacy" | "help" | "onboard" | null
    >(null),
    [detail, setDetail] = useState<Item | null>(null),
    [tokens, setTokens] = useState<any[]>([]),
    [secret, setSecret] = useState(""),
    [tokenName, setTokenName] = useState("Browser companion"),
    [scope, setScope] = useState("ingest"),
    [importText, setImportText] = useState(""),
    [busy, setBusy] = useState(""),
    [history, setHistory] = useState<any[]>([]),
    [archive, setArchive] = useState<any | null>(null);
  const zh = prefs.language === "zh",
    t = (en: string, cn: string) => (zh ? cn : en);
  function persist(p: Preferences, f = feedback) {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({ preferences: p, feedback: f }),
      );
    } catch {}
  }
  const notify = (s: string) => setToast(s);
  async function load(initial = false) {
    try {
      const r = (await api("workspace")) as Workspace;
      setData(r);
      setError("");
      if (initial) {
        let local: any = null;
        try {
          local = JSON.parse(localStorage.getItem(KEY) || "null");
        } catch {}
        if (r.user) {
          setPrefs(r.preferences);
          setFeedback(r.feedback);
        } else if (local) {
          setPrefs({ ...DEFAULTS, ...local.preferences });
          setFeedback(local.feedback || []);
        }
        if (!r.items.length) {
          setRefreshing(true);
          await api("refresh", "POST", {});
          setData(await api("workspace"));
        }
      } else if (r.user) setFeedback(r.feedback);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }
  useEffect(() => {
    load(true);
    const h = location.hash.slice(1);
    if (
      [
        "today",
        "events",
        "saved",
        "sources",
        "connections",
        "settings",
        "history",
      ].includes(h)
    )
      setTab(h as Tab);
  }, []);
  useEffect(() => {
    document.documentElement.lang = zh ? "zh-CN" : "en";
  }, [zh]);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(""), 4200);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  useEffect(() => {
    if (modal || detail) {
      const handler = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          setModal(null);
          setDetail(null);
        }
      };
      document.addEventListener("keydown", handler);
      document.body.style.overflow = "hidden";
      return () => {
        document.removeEventListener("keydown", handler);
        document.body.style.overflow = "";
      };
    }
  }, [modal, detail]);
  useEffect(() => {
    if (tab === "connections" && data?.user)
      api("tokens")
        .then((r) => setTokens(r.tokens))
        .catch((e) => setError(e.message));
    if (tab === "history" && data?.user)
      api("history")
        .then((r) => setHistory(r.briefs))
        .catch((e) => setError(e.message));
  }, [tab, data?.user?.id]);
  function navigate(next: Tab) {
    setTab(next);
    setQuery("");
    setFilter("all");
    setMenu(false);
    setArchive(null);
    location.hash = next;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function savePrefs(next: Preferences, quiet = false) {
    const old = prefs;
    setPrefs(next);
    persist(next);
    if (data?.user)
      try {
        await api("preferences", "POST", next);
      } catch (e) {
        setPrefs(old);
        setError((e as Error).message);
        return;
      }
    if (!quiet)
      notify(
        t(
          "Preferences saved. Your brief is updated.",
          "偏好已保存，简报已更新。",
        ),
      );
  }
  async function act(i: Item, action: string) {
    const active = !feedback.some(
      (f) => f.item_id === i.id && f.action === action,
    );
    const next = active
      ? [...feedback, { item_id: i.id, action }]
      : feedback.filter((f) => !(f.item_id === i.id && f.action === action));
    setFeedback(next);
    persist(prefs, next);
    if (data?.user)
      try {
        await api("feedback", "POST", { id: i.id, action, active });
      } catch (e) {
        setFeedback(feedback);
        setError((e as Error).message);
      }
    if (action === "hidden")
      notify(
        t(
          "Hidden. You can restore items in Preferences.",
          "已隐藏，可在偏好中恢复。",
        ),
      );
  }
  async function refresh() {
    setRefreshing(true);
    try {
      await api("refresh", "POST", {});
      await load();
      notify(
        t(
          "Sources checked. Cached sources refresh every 15 minutes.",
          "已检查来源，缓存每 15 分钟可刷新。",
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRefreshing(false);
    }
  }
  async function copy(s: string) {
    try {
      await navigator.clipboard.writeText(s);
      notify(t("Copied to clipboard", "已复制"));
    } catch {
      notify(t("Please select and copy the text.", "请手动选择并复制文本。"));
    }
  }
  const ranked = useMemo(
    () =>
      rank(
        data?.items || [],
        prefs,
        new Set(
          feedback.filter((f) => f.action === "hidden").map((f) => f.item_id),
        ),
      ),
    [data, prefs, feedback],
  );
  const brief = selectBrief(ranked, prefs.limit),
    events = ranked
      .filter((i) => i.kind === "event")
      .sort((a, b) => (a.start_at || "").localeCompare(b.start_at || ""));
  const saved = useMemo(
    () =>
      [
        ...new Map(
          [...(data?.saved || []), ...(data?.items || [])].map((i) => [
            i.id,
            i,
          ]),
        ).values(),
      ].filter((i) =>
        feedback.some((f) => f.item_id === i.id && f.action === "saved"),
      ),
    [data, feedback],
  );
  const listing = (
    tab === "saved"
      ? saved
      : tab === "events"
        ? events
        : archive
          ? archive.items
          : filter === "all"
            ? brief
            : ranked
  ).filter(
    (i: Item) =>
      (filter === "all" ||
        (filter === "posts"
          ? i.kind === "post"
          : filter === "events"
            ? i.kind === "event"
            : i.kind === "article")) &&
      (!query ||
        `${i.title} ${i.summary} ${i.author}`
          .toLowerCase()
          .includes(query.toLowerCase())),
  );
  const fmt = (
    s: string,
    opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" },
  ) => {
    try {
      return new Intl.DateTimeFormat(zh ? "zh-CN" : "en-US", {
        ...opts,
        timeZone: prefs.timezone,
      }).format(new Date(s));
    } catch {
      return s;
    }
  };
  const dateText = fmt(new Date().toISOString(), {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const is = (i: Item, a: string) =>
    feedback.some((f) => f.item_id === i.id && f.action === a);
  const sourceName = (i: Item) =>
    data?.sources.find((s) => s.id === i.source_id)?.name ||
    (i.source_id.startsWith("agent:") ? i.source_id.slice(6) : i.author);
  const reason = (i: Item) => {
    const r = i.reasons?.[0];
    if (r?.startsWith("topic:"))
      return (
        t("Matches your interest in ", "与你的兴趣相关：") +
        (zh ? ZH[r.slice(6)] : r.slice(6))
      );
    if (r?.startsWith("keyword:"))
      return t("Matches keyword: ", "匹配关键词：") + r.slice(8);
    if (r === "soon")
      return t("Coming up in the next three days", "将在三天内举行");
    if (r === "personal")
      return t("From your connected agent", "来自你连接的智能体");
    return t("From a source you follow", "来自你关注的来源");
  };
  const nav = [
    { id: "today", label: t("Today", "今日简报"), icon: Sunrise },
    { id: "events", label: t("Upcoming", "即将举行"), icon: CalendarDays },
    { id: "saved", label: t("Saved", "收藏"), icon: Bookmark },
    { id: "history", label: t("Past briefs", "简报历史"), icon: History },
  ] as const;
  const nav2 = [
    { id: "sources", label: t("Sources", "信息来源"), icon: Radio },
    { id: "connections", label: t("Connections", "连接"), icon: Cable },
    {
      id: "settings",
      label: t("Preferences", "偏好"),
      icon: SlidersHorizontal,
    },
  ] as const;
  const signIn = (
    <a
      className="button primary"
      href="/signin-with-chatgpt?return_to=/"
      target="_top"
    >
      {t("Sign in with ChatGPT", "使用 ChatGPT 登录")}
    </a>
  );
  const dotPrompt = `Every morning at ${prefs.time} (${prefs.timezone}), use the Daybreak plugin: refresh_daybreak_sources, then get_daybreak_brief. Summarize my most relevant X posts and AI startup events with original links and explain relevance. Report disconnected or stale sources. Respond in ${zh ? "Chinese" : "English"}.`;
  const heading = (
    eyebrow: string,
    title: string,
    subtitle: string,
    refreshButton = false,
  ) => (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {refreshButton && (
        <button
          className="button refresh"
          disabled={refreshing}
          onClick={refresh}
        >
          <RefreshCw size={15} className={refreshing ? "spin" : ""} />
          {refreshing
            ? t("Checking sources", "正在检查")
            : t("Refresh", "刷新")}
        </button>
      )}
    </div>
  );
  const empty = (title: string, subtitle: string) => (
    <div className="empty">
      <BookOpen size={30} />
      <h3>{title}</h3>
      <p>{subtitle}</p>
      <button
        className="button"
        onClick={() => navigate(filter === "posts" ? "connections" : "sources")}
      >
        {filter === "posts"
          ? t("Connect an agent", "连接智能体")
          : t("Choose sources", "选择来源")}
      </button>
    </div>
  );
  const topicPicker = (
    <div className="topic-picker">
      {TOPICS.map((topic) => (
        <button
          className={prefs.topics.includes(topic) ? "chosen" : ""}
          key={topic}
          onClick={() =>
            savePrefs(
              {
                ...prefs,
                topics: prefs.topics.includes(topic)
                  ? prefs.topics.filter((x) => x !== topic)
                  : [...prefs.topics, topic],
              },
              true,
            )
          }
        >
          {prefs.topics.includes(topic) ? (
            <Check size={16} />
          ) : (
            <Plus size={16} />
          )}{" "}
          {zh ? ZH[topic] : topic}
        </button>
      ))}
    </div>
  );
  const card = (i: Item) => (
    <article key={i.id} className={"story " + (is(i, "read") ? "read" : "")}>
      <div className="story-top">
        <span className={"source-mark " + i.kind}>
          {i.kind === "event" ? (
            <CalendarDays size={14} />
          ) : i.kind === "post" ? (
            <span>𝕏</span>
          ) : (
            <Rss size={13} />
          )}
        </span>
        <span>{sourceName(i)}</span>
        <span className="mid-dot">·</span>
        <time>{fmt(i.start_at || i.published_at)}</time>
        {i.owner !== "public" && (
          <span className="private-label">{t("Private", "私有")}</span>
        )}
        <div className="story-actions">
          <button
            className={is(i, "saved") ? "icon-button selected" : "icon-button"}
            aria-label={t(
              is(i, "saved") ? "Unsave" : "Save",
              is(i, "saved") ? "取消收藏" : "收藏",
            )}
            onClick={() => act(i, "saved")}
          >
            <Bookmark
              size={17}
              fill={is(i, "saved") ? "currentColor" : "none"}
            />
          </button>
          <button
            className="icon-button"
            aria-label={t("Hide item", "隐藏")}
            onClick={() => act(i, "hidden")}
          >
            <EyeOff size={16} />
          </button>
        </div>
      </div>
      <button className="story-title" onClick={() => setDetail(i)}>
        {i.title}
      </button>
      {i.kind === "event" && (
        <div className="event-facts">
          <span>
            <Clock size={14} />
            {fmt(i.start_at!, {
              weekday: "short",
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}
          </span>
          {i.location && (
            <span>
              <MapPin size={14} />
              {i.location}
            </span>
          )}
        </div>
      )}
      <p className="story-summary">
        {i.summary ||
          t(
            "Open the source for the complete story.",
            "打开原文查看完整内容。",
          )}
      </p>
      <div className="story-bottom">
        <span className="reason">
          <span className="reason-line" />
          {reason(i)}
        </span>
        <button
          className={"read-button " + (is(i, "read") ? "is-read" : "")}
          onClick={() => act(i, "read")}
        >
          <Check size={14} />
          {is(i, "read") ? t("Read", "已读") : t("Mark read", "标为已读")}
        </button>
      </div>
    </article>
  );
  return (
    <div className="app-shell">
      <aside className={"sidebar " + (menu ? "mobile-open" : "")}>
        <button className="brand" onClick={() => navigate("today")}>
          <span className="brand-icon">
            <Sunrise size={25} strokeWidth={1.6} />
          </span>
          daybreak<span className="brand-period">.</span>
        </button>
        <p className="brand-caption">
          {t("A little less noise.", "少一点喧嚣。")}
        </p>
        <nav aria-label="Main navigation">
          {nav.map((n) => (
            <button
              key={n.id}
              onClick={() => navigate(n.id)}
              className={"nav-item " + (tab === n.id ? "active" : "")}
            >
              <n.icon size={18} />
              {n.label}
              {n.id === "saved" && saved.length > 0 && (
                <span className="nav-count">{saved.length}</span>
              )}
            </button>
          ))}
          <div className="nav-label">{t("YOUR WORKSPACE", "你的工作台")}</div>
          {nav2.map((n) => (
            <button
              key={n.id}
              onClick={() => navigate(n.id)}
              className={"nav-item " + (tab === n.id ? "active" : "")}
            >
              <n.icon size={18} />
              {n.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-note">
          <Sunrise size={25} />
          <p>
            {t("Good information.", "有价值的信息。")}
            <br />
            {t("Then, back to your day.", "然后，回归生活。")}
          </p>
          <button onClick={() => setModal("help")}>
            {t("How Daybreak works", "了解 Daybreak")}
            <ChevronRight size={14} />
          </button>
        </div>
        <div className="sidebar-bottom">
          <button
            className="language"
            onClick={() =>
              savePrefs({ ...prefs, language: zh ? "en" : "zh" }, true)
            }
          >
            <Globe size={16} />
            {zh ? "English" : "中文"}
          </button>
          <a
            href="https://github.com/Jameslovecs/daybreak"
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub"
          >
            <Code2 size={17} />
          </a>
          <button className="text-button" onClick={() => setModal("privacy")}>
            {t("Privacy", "隐私")}
          </button>
        </div>
      </aside>
      {menu && (
        <button
          className="mobile-scrim"
          onClick={() => setMenu(false)}
          aria-label="Close navigation"
        />
      )}
      <div className="main-shell" inert={menu || undefined}>
        <header className="topbar">
          <button
            className="icon-button mobile-toggle"
            aria-label="Open navigation"
            onClick={() => setMenu(!menu)}
          >
            <Menu size={21} />
          </button>
          <span className="breadcrumb">
            {t("Your workspace", "你的工作台")}
            <ChevronRight size={13} />
            <strong>
              {[...nav, ...nav2].find((n) => n.id === tab)?.label}
            </strong>
          </span>
          <div className="topbar-actions">
            <span className="free-label">
              {t("Free & open source", "免费 · 开源")}
            </span>
            {data?.user ? (
              <a
                className="account"
                title={data.user.email}
                href="/signout-with-chatgpt?return_to=/"
                target="_top"
              >
                <span>{data.user.email?.[0]?.toUpperCase() || "D"}</span>
                <LogOut size={15} />
              </a>
            ) : (
              <a
                className="sign-in"
                href="/signin-with-chatgpt?return_to=/"
                target="_top"
              >
                {t("Sign in", "登录")}
              </a>
            )}
          </div>
        </header>
        <main>
          {error && (
            <div className="error-banner" role="alert">
              <AlertCircle size={18} />
              <span>{error}</span>
              <button
                className="icon-button"
                onClick={() => setError("")}
                aria-label="Dismiss error"
              >
                <X size={16} />
              </button>
            </div>
          )}
          {loading ? (
            <div className="loading-state">
              <Sunrise className="pulse" size={42} />
              <h1>{t("Finding the signal.", "正在整理值得关注的信息。")}</h1>
              <p>
                {t(
                  "Gathering your sources for a quieter morning.",
                  "汇集信息，开启安静的早晨。",
                )}
              </p>
            </div>
          ) : (
            <>
              {(tab === "today" || tab === "events" || tab === "saved") && (
                <>
                  {heading(
                    dateText,
                    tab === "today"
                      ? archive
                        ? archive.day
                        : t("A fresh perspective.", "新一天，新视角。")
                      : tab === "events"
                        ? t("Good reasons to get out.", "值得出门的理由。")
                        : t("Worth coming back to.", "值得再次阅读。"),
                    tab === "today"
                      ? t(
                          "The things that matter. A few minutes, then on with your day.",
                          "只看值得关注的内容，花几分钟，然后开始你的一天。",
                        )
                      : tab === "events"
                        ? t(
                            "Conversations, people, and places worth making time for.",
                            "值得留出时间的交流、人物与场合。",
                          )
                        : t(
                            "A small collection of things you want to keep.",
                            "把值得留下的内容收在这里。",
                          ),
                    true,
                  )}
                  {!data?.user && (
                    <div className="guest-banner">
                      <div>
                        <Sunrise size={20} />
                        <p>
                          <strong>
                            {t("Make this your morning.", "让它成为你的晨报。")}
                          </strong>
                          <span>
                            {t(
                              "Try live sources. Sign in to connect agents and sync across devices.",
                              "立即浏览真实来源，登录后连接智能体并跨设备同步。",
                            )}
                          </span>
                        </p>
                      </div>
                      <button
                        className="button subtle"
                        onClick={() => setModal("onboard")}
                      >
                        {t("Make it yours", "设置偏好")}
                        <Plus size={15} />
                      </button>
                    </div>
                  )}
                  {data?.sources.some(
                    (s) =>
                      prefs.sources.includes(s.id) &&
                      (s.error ||
                        !s.success_at ||
                        Date.now() - Date.parse(s.success_at) > 24 * 3600000),
                  ) && (
                    <div className="source-notice">
                      <AlertCircle size={15} />
                      <span>
                        {t(
                          "Some sources need attention. Your last successful results are kept.",
                          "部分来源需要检查，已保留上次成功结果。",
                        )}
                      </span>
                      <button onClick={() => navigate("sources")}>
                        {t("Check status", "查看状态")}
                      </button>
                    </div>
                  )}
                  <div className="reading-layout">
                    <section className="reading-column">
                      <div className="section-toolbar">
                        <div className="filter-tabs">
                          {tab === "today" ? (
                            [
                              ["all", t("Your brief", "你的简报")],
                              ["articles", t("Reading", "阅读")],
                              ["posts", t("From X & agents", "X 与智能体")],
                              ["events", t("Events", "活动")],
                            ].map(([id, label]) => (
                              <button
                                className={filter === id ? "active" : ""}
                                key={id}
                                onClick={() => setFilter(id)}
                              >
                                {label}
                              </button>
                            ))
                          ) : (
                            <span className="section-caption">
                              {tab === "saved"
                                ? `${saved.length} ${t("saved items", "条收藏")}`
                                : `${events.length} ${t("upcoming events", "场活动")}`}
                            </span>
                          )}
                        </div>
                        <Search size={17} />
                      </div>
                      <label className="search-field">
                        <Search size={16} />
                        <input
                          aria-label="Search brief"
                          placeholder={t(
                            "Find something in your brief…",
                            "搜索简报内容…",
                          )}
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                        />
                        {query && (
                          <button
                            className="icon-button"
                            onClick={() => setQuery("")}
                            aria-label="Clear search"
                          >
                            <X size={14} />
                          </button>
                        )}
                      </label>
                      {listing.length
                        ? listing.map(card)
                        : empty(
                            tab === "saved"
                              ? t("Keep the good ones.", "把好内容留下来。")
                              : filter === "posts"
                                ? t(
                                    "Your agents haven’t checked in yet.",
                                    "智能体还没有投递信息。",
                                  )
                                : t("A quiet moment.", "暂时没有匹配内容。"),
                            tab === "saved"
                              ? t(
                                  "Bookmark a story or event to save it here.",
                                  "点击文章或活动的收藏按钮。",
                                )
                              : filter === "posts"
                                ? t(
                                    "Connect the companion or import Grok findings in Connections.",
                                    "在连接中设置浏览器伴侣，或导入 Grok 结果。",
                                  )
                                : t(
                                    "Try another search, adjust your interests, or check source status.",
                                    "试试其他搜索词，调整兴趣或检查来源状态。",
                                  ),
                          )}
                      {!!listing.length && (
                        <div className="end-note">
                          <Sunrise size={23} />
                          <p>
                            {t(
                              "You’re caught up. Go make something.",
                              "看完了。去创造点什么吧。",
                            )}
                          </p>
                        </div>
                      )}
                    </section>
                    <aside className="brief-aside">
                      <div className="brief-note">
                        <div className="note-kicker">
                          <Sunrise size={17} />
                          {t("THE MORNING EDIT", "晨间精选")}
                        </div>
                        <h2>
                          {t("Less scrolling.", "少刷一会儿。")}
                          <br />
                          {t("More living.", "多生活一点。")}
                        </h2>
                        <p>
                          {t(
                            "A considered selection from the sources you choose, shaped by what matters to you.",
                            "从你选择的来源中精选，围绕你真正关心的事情。",
                          )}
                        </p>
                        <div className="brief-metrics">
                          <div>
                            <strong>{brief.length}</strong>
                            <span>{t("in your brief", "条简报")}</span>
                          </div>
                          <div>
                            <strong>
                              {Math.max(
                                1,
                                Math.ceil(
                                  brief.reduce(
                                    (a, i) => a + i.summary.split(" ").length,
                                    0,
                                  ) / 220,
                                ),
                              )}{" "}
                              <small>min</small>
                            </strong>
                            <span>{t("to catch up", "阅读时间")}</span>
                          </div>
                        </div>
                      </div>
                      <div className="aside-section">
                        <h3>
                          {t("On your radar", "你的关注方向")}
                          <button
                            className="icon-button"
                            onClick={() => navigate("settings")}
                            aria-label="Edit interests"
                          >
                            <SlidersHorizontal size={15} />
                          </button>
                        </h3>
                        <div className="topic-list">
                          {prefs.topics.map((topic) => (
                            <span key={topic}>{zh ? ZH[topic] : topic}</span>
                          ))}
                        </div>
                        <p className="muted small">
                          {t(
                            "Source excerpts, sorted by your interests.",
                            "来源摘录，按你的兴趣排序。",
                          )}
                        </p>
                      </div>
                      <div className="aside-section">
                        <h3>
                          {t("Coming up", "即将举行")}
                          <CalendarDays size={16} />
                        </h3>
                        {events.slice(0, 3).map((e) => (
                          <button
                            key={e.id}
                            className="mini-event"
                            onClick={() => setDetail(e)}
                          >
                            <div className="date-tile">
                              <span>
                                {fmt(e.start_at!, { month: "short" })}
                              </span>
                              <strong>
                                {fmt(e.start_at!, { day: "numeric" })}
                              </strong>
                            </div>
                            <div>
                              <strong>{e.title}</strong>
                              <span>
                                {e.location ||
                                  t("See event page", "查看活动页")}
                              </span>
                            </div>
                          </button>
                        ))}
                        {!events.length && (
                          <p className="muted small">
                            {t(
                              "Choose a Luma calendar in Sources to find events.",
                              "在来源中选择 Luma 日历以发现活动。",
                            )}
                          </p>
                        )}
                        <button
                          className="inline-link"
                          onClick={() => navigate("events")}
                        >
                          {t("Browse events", "浏览活动")}
                          <ChevronRight size={14} />
                        </button>
                      </div>
                      <div className="aside-section export-actions">
                        <button
                          onClick={() =>
                            download(
                              "daybreak-brief.md",
                              markdown(
                                archive?.items || brief,
                                archive?.day || dateText,
                              ),
                              "text/markdown",
                            )
                          }
                        >
                          <Download size={16} />
                          {t("Download brief", "下载简报")}
                        </button>
                        <button
                          onClick={() =>
                            copy(
                              markdown(
                                archive?.items || brief,
                                archive?.day || dateText,
                              ),
                            )
                          }
                        >
                          <Copy size={16} />
                          {t("Copy for your agent", "复制给智能体")}
                        </button>
                        {data?.user && (
                          <button
                            onClick={async () => {
                              try {
                                await api("history", "POST", {});
                                notify(
                                  t(
                                    "Edition saved to Past briefs.",
                                    "已存入简报历史。",
                                  ),
                                );
                              } catch (e) {
                                setError((e as Error).message);
                              }
                            }}
                          >
                            <History size={16} />
                            {t("Keep today’s edition", "保存今日版本")}
                          </button>
                        )}
                      </div>
                    </aside>
                  </div>
                </>
              )}
              {tab === "sources" && (
                <>
                  {heading(
                    t("THE INPUTS MAKE THE DIFFERENCE", "好来源，才有好信息"),
                    t("Choose what comes in.", "选择你想看的信息。"),
                    t(
                      "Real feeds and public calendars. Follow a few good sources, leave the rest.",
                      "真实订阅源与公开日历。精选好来源，略过其余。",
                    ),
                    true,
                  )}
                  <div className="info-strip">
                    <ShieldCheck size={18} />
                    <span>
                      {t(
                        "Public feeds work without an account. Your private X feed uses the browser companion.",
                        "公开来源无需登录，私人 X 信息流使用浏览器伴侣。",
                      )}
                    </span>
                    <button onClick={() => navigate("connections")}>
                      {t("Set up connections", "设置连接")}
                      <ChevronRight size={14} />
                    </button>
                  </div>
                  <div className="source-grid">
                    {data?.sources.map((s) => (
                      <div className="source-card" key={s.id}>
                        <div className="source-card-top">
                          <div
                            className={
                              "source-logo " + (s.type === "luma" ? "luma" : "")
                            }
                          >
                            {s.type === "luma" ? (
                              <CalendarDays size={24} />
                            ) : s.id === "hn" ? (
                              <span>Y</span>
                            ) : (
                              <span>Hf</span>
                            )}
                          </div>
                          <label className="switch">
                            <input
                              type="checkbox"
                              aria-label={`Follow ${s.name}`}
                              checked={prefs.sources.includes(s.id)}
                              onChange={(e) =>
                                savePrefs(
                                  {
                                    ...prefs,
                                    sources: e.target.checked
                                      ? [...prefs.sources, s.id]
                                      : prefs.sources.filter(
                                          (id) => id !== s.id,
                                        ),
                                  },
                                  true,
                                )
                              }
                            />
                            <span />
                          </label>
                        </div>
                        <h3>{s.name}</h3>
                        <p>{s.description}</p>
                        <div
                          className={
                            "source-status " + (s.error ? "failed" : "")
                          }
                        >
                          {s.error ? (
                            <>
                              <AlertCircle size={14} />
                              {t("Needs attention", "需要检查")}
                            </>
                          ) : s.success_at ? (
                            <>
                              <Check size={14} />
                              {s.count} {t("items · checked", "条 · 已检查")}{" "}
                              {fmt(s.success_at, {
                                hour: "numeric",
                                minute: "2-digit",
                              })}
                            </>
                          ) : (
                            t("Not checked yet", "尚未检查")
                          )}
                        </div>
                        {s.error && (
                          <p className="source-error">
                            {s.error}
                            {s.success_at &&
                              ` ${t("Last success:", "上次成功：")} ${fmt(s.success_at)}`}
                          </p>
                        )}
                        <a href={s.url} target="_blank" rel="noreferrer">
                          {t("Visit source", "查看来源")}
                          <ExternalLink size={13} />
                        </a>
                      </div>
                    ))}
                  </div>
                  <div className="callout horizontal">
                    <div>
                      <h3>
                        {t(
                          "Have another source in mind?",
                          "还有其他想关注的来源？",
                        )}
                      </h3>
                      <p>
                        {t(
                          "Any agent can send sourced findings. The companion also supports a Luma calendar you choose.",
                          "任何智能体均可投递带来源的信息，伴侣也支持指定 Luma 日历。",
                        )}
                      </p>
                    </div>
                    <button
                      className="button"
                      onClick={() => navigate("connections")}
                    >
                      <Plus size={16} />
                      {t("Connect a source", "连接来源")}
                    </button>
                  </div>
                </>
              )}
              {tab === "connections" && (
                <>
                  {heading(
                    t("EVERYTHING, IN ONE PLACE", "把信息汇集到一起"),
                    t(
                      "A meeting place for your agents.",
                      "让你的智能体在这里汇合。",
                    ),
                    t(
                      "Bring in X and Grok. Let Dot pick up your morning briefing.",
                      "接入 X 和 Grok，再让 Dot 读取晨报。",
                    ),
                  )}
                  {!data?.user && (
                    <div className="sign-in-panel">
                      <KeyRound size={24} />
                      <div>
                        <h3>
                          {t(
                            "A private home for your connections.",
                            "为你的连接提供私人空间。",
                          )}
                        </h3>
                        <p>
                          {t(
                            "Sign in to create keys and keep imported information private.",
                            "登录以创建密钥，并保护导入信息。",
                          )}
                        </p>
                      </div>
                      {signIn}
                    </div>
                  )}
                  <div className="integration-list">
                    <section className="integration-card">
                      <div className="integration-header">
                        <div className="integration-logo x-logo">𝕏</div>
                        <div>
                          <h2>
                            {t(
                              "Your X, without the scroll.",
                              "不用刷屏，也能关注 X。",
                            )}
                          </h2>
                          <p>
                            {t("Read-only browser companion", "只读浏览器伴侣")}
                          </p>
                        </div>
                        <span className="tag">
                          {t("Free · local browser", "免费 · 本地浏览器")}
                        </span>
                      </div>
                      <p>
                        {t(
                          "Sync posts from your signed-in Following feed. Cookies and passwords stay in Chrome. Only the read content is sent to your private inbox.",
                          "从已登录的 Following 流同步帖子。Cookies 和密码留在 Chrome，仅同步读取的内容。",
                        )}
                      </p>
                      <ol className="steps">
                        <li>
                          {t(
                            "Download and unzip. Open chrome://extensions, enable Developer mode, and choose Load unpacked.",
                            "下载并解压，打开 chrome://extensions，开启开发者模式，选择加载已解压扩展。",
                          )}
                        </li>
                        <li>
                          {t(
                            "Create an ingest key below. Paste it and this site’s URL into the companion.",
                            "在下方创建投递密钥，将密钥与本站网址粘贴到伴侣设置。",
                          )}
                        </li>
                        <li>
                          {t(
                            "Sign in to X in Chrome. Run Sync now, or enable the daily local schedule. Chrome must be running; login challenges need your attention.",
                            "在 Chrome 登录 X，立即同步或开启每日计划。Chrome 必须运行，登录验证需要你处理。",
                          )}
                        </li>
                      </ol>
                      <div className="button-row">
                        <a
                          className="button primary"
                          href="/daybreak-companion.zip"
                          download
                        >
                          <Download size={16} />
                          {t("Download companion", "下载伴侣")}
                        </a>
                        <button
                          className="button"
                          onClick={() => copy(location.origin)}
                        >
                          <Copy size={15} />
                          {t("Copy site URL", "复制本站网址")}
                        </button>
                      </div>
                      <p className="small muted">
                        {t(
                          "Also supports a Luma calendar URL. Browser-assisted access, not an official X or Luma OAuth connection.",
                          "也支持 Luma 日历网址。这是浏览器辅助接入，并非 X 或 Luma 官方 OAuth 连接。",
                        )}
                      </p>
                    </section>
                    <section className="integration-card">
                      <div className="integration-header">
                        <div className="integration-logo">
                          <Cable size={27} />
                        </div>
                        <div>
                          <h2>
                            {t(
                              "Grok, or any other agent.",
                              "Grok，或其他智能体。",
                            )}
                          </h2>
                          <p>
                            {t(
                              "A shared format. Your private inbox.",
                              "统一格式，私人收件箱。",
                            )}
                          </p>
                        </div>
                        <span className="tag">API + JSON</span>
                      </div>
                      <p>
                        {t(
                          "Your agent can POST findings to Daybreak. Grok chat does not automatically send webhooks: use an API-capable workflow or import its JSON result. Daybreak calls no paid models.",
                          "智能体可通过 POST 投递信息。Grok 聊天不会自动发送 webhook，请使用 API 工作流或导入 JSON。Daybreak 不调用付费模型。",
                        )}
                      </p>
                      <div className="endpoint">
                        <code>POST /api/ingest</code>
                        <span>Bearer · ingest key</span>
                      </div>
                      <div className="button-row">
                        <button
                          className="button"
                          disabled={!data?.user}
                          onClick={() => {
                            setModal("import");
                            setError("");
                          }}
                        >
                          <Plus size={15} />
                          {t("Import findings", "导入结果")}
                        </button>
                        <a
                          className="button"
                          href="https://github.com/Jameslovecs/daybreak/blob/main/docs/INTEGRATIONS.md"
                          target="_blank"
                          rel="noreferrer"
                        >
                          <FileText size={15} />
                          {t("Integration guide", "接入指南")}
                        </a>
                        <button
                          className="text-button"
                          onClick={() =>
                            copy(
                              'Return JSON with "agent": "Grok" and "items": an array. Each item: title, url (original HTTPS source), summary, kind (post/article/event), author, published_at (ISO 8601). Events need start_at, end_at, location. Include verified findings relevant to ' +
                                prefs.topics.join(", ") +
                                ". Do not invent sources or dates. No markdown fences.",
                            )
                          }
                        >
                          <Copy size={14} />
                          {t("Copy Grok prompt", "复制 Grok 提示词")}
                        </button>
                      </div>
                    </section>
                    <section className="integration-card">
                      <div className="integration-header">
                        <div className="integration-logo dot-logo">
                          <span />
                        </div>
                        <div>
                          <h2>
                            {t(
                              "Meet your morning with Dot.",
                              "通过 Dot 开启早晨。",
                            )}
                          </h2>
                          <p>
                            {t(
                              "Agent-readable briefing · MCP",
                              "智能体可读简报 · MCP",
                            )}
                          </p>
                        </div>
                        <span className="tag">
                          {t("Requires connection", "需要连接")}
                        </span>
                      </div>
                      <p>
                        {t(
                          "Connect the Daybreak Site plugin in ChatGPT, then ask Dot to read your brief every morning. The instructions below do not create a schedule automatically.",
                          "在 ChatGPT 连接 Daybreak 网站插件，再让 Dot 每天读取。以下指令不会自动创建计划。",
                        )}
                      </p>
                      <div className="quote-prompt">{dotPrompt}</div>
                      <div className="button-row">
                        <button
                          className="button primary"
                          onClick={() => copy(dotPrompt)}
                        >
                          <Copy size={15} />
                          {t("Copy instructions for Dot", "复制给 Dot 的指令")}
                        </button>
                        <a
                          className="button"
                          href="https://chatgpt.com/plugins"
                          target="_blank"
                          rel="noreferrer"
                        >
                          {t("Open ChatGPT plugins", "打开 ChatGPT 插件")}
                          <ExternalLink size={14} />
                        </a>
                      </div>
                      <p className="small muted">
                        {t(
                          "Site owner: Plugins → Personal → Created by you → Daybreak. Other API clients can use a read key with GET /api/brief. Share read keys only with trusted agents; they access your private brief.",
                          "网站所有者：插件 → 个人 → 由你创建 → Daybreak。其他客户端可通过读取密钥访问 GET /api/brief。读取密钥可访问私人简报，仅分享给可信智能体。",
                        )}
                      </p>
                    </section>
                  </div>
                  {data?.user && (
                    <section className="settings-section">
                      <div className="section-title">
                        <h2>{t("Your access keys", "你的访问密钥")}</h2>
                        <ShieldCheck size={18} />
                      </div>
                      <p>
                        {t(
                          "Separate read and ingest permissions. Keys expire in 90 days and can be revoked at any time.",
                          "读取与投递权限分开，90 天后到期，可随时撤销。",
                        )}
                      </p>
                      <div className="token-form">
                        <label>
                          {t("Name", "名称")}
                          <input
                            value={tokenName}
                            maxLength={60}
                            onChange={(e) => setTokenName(e.target.value)}
                          />
                        </label>
                        <label>
                          {t("Permission", "权限")}
                          <select
                            value={scope}
                            onChange={(e) => setScope(e.target.value)}
                          >
                            <option value="ingest">
                              {t("Ingest only", "仅投递")}
                            </option>
                            <option value="read">
                              {t("Read brief", "读取简报")}
                            </option>
                          </select>
                        </label>
                        <button
                          className="button primary"
                          disabled={busy === "token" || !tokenName.trim()}
                          onClick={async () => {
                            setBusy("token");
                            try {
                              const r = await api("tokens", "POST", {
                                name: tokenName,
                                scope,
                              });
                              setSecret(r.token);
                              setTokens((await api("tokens")).tokens);
                            } catch (e) {
                              setError((e as Error).message);
                            } finally {
                              setBusy("");
                            }
                          }}
                        >
                          <KeyRound size={15} />
                          {t("Create key", "创建密钥")}
                        </button>
                      </div>
                      {secret && (
                        <div className="secret-box">
                          <p>
                            {t(
                              "Copy this key now. It will not be shown again.",
                              "请现在复制密钥，之后无法再次查看。",
                            )}
                          </p>
                          <code>{secret}</code>
                          <div className="button-row">
                            <button
                              className="button"
                              onClick={() => copy(secret)}
                            >
                              <Copy size={15} />
                              {t("Copy key", "复制密钥")}
                            </button>
                            <button
                              className="text-button"
                              onClick={() => setSecret("")}
                            >
                              {t("Done", "完成")}
                            </button>
                          </div>
                        </div>
                      )}
                      {tokens.map((token) => (
                        <div className="token-row" key={token.id}>
                          <div>
                            <strong>{token.name}</strong>
                            <span>
                              {token.scope} · {t("Expires", "到期")}{" "}
                              {fmt(token.expires_at)} ·{" "}
                              {token.last_used_at
                                ? t("Last used ", "最近使用 ") +
                                  fmt(token.last_used_at)
                                : t("Not used yet", "尚未使用")}
                            </span>
                          </div>
                          <button
                            className="button danger-text"
                            onClick={async () => {
                              try {
                                await api("tokens/revoke", "POST", {
                                  id: token.id,
                                });
                                setTokens(
                                  tokens.filter((t) => t.id !== token.id),
                                );
                                setSecret("");
                                notify(t("Key revoked.", "密钥已撤销。"));
                              } catch (e) {
                                setError((e as Error).message);
                              }
                            }}
                          >
                            {t("Revoke", "撤销")}
                          </button>
                        </div>
                      ))}
                    </section>
                  )}
                  {!!data?.imports.length && (
                    <section className="settings-section">
                      <h2>{t("Recent deliveries", "最近投递")}</h2>
                      {data.imports.map((i) => (
                        <div className="delivery-row" key={i.id}>
                          <Send size={16} />
                          <strong>{i.agent}</strong>
                          <span>
                            {i.count} {t("findings", "条信息")}
                          </span>
                          <time>
                            {fmt(i.created_at, {
                              month: "short",
                              day: "numeric",
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </time>
                        </div>
                      ))}
                    </section>
                  )}
                </>
              )}
              {tab === "settings" && (
                <>
                  {heading(
                    t("LESS, BUT MORE RELEVANT", "更少，但更相关"),
                    t("Make room for what matters.", "为重要的事情留出空间。"),
                    t(
                      "Your interests shape every edition. Change them whenever you like.",
                      "你的兴趣决定每期简报，随时可以调整。",
                    ),
                  )}
                  <div className="settings-grid">
                    <div>
                      <section className="settings-section">
                        <h2>
                          {t("What are you curious about?", "你关心哪些方向？")}
                        </h2>
                        <p>
                          {t(
                            "Choose a few areas to bring into focus.",
                            "选择几个想持续关注的领域。",
                          )}
                        </p>
                        {topicPicker}
                        <label className="field">
                          {t(
                            "People, companies, or keywords",
                            "人物、公司或关键词",
                          )}
                          <input
                            defaultValue={prefs.keywords}
                            placeholder="Anthropic, YC, agent infrastructure"
                            maxLength={400}
                            onBlur={(e) =>
                              savePrefs(
                                { ...prefs, keywords: e.target.value },
                                true,
                              )
                            }
                          />
                          <small>
                            {t(
                              "Separate with commas. Matching stories get a higher priority.",
                              "用逗号分隔，匹配内容优先展示。",
                            )}
                          </small>
                        </label>
                        <label className="field">
                          {t("Less of this", "减少此类内容")}
                          <input
                            defaultValue={prefs.muted.join(", ")}
                            placeholder="crypto, giveaways"
                            onBlur={(e) =>
                              savePrefs(
                                {
                                  ...prefs,
                                  muted: e.target.value
                                    .split(",")
                                    .map((x) => x.trim())
                                    .filter(Boolean)
                                    .slice(0, 30),
                                },
                                true,
                              )
                            }
                          />
                          <small>
                            {t(
                              "Items containing these words will stay out of your brief.",
                              "包含这些词的内容不会出现在简报中。",
                            )}
                          </small>
                        </label>
                      </section>
                      <section className="settings-section">
                        <h2>{t("Your morning rhythm", "你的晨间节奏")}</h2>
                        <div className="fields-two">
                          <label className="field">
                            {t("Preferred brief time", "期望简报时间")}
                            <input
                              type="time"
                              value={prefs.time}
                              onChange={(e) =>
                                savePrefs(
                                  { ...prefs, time: e.target.value },
                                  true,
                                )
                              }
                            />
                          </label>
                          <label className="field">
                            {t("Timezone", "时区")}
                            <select
                              value={prefs.timezone}
                              onChange={(e) =>
                                savePrefs(
                                  { ...prefs, timezone: e.target.value },
                                  true,
                                )
                              }
                            >
                              {[
                                "America/Los_Angeles",
                                "America/New_York",
                                "Europe/London",
                                "Europe/Paris",
                                "Asia/Shanghai",
                                "Asia/Singapore",
                                "Asia/Tokyo",
                                "Australia/Sydney",
                                "UTC",
                              ].map((z) => (
                                <option key={z}>{z}</option>
                              ))}
                            </select>
                          </label>
                        </div>
                        <p className="small muted">
                          {t(
                            "Used for dates and Dot instructions. Connect Dot and set its schedule for proactive delivery. The companion has its own local schedule.",
                            "用于日期和 Dot 指令。主动推送需要连接 Dot 并设置计划，伴侣另有本地计划。",
                          )}
                        </p>
                        <div className="fields-two">
                          <label className="field">
                            {t("Items per brief", "每期条数")}
                            <select
                              value={prefs.limit}
                              onChange={(e) =>
                                savePrefs(
                                  { ...prefs, limit: Number(e.target.value) },
                                  true,
                                )
                              }
                            >
                              {[3, 5, 8, 12, 20].map((n) => (
                                <option key={n} value={n}>
                                  {n}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="field">
                            {t("Interface language", "界面语言")}
                            <select
                              value={prefs.language}
                              onChange={(e) =>
                                savePrefs(
                                  {
                                    ...prefs,
                                    language: e.target.value as "en" | "zh",
                                  },
                                  true,
                                )
                              }
                            >
                              <option value="en">English</option>
                              <option value="zh">中文</option>
                            </select>
                          </label>
                        </div>
                        <p className="small muted">
                          {t(
                            "Sources stay in their original language. Dot can summarize in your preferred language.",
                            "来源保留原文语言，Dot 可以按偏好语言总结。",
                          )}
                        </p>
                      </section>
                      <section className="settings-section">
                        <h2>
                          {t("Your data belongs to you.", "你的数据，属于你。")}
                        </h2>
                        <p>
                          {data?.user
                            ? t(
                                "Your imports, preferences, and saves are private to your workspace.",
                                "导入内容、偏好与收藏仅属于你的私人工作台。",
                              )
                            : t(
                                "Guest preferences and saves stay in this browser.",
                                "访客的偏好和收藏保存在当前浏览器。",
                              )}
                        </p>
                        <div className="button-row">
                          <button
                            className="button"
                            onClick={async () => {
                              try {
                                download(
                                  "daybreak-data.json",
                                  JSON.stringify(
                                    data?.user
                                      ? await api("export")
                                      : { preferences: prefs, feedback, saved },
                                    null,
                                    2,
                                  ),
                                  "application/json",
                                );
                              } catch (e) {
                                setError((e as Error).message);
                              }
                            }}
                          >
                            <Download size={15} />
                            {t("Export my data", "导出数据")}
                          </button>
                          <button
                            className="button"
                            onClick={async () => {
                              try {
                                if (data?.user)
                                  for (const f of feedback.filter(
                                    (f) => f.action === "hidden",
                                  ))
                                    await api("feedback", "POST", {
                                      id: f.item_id,
                                      action: "hidden",
                                      active: false,
                                    });
                                const next = feedback.filter(
                                  (f) => f.action !== "hidden",
                                );
                                setFeedback(next);
                                persist(prefs, next);
                                notify(
                                  t(
                                    "Hidden items restored.",
                                    "已恢复隐藏内容。",
                                  ),
                                );
                              } catch (e) {
                                setError((e as Error).message);
                              }
                            }}
                          >
                            {t("Restore hidden items", "恢复隐藏内容")}
                          </button>
                        </div>
                        <details className="danger-zone">
                          <summary>
                            {t("Delete workspace data", "删除工作台数据")}
                          </summary>
                          <p>
                            {t(
                              "Deletes your imports, keys, saves, preferences, and brief history. Public sources are unaffected.",
                              "删除导入内容、密钥、收藏、偏好及历史，不影响公开来源。",
                            )}
                          </p>
                          <button
                            className="button danger-text"
                            onClick={async () => {
                              if (
                                !window.confirm(
                                  t(
                                    "Permanently delete all your Daybreak data?",
                                    "永久删除所有 Daybreak 数据？",
                                  ),
                                )
                              )
                                return;
                              try {
                                if (data?.user)
                                  await api("delete-data", "POST", {
                                    confirm: "DELETE",
                                  });
                                localStorage.removeItem(KEY);
                                setPrefs(DEFAULTS);
                                setFeedback([]);
                                await load(true);
                                notify(
                                  t(
                                    "Workspace data deleted.",
                                    "工作台数据已删除。",
                                  ),
                                );
                              } catch (e) {
                                setError((e as Error).message);
                              }
                            }}
                          >
                            <Trash2 size={15} />
                            {t("Delete my data", "删除我的数据")}
                          </button>
                        </details>
                      </section>
                    </div>
                    <aside className="settings-aside">
                      <div className="brief-note">
                        <SlidersHorizontal size={24} />
                        <h2>
                          {t("A brief, not a feed.", "简报，而非信息洪流。")}
                        </h2>
                        <p>
                          {t(
                            "We prioritize your topics and keywords, recent updates, and upcoming events. Different sources get room in each edition.",
                            "优先匹配主题和关键词、最新动态和即将举行的活动，为不同来源保留空间。",
                          )}
                        </p>
                        <p>
                          {t(
                            "No engagement tricks. No infinite scroll. No paid model calls.",
                            "不追逐停留时长，不无限滚动，不调用付费模型。",
                          )}
                        </p>
                      </div>
                    </aside>
                  </div>
                </>
              )}
              {tab === "history" && (
                <>
                  {heading(
                    t("YOUR DAILY EDITIONS", "你的每日版本"),
                    t("A little perspective, kept.", "把每天的视角留下来。"),
                    t(
                      "Briefs saved by you or read by your agent. The latest 30 editions.",
                      "你手动保存或智能体读取的简报，显示最近 30 期。",
                    ),
                  )}
                  {!data?.user ? (
                    <div className="sign-in-panel">
                      <History size={24} />
                      <p>
                        {t(
                          "Sign in to keep editions across devices.",
                          "登录以跨设备保存简报。",
                        )}
                      </p>
                      {signIn}
                    </div>
                  ) : history.length ? (
                    <div className="history-list">
                      {history.map((h) => (
                        <button
                          key={h.day}
                          onClick={() => {
                            setArchive(h);
                            setTab("today");
                          }}
                        >
                          <div className="date-tile">
                            <History size={22} />
                          </div>
                          <div>
                            <h3>{h.day}</h3>
                            <p>
                              {h.items.length} {t("selected items", "条精选")} ·{" "}
                              {fmt(h.created_at, {
                                hour: "numeric",
                                minute: "2-digit",
                              })}
                            </p>
                          </div>
                          <ChevronRight size={20} />
                        </button>
                      ))}
                    </div>
                  ) : (
                    empty(
                      t("Your first edition is waiting.", "等待第一期简报。"),
                      t(
                        "Choose “Keep today’s edition” or ask your agent to read your brief.",
                        "保存今日版本，或让智能体读取简报。",
                      ),
                    )
                  )}
                </>
              )}
            </>
          )}
          <footer>
            <span>daybreak.</span>
            <p>
              {t(
                "Less noise. A little more room to think.",
                "少一点噪音，多一点思考的空间。",
              )}
            </p>
            <button onClick={() => setModal("privacy")}>
              {t("Privacy & sources", "隐私与来源")}
            </button>
          </footer>
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
        </div>
      )}
      {(modal || detail) && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setModal(null);
            setDetail(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
            tabIndex={-1}
            ref={(el) => {
              if (el && !el.contains(document.activeElement)) el.focus();
            }}
            className={"modal " + (detail ? "detail-modal" : "")}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Tab") {
                const all = e.currentTarget.querySelectorAll<HTMLElement>(
                  "a[href],button:not(:disabled),input,textarea,select",
                );
                const first = all[0],
                  last = all[all.length - 1];
                if (
                  e.shiftKey &&
                  (document.activeElement === first ||
                    document.activeElement === e.currentTarget)
                ) {
                  e.preventDefault();
                  last?.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                  e.preventDefault();
                  first?.focus();
                }
              }
            }}
          >
            <button
              className="modal-close icon-button"
              aria-label="Close dialog"
              onClick={() => {
                setModal(null);
                setDetail(null);
              }}
            >
              <X size={20} />
            </button>
            {detail ? (
              <>
                <div className="eyebrow">
                  {sourceName(detail)} · {fmt(detail.published_at)}
                </div>
                <h2 id="modal-title">{detail.title}</h2>
                <p className="detail-reason">{reason(detail)}</p>
                {detail.kind === "event" && (
                  <div className="event-detail">
                    <p>
                      <Clock size={18} />
                      {fmt(detail.start_at!, {
                        weekday: "long",
                        month: "long",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}{" "}
                      ({prefs.timezone})
                    </p>
                    <p>
                      <MapPin size={18} />
                      {detail.location || t("See event page", "查看活动页")}
                    </p>
                  </div>
                )}
                <p className="detail-summary">{detail.summary}</p>
                <div className="provenance">
                  <ShieldCheck size={16} />
                  {detail.owner === "public"
                    ? t(
                        "Source excerpt. Open the original for full context.",
                        "来源摘录，完整内容请查看原文。",
                      )
                    : t(
                        "Submitted by your agent or companion. Verify important details at the source.",
                        "由智能体或伴侣提交，请在来源处核实重要信息。",
                      )}
                </div>
                <div className="button-row">
                  <a
                    className="button primary"
                    href={detail.url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => {
                      if (!is(detail, "read")) act(detail, "read");
                    }}
                  >
                    {detail.kind === "event"
                      ? t("View event & RSVP", "查看活动与报名")
                      : t("Read original", "阅读原文")}
                    <ExternalLink size={15} />
                  </a>
                  <button
                    className="button"
                    onClick={() => act(detail, "saved")}
                  >
                    <Bookmark size={15} />
                    {is(detail, "saved")
                      ? t("Saved", "已收藏")
                      : t("Save", "收藏")}
                  </button>
                  {detail.kind === "event" && (
                    <button
                      className="button"
                      onClick={() =>
                        download(
                          "daybreak-event.ics",
                          calendar([detail]),
                          "text/calendar",
                        )
                      }
                    >
                      <CalendarDays size={15} />
                      {t("Add to calendar", "加入日历")}
                    </button>
                  )}
                </div>
              </>
            ) : modal === "import" ? (
              <>
                <div className="eyebrow">
                  {t("PRIVATE INBOX", "私人收件箱")}
                </div>
                <h2 id="modal-title">
                  {t("Bring your findings along.", "把你的发现带进来。")}
                </h2>
                <p>
                  {t(
                    "Paste JSON from Grok or another agent, with original source URLs. Up to 100 items.",
                    "粘贴 Grok 或其他智能体的 JSON，包含原始链接，最多 100 条。",
                  )}
                </p>
                <textarea
                  className="json-input"
                  aria-label="Findings JSON"
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder={
                    '{\n  "agent": "Grok",\n  "items": [{\n    "title": "Your verified finding",\n    "url": "https://original-source.example/story",\n    "summary": "What matters and why",\n    "kind": "post"\n  }]\n}'
                  }
                />
                {error && (
                  <p className="inline-error" role="alert">
                    {error}
                  </p>
                )}
                <button
                  className="button primary"
                  disabled={!importText.trim() || busy === "import"}
                  onClick={async () => {
                    setBusy("import");
                    try {
                      let value;
                      try {
                        value = JSON.parse(importText);
                      } catch {
                        throw new Error(
                          t("Please paste valid JSON.", "请粘贴有效 JSON。"),
                        );
                      }
                      const r = await api("ingest", "POST", value);
                      await load();
                      setModal(null);
                      setImportText("");
                      notify(
                        `${r.accepted} ${t("findings added.", "条信息已添加。")}`,
                      );
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy("");
                    }
                  }}
                >
                  {busy === "import" ? (
                    <LoaderCircle size={16} className="spin" />
                  ) : (
                    <Plus size={16} />
                  )}{" "}
                  {t("Import into my brief", "导入我的简报")}
                </button>
              </>
            ) : modal === "onboard" ? (
              <>
                <div className="eyebrow">
                  {t("A MINUTE TO MAKE IT YOURS", "一分钟，定制简报")}
                </div>
                <h2 id="modal-title">
                  {t("What’s on your mind?", "你关心什么？")}
                </h2>
                <p>
                  {t(
                    "Choose your interests. We’ll put relevant things first.",
                    "选择兴趣，相关内容将优先展示。",
                  )}
                </p>
                {topicPicker}
                <h3>{t("Where do you gather?", "你在哪里参加活动？")}</h3>
                <div className="city-options">
                  {[
                    ["sf", "San Francisco / Bay Area"],
                    ["nyc", "New York"],
                    ["london", "London"],
                    ["all", t("All cities", "所有城市")],
                  ].map(([id, name]) => (
                    <button
                      key={id}
                      className={prefs.city === id ? "chosen" : ""}
                      onClick={() =>
                        savePrefs(
                          {
                            ...prefs,
                            city: id,
                            sources: [
                              ...prefs.sources.filter(
                                (s) => !s.startsWith("luma-"),
                              ),
                              ...(id === "sf"
                                ? ["luma-sf", "luma-bond"]
                                : id === "all"
                                  ? [
                                      "luma-sf",
                                      "luma-bond",
                                      "luma-nyc",
                                      "luma-london",
                                    ]
                                  : ["luma-" + id]),
                            ],
                          },
                          true,
                        )
                      }
                    >
                      <MapPin size={18} />
                      {name}
                      {prefs.city === id && <Check size={17} />}
                    </button>
                  ))}
                </div>
                <button
                  className="button primary"
                  onClick={() => {
                    setModal(null);
                    notify(t("Your brief is ready.", "你的简报已就绪。"));
                  }}
                >
                  {t("Show my brief", "查看我的简报")}
                </button>
              </>
            ) : modal === "help" ? (
              <>
                <div className="eyebrow">
                  {t("A CALMER WAY TO KEEP UP", "轻松关注重要的事")}
                </div>
                <h2 id="modal-title">
                  {t("Good inputs. A better morning.", "好来源，更好的早晨。")}
                </h2>
                <div className="help-steps">
                  <div>
                    <Radio />
                    <h3>{t("Choose your sources", "选择来源")}</h3>
                    <p>
                      {t(
                        "Start with live public feeds and Luma calendars. Set your interests in Preferences.",
                        "从真实公开来源和 Luma 日历开始，在偏好中设置兴趣。",
                      )}
                    </p>
                  </div>
                  <div>
                    <Cable />
                    <h3>{t("Bring your agents", "连接智能体")}</h3>
                    <p>
                      {t(
                        "Add private X posts using the browser companion. Import Grok findings through JSON or the API.",
                        "使用伴侣同步私人 X 帖子，通过 JSON 或 API 导入 Grok 结果。",
                      )}
                    </p>
                  </div>
                  <div>
                    <Sunrise />
                    <h3>{t("Get your morning back", "把早晨还给自己")}</h3>
                    <p>
                      {t(
                        "Read here or connect Dot through the Daybreak plugin. Save what matters, skip the rest.",
                        "在这里阅读，或通过插件连接 Dot，收藏重要的，略过其余。",
                      )}
                    </p>
                  </div>
                </div>
                <button
                  className="button primary"
                  onClick={() => setModal("onboard")}
                >
                  {t("Personalize my brief", "定制简报")}
                </button>
              </>
            ) : (
              <>
                <div className="eyebrow">
                  {t("BUILT TO BE STRAIGHTFORWARD", "简单，也坦诚")}
                </div>
                <h2 id="modal-title">
                  {t("Your attention. Your data.", "你的注意力，你的数据。")}
                </h2>
                <div className="prose">
                  <h3>{t("What is stored", "存储哪些数据")}</h3>
                  <p>
                    {t(
                      "Guest preferences and saves stay in this browser. Signed-in visitors have a private database workspace. Public source articles are shared. Private imports are never shown to other visitors.",
                      "访客偏好和收藏留在浏览器。登录用户拥有私人数据库空间。公开文章共享，私人导入不会向其他访客展示。",
                    )}
                  </p>
                  <h3>{t("What is connected", "连接方式")}</h3>
                  <p>
                    {t(
                      "ChatGPT handles sign-in. The companion reads authorized X and Luma pages; no passwords or cookies are uploaded. Server API keys are stored as hashes. There are no advertising trackers or paid model calls.",
                      "ChatGPT 处理登录。伴侣读取授权的 X 和 Luma 页面，不上传密码或 cookies。服务器仅保存密钥哈希，没有广告追踪和付费模型调用。",
                    )}
                  </p>
                  <h3>{t("Source transparency", "来源透明")}</h3>
                  <p>
                    {t(
                      "Public RSS and Luma calendars are fetched live and cached with original links. Briefs use source excerpts and relevance scores. Failed sources keep their previous data and display errors. Confirm event details on Luma before attending.",
                      "公开 RSS 和 Luma 日历实时获取并缓存，保留原始链接。简报使用来源摘录与相关性排序，失败时保留旧数据并显示错误。参加活动前请在 Luma 核实。",
                    )}
                  </p>
                  <h3>{t("Control and deletion", "控制与删除")}</h3>
                  <p>
                    {t(
                      "Export or delete data in Preferences. Revoke keys in Connections. Remove the companion to stop its local schedule. Imported data remains until you delete it.",
                      "在偏好中导出或删除数据，在连接中撤销密钥。删除伴侣以停止本地计划，导入内容保留至你删除。",
                    )}
                  </p>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
