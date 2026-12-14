import { readLimitedResponseBytes } from "../http-security.ts";
import type { ScheduledFixture } from "../fixture-types";
import type { HistoricalMatchRecord } from "../dixon-coles-mle.ts";

type JsonObject = Record<string, unknown>;

type EspnLeagueSpec = {
  slug: string;
  competition: string;
  country: string;
  ukCode?: "E0" | "SP1" | "I1" | "D1" | "F1" | "P1" | "N1";
};

const BASE_URL = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const MAX_RESPONSE_BYTES = 3 * 1024 * 1024;
const CACHE_TTL_MS = 10 * 60_000;
const FAILURE_COOLDOWN_MS = 2 * 60_000;
const FETCH_TIMEOUT_MS = 5500;

export const ESPN_LEAGUES: EspnLeagueSpec[] = [
  { slug: "eng.1", competition: "Premier League", country: "England", ukCode: "E0" },
  { slug: "esp.1", competition: "La Liga", country: "Spain", ukCode: "SP1" },
  { slug: "ita.1", competition: "Serie A", country: "Italy", ukCode: "I1" },
  { slug: "ger.1", competition: "Bundesliga", country: "Germany", ukCode: "D1" },
  { slug: "fra.1", competition: "Ligue 1", country: "France", ukCode: "F1" },
  { slug: "uefa.champions", competition: "UEFA Champions League", country: "Europe" },
  { slug: "uefa.europa", competition: "UEFA Europa League", country: "Europe" },
  { slug: "por.1", competition: "Primeira Liga", country: "Portugal", ukCode: "P1" },
  { slug: "ned.1", competition: "Eredivisie", country: "Netherlands", ukCode: "N1" },
  { slug: "usa.1", competition: "Major League Soccer", country: "United States" },
  { slug: "ksa.1", competition: "Saudi Pro League", country: "Saudi Arabia" },
  { slug: "chn.1", competition: "Chinese Super League", country: "China" }
];

const globalEspn = globalThis as typeof globalThis & {
  __espnFixtureCache?: Map<string, { expiresAt: number; fixtures: ScheduledFixture[] }>;
  __espnFixtureRequests?: Map<string, Promise<ScheduledFixture[]>>;
  __espnFinishedCache?: Map<string, { expiresAt: number; matches: HistoricalMatchRecord[] }>;
  __espnCooldownUntil?: number;
};

const fixtureCache = globalEspn.__espnFixtureCache ?? new Map();
const fixtureRequests = globalEspn.__espnFixtureRequests ?? new Map();
const finishedCache = globalEspn.__espnFinishedCache ?? new Map();
globalEspn.__espnFixtureCache = fixtureCache;
globalEspn.__espnFixtureRequests = fixtureRequests;
globalEspn.__espnFinishedCache = finishedCache;

export class EspnFixtureError extends Error {
  readonly code: string;

  constructor(message: string, code = "ESPN_FIXTURE_ERROR") {
    super(message);
    this.name = "EspnFixtureError";
    this.code = code;
  }
}

function object(value: unknown): JsonObject | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as JsonObject : null;
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function numericId(value: unknown, fallbackSeed: string) {
  const parsed = Number(value);
  if (Number.isFinite(parsed) && parsed > 0) return Math.round(parsed);
  let hash = 2166136261;
  for (const ch of fallbackSeed) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 900_000_000 + 1;
}

function compactDate(date: string) {
  return date.replace(/-/g, "");
}

function shiftDate(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function isEspnFixturesConfigured() {
  return process.env.ESPN_FIXTURES_ENABLED?.trim().toLowerCase() !== "false";
}

function parseScore(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim() !== "") {
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export function normalizeEspnFixtures(
  payload: unknown,
  spec: EspnLeagueSpec,
  options: { includeFinished?: boolean } = {}
): ScheduledFixture[] {
  const root = object(payload);
  const events = array(root?.events);
  const results: ScheduledFixture[] = [];

  for (const rawEvent of events) {
    const event = object(rawEvent);
    if (!event) continue;
    const competitionObj = object(array(event.competitions)[0]);
    if (!competitionObj) continue;

    const statusObj = object(competitionObj.status) ?? object(event.status);
    const statusType = object(statusObj?.type);
    const state = text(statusType?.state).toLowerCase(); // "pre", "in", "post"
    const completed = Boolean(statusType?.completed) || state === "post";
    if (completed && !options.includeFinished) continue;

    const competitors = array(competitionObj.competitors).map(object).filter(Boolean) as JsonObject[];
    const homeComp = competitors.find((c) => text(c.homeAway).toLowerCase() === "home");
    const awayComp = competitors.find((c) => text(c.homeAway).toLowerCase() === "away");
    const homeTeam = object(homeComp?.team);
    const awayTeam = object(awayComp?.team);
    const homeName = text(homeTeam?.displayName || homeTeam?.shortDisplayName || homeTeam?.name).trim();
    const awayName = text(awayTeam?.displayName || awayTeam?.shortDisplayName || awayTeam?.name).trim();
    const startsAtRaw = text(competitionObj.date || event.date).trim();
    if (!homeName || !awayName || !Number.isFinite(Date.parse(startsAtRaw))) continue;

    const venueObj = object(competitionObj.venue);
    const venueName = text(venueObj?.fullName).trim();
    const eventId = text(event.id).replace(/\D/g, "") || String(numericId(event.id, `${spec.slug}:${homeName}:${awayName}:${startsAtRaw}`));
    const statusLabel = state === "in"
      ? "LIVE"
      : completed
        ? "FT"
        : text(statusType?.shortDetail || statusType?.description, "NS").slice(0, 20);

    results.push({
      id: eventId,
      provider: "espn",
      startsAt: new Date(startsAtRaw).toISOString(),
      status: statusLabel,
      competition: spec.competition,
      country: spec.country,
      round: text(object(event.season)?.slug || spec.slug),
      venue: venueName,
      dataMode: "live",
      home: {
        id: numericId(homeTeam?.id, homeName),
        name: homeName,
        shortCode: text(homeTeam?.abbreviation).slice(0, 6).toUpperCase(),
        badgeUrl: text(homeTeam?.logo).trim()
      },
      away: {
        id: numericId(awayTeam?.id, awayName),
        name: awayName,
        shortCode: text(awayTeam?.abbreviation).slice(0, 6).toUpperCase(),
        badgeUrl: text(awayTeam?.logo).trim()
      }
    });
  }

  return results;
}

export function normalizeEspnFinishedMatches(payload: unknown, spec: EspnLeagueSpec): HistoricalMatchRecord[] {
  const root = object(payload);
  const events = array(root?.events);
  const matches: HistoricalMatchRecord[] = [];

  for (const rawEvent of events) {
    const event = object(rawEvent);
    if (!event) continue;
    const competitionObj = object(array(event.competitions)[0]);
    if (!competitionObj) continue;

    const statusType = object(object(competitionObj.status)?.type) ?? object(object(event.status)?.type);
    const completed = Boolean(statusType?.completed) || text(statusType?.state).toLowerCase() === "post";
    if (!completed) continue;

    const competitors = array(competitionObj.competitors).map(object).filter(Boolean) as JsonObject[];
    const homeComp = competitors.find((c) => text(c.homeAway).toLowerCase() === "home");
    const awayComp = competitors.find((c) => text(c.homeAway).toLowerCase() === "away");
    const homeTeam = object(homeComp?.team);
    const awayTeam = object(awayComp?.team);
    const homeName = text(homeTeam?.displayName || homeTeam?.name).trim();
    const awayName = text(awayTeam?.displayName || awayTeam?.name).trim();
    const homeGoals = parseScore(homeComp?.score);
    const awayGoals = parseScore(awayComp?.score);
    const startsAtRaw = text(competitionObj.date || event.date).trim();

    if (!homeName || !awayName || homeGoals === null || awayGoals === null || !Number.isFinite(Date.parse(startsAtRaw))) {
      continue;
    }

    matches.push({
      date: new Date(startsAtRaw).toISOString(),
      homeTeam: homeName,
      awayTeam: awayName,
      homeGoals,
      awayGoals,
      source: `espn:${spec.slug}`
    });
  }

  return matches;
}

async function fetchEspnScoreboard(slug: string, dateRangeParam: string): Promise<JsonObject> {
  const url = `${BASE_URL}/${encodeURIComponent(slug)}/scoreboard?dates=${encodeURIComponent(dateRangeParam)}`;
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "football-prediction-agent/1.0" },
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
    });
  } catch {
    throw new EspnFixtureError(`ESPN network timeout for ${slug}.`, "ESPN_NETWORK_ERROR");
  }
  if (!response.ok) {
    throw new EspnFixtureError(`ESPN returned HTTP ${response.status} for ${slug}.`, "ESPN_UPSTREAM_ERROR");
  }
  const bytes = await readLimitedResponseBytes(response, MAX_RESPONSE_BYTES);
  return JSON.parse(new TextDecoder().decode(bytes)) as JsonObject;
}

export async function getEspnFixturesByRange(
  dateFrom: string,
  dateTo: string,
  forceRefresh = false
): Promise<ScheduledFixture[]> {
  if (!isEspnFixturesConfigured()) return [];
  if (!forceRefresh && (globalEspn.__espnCooldownUntil ?? 0) > Date.now()) {
    throw new EspnFixtureError("ESPN provider is in short failure cooldown.", "ESPN_COOLDOWN");
  }

  // Cap ESPN scoreboard span to 14 days so responses stay small and fast
  const maxTo = shiftDate(dateFrom, 13);
  const effectiveTo = dateTo > maxTo ? maxTo : dateTo;
  const rangeParam = dateFrom === effectiveTo
    ? compactDate(dateFrom)
    : `${compactDate(dateFrom)}-${compactDate(effectiveTo)}`;

  const cacheKey = `range:${rangeParam}`;
  const cached = fixtureCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.fixtures;
  }
  const inFlight = fixtureRequests.get(cacheKey);
  if (inFlight) return inFlight;

  const task = (async () => {
    const settled = await Promise.allSettled(
      ESPN_LEAGUES.map(async (spec) => {
        const payload = await fetchEspnScoreboard(spec.slug, rangeParam);
        return normalizeEspnFixtures(payload, spec);
      })
    );

    const fixtures: ScheduledFixture[] = [];
    let succeeded = 0;
    for (const item of settled) {
      if (item.status === "fulfilled") {
        succeeded += 1;
        fixtures.push(...item.value);
      }
    }

    if (succeeded === 0) {
      globalEspn.__espnCooldownUntil = Date.now() + FAILURE_COOLDOWN_MS;
      throw new EspnFixtureError("All ESPN league scoreboard requests failed.", "ESPN_NETWORK_ERROR");
    }

    globalEspn.__espnCooldownUntil = 0;
    fixtureCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, fixtures });
    return fixtures;
  })();

  fixtureRequests.set(cacheKey, task);
  try {
    return await task;
  } finally {
    fixtureRequests.delete(cacheKey);
  }
}

export async function getEspnFixturesByDate(date: string, forceRefresh = false): Promise<ScheduledFixture[]> {
  return getEspnFixturesByRange(date, date, forceRefresh);
}

/**
 * Fetches recently finished matches (default last 21 days up to today) from ESPN's free scoreboard
 * to bridge the 5-7 day lag of weekly CSV archives like football-data.co.uk.
 */
export async function getEspnFinishedMatchesByLeague(
  ukCode: "E0" | "SP1" | "I1" | "D1" | "F1" | "P1" | "N1",
  daysBack = 21
): Promise<HistoricalMatchRecord[]> {
  if (!isEspnFixturesConfigured()) return [];
  if ((globalEspn.__espnCooldownUntil ?? 0) > Date.now()) return [];

  const spec = ESPN_LEAGUES.find((entry) => entry.ukCode === ukCode);
  if (!spec) return [];

  const today = new Date().toISOString().slice(0, 10);
  const fromDate = shiftDate(today, -Math.max(7, Math.min(daysBack, 30)));
  const cacheKey = `finished:${ukCode}:${fromDate}:${today}`;
  const cached = finishedCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.matches;

  try {
    const payload = await fetchEspnScoreboard(spec.slug, `${compactDate(fromDate)}-${compactDate(today)}`);
    const matches = normalizeEspnFinishedMatches(payload, spec);
    finishedCache.set(cacheKey, { expiresAt: Date.now() + 20 * 60_000, matches });
    return matches;
  } catch {
    return [];
  }
}
