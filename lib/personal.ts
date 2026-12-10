import { z } from "zod";
import { plain, safeUrl, topicMatches } from "./engine.ts";

export const eventStatus = z.enum(["confirmed", "pending", "waitlisted", "cancelled", "invited", "unknown"]);
export const historySchema = z.object({
  provider: z.enum(["gmail", "luma"]),
  account_label: z.string().max(80).default(""),
  events: z.array(z.object({
    event_key: z.string().min(1).max(200),
    title: z.string().min(1).max(300),
    url: z.string().max(2000).refine(v => !v || !!safeUrl(v)).default(""),
    status: eventStatus,
    attendance: z.enum(["unknown", "checked_in", "self_reported"]).default("unknown"),
    start_at: z.string().datetime({ offset: true }).nullable().default(null),
    location: z.string().max(200).default(""),
    description: z.string().max(1200).default(""),
    observed_at: z.string().datetime({ offset: true }),
    evidence_url: z.string().max(2000).refine(v => !v || !!safeUrl(v)).default(""),
    evidence_note: z.string().max(500).default(""),
  })).min(1).max(100),
});
export type EventHistory = z.infer<typeof historySchema>["events"][number] & { provider?: string };
export interface LearnedProfile {
  events: number;
  signals: number;
  topics: { name: string; weight: number; examples: string[] }[];
  cities: { name: string; weight: number }[];
  updated_at: string | null;
  explanation: string;
}
export function cityOf(text: string): string | null {
  if (/seattle|bellevue|redmond/i.test(text)) return "seattle";
  if (/san francisco|bay area|palo alto|mountain view|\bsf\b|san jose/i.test(text)) return "sf";
  if (/new york|brooklyn|manhattan|\bnyc\b/i.test(text)) return "nyc";
  if (/london/i.test(text)) return "london";
  return null;
}
export function learnProfile(events: EventHistory[], at = Date.now()): LearnedProfile {
  const topics = new Map<string, { weight: number; examples: string[] }>();
  const cities = new Map<string, number>();
  let signals = 0;
  for (const e of events) {
    // Invitations and cancellation carry no positive preference evidence.
    let weight = ({ confirmed: 3, pending: 2, waitlisted: 1.5, cancelled: 0, invited: 0, unknown: 0 })[e.status];
    if (!weight) continue;
    signals++;
    weight *= Math.max(.2, Math.exp(-Math.max(0, at - Date.parse(e.observed_at)) / (180 * 86400000)));
    const text = `${e.title} ${e.description}`;
    for (const name of topicMatches(text)) {
      const prior = topics.get(name) || { weight: 0, examples: [] };
      prior.weight += weight;
      if (prior.examples.length < 3) prior.examples.push(plain(e.title, 300));
      topics.set(name, prior);
    }
    const city = cityOf(e.location || e.title);
    if (city) cities.set(city, (cities.get(city) || 0) + weight);
  }
  return {
    events: events.length, signals,
    topics: [...topics].map(([name, v]) => ({ name, weight: Math.round(v.weight * 100) / 100, examples: v.examples })).sort((a,b) => b.weight-a.weight),
    cities: [...cities].map(([name, weight]) => ({ name, weight: Math.round(weight * 100) / 100 })).sort((a,b) => b.weight-a.weight),
    updated_at: events.map(e => e.observed_at).sort().at(-1) || null,
    explanation: "Learned from distinct registrations, pending applications, and waitlists. Invitations and cancelled registrations add no preference weight. Registration is not proof of attendance.",
  };
}
export function cleanEvent(e: EventHistory): EventHistory {
  // Keep only page URLs, never email tracking parameters or ticket/join links.
  const clean = (s: string, event = false) => {
    if (!s) return "";
    const u = new URL(s);
    if (event && (!/^(luma\.com|lu\.ma)$/.test(u.hostname) || /^\/(e\/|i\/|join\b|ticket\b|check-in\b|invite\b|unsubscribe\b|email\b|survey-response\b|ios\b|android\b)/.test(u.pathname))) return "";
    if (event) { u.search = ""; u.hash = ""; }
    return u.href;
  };
  return { ...e, observed_at: new Date(e.observed_at).toISOString(), start_at:e.start_at?new Date(e.start_at).toISOString():null, title: plain(e.title,300), location: plain(e.location,200), description: plain(e.description,1200), evidence_note: plain(e.evidence_note,500), url: clean(e.url,true), evidence_url: clean(e.evidence_url) };
}
