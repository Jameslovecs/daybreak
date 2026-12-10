export type Kind = "article" | "event" | "post";
export interface Item {
  id: string;
  owner: string;
  source_id: string;
  kind: Kind;
  title: string;
  url: string;
  summary: string;
  author: string;
  published_at: string;
  fetched_at: string;
  start_at: string | null;
  end_at: string | null;
  location: string;
  image: string;
  extra: string;
  score?: number;
  reasons?: string[];
  topics?: string[];
}
export interface Preferences {
  topics: string[];
  keywords: string;
  city: string;
  language: "en" | "zh";
  timezone: string;
  time: string;
  limit: number;
  sources: string[];
  muted: string[];
}
export interface Source {
  id: string;
  name: string;
  type: "rss" | "luma";
  url: string;
  description: string;
  city?: string;
}
export const TOPICS = [
  "AI agents",
  "Startups",
  "Research",
  "Developer tools",
  "Design",
  "Open source",
] as const;
export const DEFAULTS: Preferences = {
  topics: ["AI agents", "Startups", "Developer tools"],
  keywords: "",
  city: "sf",
  language: "en",
  timezone: "America/Los_Angeles",
  time: "08:00",
  limit: 8,
  sources: ["hn", "huggingface", "luma-sf", "luma-bond"],
  muted: [],
};
export const SOURCES: Source[] = [
  {
    id: "hn",
    name: "Hacker News",
    type: "rss",
    url: "https://hnrss.org/newest?q=AI+OR+LLM+OR+agents&count=50",
    description: "AI discussions, launches, and independent perspectives.",
  },
  {
    id: "huggingface",
    name: "Hugging Face",
    type: "rss",
    url: "https://huggingface.co/blog/feed.xml",
    description:
      "Open models, practical research, and tools from the community.",
  },
  {
    id: "luma-sf",
    name: "Luma · San Francisco",
    type: "luma",
    url: "https://luma.com/sf",
    city: "sf",
    description: "Upcoming gatherings across San Francisco and the Bay Area.",
  },
  {
    id: "luma-bond",
    name: "Bond AI · Bay Area",
    type: "luma",
    url: "https://luma.com/genai-sf",
    city: "sf",
    description: "AI founder meetups, demos, and community events.",
  },
  {
    id: "luma-nyc",
    name: "Luma · New York",
    type: "luma",
    url: "https://luma.com/nyc",
    city: "nyc",
    description: "Upcoming technology and community events in New York.",
  },
  {
    id: "luma-london",
    name: "Luma · London",
    type: "luma",
    url: "https://luma.com/london",
    city: "london",
    description: "Upcoming technology and community events in London.",
  },
];
