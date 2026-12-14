import { readLimitedResponseBytes } from "./http-security.ts";
import { resolveMockTeam } from "./mock-scenarios.ts";

export type MatchNewsTopic = "injury" | "tactics" | "preview";

export type MatchNewsItem = {
  id: string;
  title: string;
  summary: string;
  link: string;
  source: string;
  publishedAt: string;
  topic: MatchNewsTopic;
  topicLabel: string;
  matchedTeams: Array<"team_a" | "team_b">;
};

export type MatchNewsFeedResponse = {
  ok: true;
  teamA: string;
  teamB: string;
  fetchedAt: string;
  sources: string[];
  items: MatchNewsItem[];
};

type RawRssArticle = {
  title: string;
  summary: string;
  link: string;
  source: string;
  publishedAt: string;
  publishedMs: number;
};

const RSS_FEEDS = [
  { id: "BBC Sport", url: "https://feeds.bbci.co.uk/sport/football/rss.xml" },
  { id: "The Guardian", url: "https://www.theguardian.com/football/rss" },
  { id: "ESPN FC", url: "https://www.espn.com/espn/rss/soccer/news" }
] as const;

const CACHE_TTL_MS = 10 * 60_000;
const FETCH_TIMEOUT_MS = 5500;
const MAX_FEED_BYTES = 1024 * 1024;
const MAX_NEWS_AGE_MS = 7 * 24 * 60 * 60_000;

const INJURY_PATTERN = /\b(injur\w*|doubt\w*|ruled out|sidelined|hamstring|knee|ankle|calf|groin|acl|suspend\w*|ban(?:ned)?|red card|fit(?:ness)?|return(?:s|ing)?|line-?up|starting xi|team news|squad|miss(?:es|ing)?|absent|illness)\b/i;
const TACTICS_PATTERN = /\b(manager|head coach|boss|sacked|appointed|tactic\w*|formation|press conference|rotation|rest(?:ed|ing)?|derby|title race|relegation)\b/i;

const globalNews = globalThis as typeof globalThis & {
  __footballRssCache?: { expiresAt: number; fetchedAt: string; sources: string[]; articles: RawRssArticle[] };
  __footballRssInFlight?: Promise<{ fetchedAt: string; sources: string[]; articles: RawRssArticle[] }>;
};

function decodeXmlEntities(text: string) {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, " ")
    .replace(/\s+([.,!?;:])/g, "$1")
    .trim();
}

function extractTag(block: string, tagName: string): string {
  const match = block.match(new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "i"));
  return match ? decodeXmlEntities(match[1]) : "";
}

function safeHttpsLink(raw: string): string {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" ? parsed.toString() : "";
  } catch {
    return "";
  }
}

export function parseRssItems(xmlText: string, source: string): RawRssArticle[] {
  const itemMatches = xmlText.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const articles: RawRssArticle[] = [];

  for (const itemBlock of itemMatches.slice(0, 60)) {
    const title = extractTag(itemBlock, "title");
    const link = safeHttpsLink(extractTag(itemBlock, "link"));
    const description = extractTag(itemBlock, "description");
    const pubDateRaw = extractTag(itemBlock, "pubDate") || extractTag(itemBlock, "dc:date");
    const publishedMs = Date.parse(pubDateRaw);

    if (!title || !link) continue;
    articles.push({
      title: title.slice(0, 180),
      summary: description.slice(0, 240),
      link,
      source,
      publishedAt: Number.isFinite(publishedMs) ? new Date(publishedMs).toISOString() : new Date().toISOString(),
      publishedMs: Number.isFinite(publishedMs) ? publishedMs : Date.now()
    });
  }

  return articles;
}

async function fetchAllFeeds() {
  const cached = globalNews.__footballRssCache;
  if (cached && cached.expiresAt > Date.now()) {
    return { fetchedAt: cached.fetchedAt, sources: cached.sources, articles: cached.articles };
  }
  if (globalNews.__footballRssInFlight) {
    return globalNews.__footballRssInFlight;
  }

  const task = (async () => {
    const settled = await Promise.allSettled(
      RSS_FEEDS.map(async (feed) => {
        const response = await fetch(feed.url, {
          headers: {
            Accept: "application/rss+xml, application/xml, text/xml",
            "User-Agent": "football-prediction-agent/1.0"
          },
          cache: "no-store",
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const bytes = await readLimitedResponseBytes(response, MAX_FEED_BYTES);
        const xml = new TextDecoder().decode(bytes);
        return { source: feed.id, articles: parseRssItems(xml, feed.id) };
      })
    );

    const sources: string[] = [];
    const articles: RawRssArticle[] = [];
    const seenLinks = new Set<string>();

    for (const item of settled) {
      if (item.status !== "fulfilled") continue;
      if (item.value.articles.length > 0) sources.push(item.value.source);
      for (const article of item.value.articles) {
        if (seenLinks.has(article.link)) continue;
        seenLinks.add(article.link);
        articles.push(article);
      }
    }

    const fetchedAt = new Date().toISOString();
    if (articles.length > 0) {
      globalNews.__footballRssCache = {
        expiresAt: Date.now() + CACHE_TTL_MS,
        fetchedAt,
        sources,
        articles
      };
    }
    return { fetchedAt, sources, articles };
  })();

  globalNews.__footballRssInFlight = task;
  try {
    return await task;
  } finally {
    globalNews.__footballRssInFlight = undefined;
  }
}

function teamSearchTerms(name: string): string[] {
  const terms = new Set<string>();
  const add = (candidate: string) => {
    const clean = candidate.trim().toLowerCase();
    if (clean.length >= 3 && !/^(fc|sc|ac|cf|united|city|real|inter|sporting|athletic)$/.test(clean)) {
      terms.add(clean);
    }
  };

  add(name);
  const stripped = name.replace(/\b(FC|AFC|CF|SC|AC|BC|SSC|SV|VfL|VfB|RB|TSG|OGC)\b/gi, "").trim();
  add(stripped);

  const profile = resolveMockTeam(name);
  if (profile) {
    add(profile.canonicalName);
    for (const alias of profile.aliases) {
      if (/^[a-z0-9 .'-]+$/i.test(alias)) add(alias);
    }
  }

  return [...terms];
}

function matchesAnyTerm(haystackLower: string, terms: string[]) {
  for (const term of terms) {
    if (term.length <= 4) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\b`, "i").test(haystackLower)) return true;
    } else if (haystackLower.includes(term)) {
      return true;
    }
  }
  return false;
}

function classifyTopic(text: string): { topic: MatchNewsTopic; label: string; priority: number } {
  if (INJURY_PATTERN.test(text)) {
    return { topic: "injury", label: "伤停/阵容", priority: 3 };
  }
  if (TACTICS_PATTERN.test(text)) {
    return { topic: "tactics", label: "主帅/战术", priority: 2 };
  }
  return { topic: "preview", label: "赛前动态", priority: 1 };
}

export async function getPreMatchNews(teamA: string, teamB: string): Promise<MatchNewsFeedResponse> {
  const { fetchedAt, sources, articles } = await fetchAllFeeds();
  const termsA = teamSearchTerms(teamA);
  const termsB = teamSearchTerms(teamB);
  const now = Date.now();

  const ranked: Array<{ item: MatchNewsItem; score: number }> = [];

  for (let i = 0; i < articles.length; i += 1) {
    const article = articles[i];
    if (now - article.publishedMs > MAX_NEWS_AGE_MS) continue;
    const haystack = `${article.title} ${article.summary}`.toLowerCase();
    const hitA = matchesAnyTerm(haystack, termsA);
    const hitB = matchesAnyTerm(haystack, termsB);
    if (!hitA && !hitB) continue;

    const matchedTeams: Array<"team_a" | "team_b"> = [];
    if (hitA) matchedTeams.push("team_a");
    if (hitB) matchedTeams.push("team_b");

    const { topic, label, priority } = classifyTopic(`${article.title} ${article.summary}`);
    const ageHours = Math.max(1, (now - article.publishedMs) / 3_600_000);
    const score = priority * 100 + (matchedTeams.length === 2 ? 60 : 0) - Math.min(80, ageHours * 0.6);

    ranked.push({
      score,
      item: {
        id: `rss-${i}-${article.publishedMs}`,
        title: article.title,
        summary: article.summary,
        link: article.link,
        source: article.source,
        publishedAt: article.publishedAt,
        topic,
        topicLabel: label,
        matchedTeams
      }
    });
  }

  const items = ranked
    .sort((left, right) => right.score - left.score)
    .slice(0, 8)
    .map((entry) => entry.item);

  return {
    ok: true,
    teamA,
    teamB,
    fetchedAt,
    sources,
    items
  };
}
