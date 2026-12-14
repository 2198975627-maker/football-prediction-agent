import { readLimitedResponseBytes } from "../http-security.ts";
import { resolveMockTeam } from "../mock-scenarios.ts";
import type { ScheduledFixture } from "../fixture-types";

const FIXTURES_CSV_URL = "https://www.football-data.co.uk/fixtures.csv";
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const CACHE_TTL_MS = 10 * 60_000;

type DivSpec = {
  competition: string;
  country: string;
};

const SUPPORTED_DIVS: Record<string, DivSpec> = {
  E0: { competition: "Premier League", country: "England" },
  SP1: { competition: "La Liga", country: "Spain" },
  I1: { competition: "Serie A", country: "Italy" },
  D1: { competition: "Bundesliga", country: "Germany" },
  F1: { competition: "Ligue 1", country: "France" },
  P1: { competition: "Primeira Liga", country: "Portugal" },
  N1: { competition: "Eredivisie", country: "Netherlands" }
};

const DISPLAY_NAME_OVERRIDES: Record<string, string> = {
  "Man City": "Manchester City",
  "Man United": "Manchester United",
  "Nott'm Forest": "Nottingham Forest",
  Wolves: "Wolverhampton Wanderers",
  Tottenham: "Tottenham Hotspur",
  Newcastle: "Newcastle United",
  "West Ham": "West Ham United",
  Brighton: "Brighton & Hove Albion",
  "Ath Madrid": "Atletico Madrid",
  "Ath Bilbao": "Athletic Bilbao",
  "Ein Frankfurt": "Eintracht Frankfurt",
  "M'gladbach": "Borussia Mönchengladbach",
  Leverkusen: "Bayer Leverkusen",
  Dortmund: "Borussia Dortmund",
  "Paris SG": "Paris Saint-Germain",
  Inter: "Inter Milan",
  Milan: "AC Milan",
  Betis: "Real Betis",
  Sociedad: "Real Sociedad",
  Celta: "Celta Vigo",
  Vallecano: "Rayo Vallecano",
  "Sp Lisbon": "Sporting CP",
  "Sp Braga": "Braga"
};

const globalUk = globalThis as typeof globalThis & {
  __ukFixturesCache?: { expiresAt: number; fixtures: ScheduledFixture[] };
  __ukFixturesInFlight?: Promise<ScheduledFixture[]>;
};

export class FootballDataUkFixtureError extends Error {
  readonly code: string;

  constructor(message: string, code = "FOOTBALL_DATA_UK_FIXTURE_ERROR") {
    super(message);
    this.name = "FootballDataUkFixtureError";
    this.code = code;
  }
}

function splitCsvRow(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }
    if (ch === "," && !quoted) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function parseUkDateTime(dateText: string, timeText?: string): string {
  const parts = dateText.trim().split("/");
  if (parts.length !== 3) return "";
  const day = parts[0].padStart(2, "0");
  const month = parts[1].padStart(2, "0");
  const year = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
  const hhmm = timeText && /^\d{1,2}:\d{2}$/.test(timeText.trim()) ? timeText.trim().padStart(5, "0") : "15:00";
  const iso = `${year}-${month}-${day}T${hhmm}:00Z`;
  return Number.isFinite(Date.parse(iso)) ? iso : "";
}

function stableId(seed: string) {
  let hash = 2166136261;
  for (const ch of seed) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 900_000_000 + 1;
}

function expandTeamName(raw: string): string {
  const trimmed = raw.trim();
  if (DISPLAY_NAME_OVERRIDES[trimmed]) return DISPLAY_NAME_OVERRIDES[trimmed];
  const known = resolveMockTeam(trimmed);
  return known?.canonicalName ?? trimmed;
}

function shortCode(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return words.map((w) => w[0]).join("").slice(0, 3).toUpperCase();
  return name.slice(0, 3).toUpperCase();
}

export function isFootballDataUkConfigured() {
  return process.env.FOOTBALL_DATA_UK_FIXTURES_ENABLED?.trim().toLowerCase() !== "false";
}

export function normalizeFootballDataUkFixtures(csvText: string): ScheduledFixture[] {
  const lines = csvText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const header = splitCsvRow(lines[0].replace(/^\uFEFF/, ""));
  const idxDiv = header.indexOf("Div");
  const idxDate = header.indexOf("Date");
  const idxTime = header.indexOf("Time");
  const idxHome = header.indexOf("HomeTeam");
  const idxAway = header.indexOf("AwayTeam");
  if (idxDiv < 0 || idxDate < 0 || idxHome < 0 || idxAway < 0) return [];

  const fixtures: ScheduledFixture[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvRow(lines[i]);
    const div = cells[idxDiv]?.trim().toUpperCase();
    const spec = SUPPORTED_DIVS[div];
    if (!spec) continue;
    const startsAt = parseUkDateTime(cells[idxDate] ?? "", idxTime >= 0 ? cells[idxTime] : undefined);
    const homeRaw = cells[idxHome]?.trim();
    const awayRaw = cells[idxAway]?.trim();
    if (!startsAt || !homeRaw || !awayRaw) continue;

    const homeName = expandTeamName(homeRaw);
    const awayName = expandTeamName(awayRaw);
    const idSeed = `uk:${div}:${startsAt.slice(0, 10)}:${homeName}:${awayName}`;

    fixtures.push({
      id: String(stableId(idSeed)),
      provider: "football-data-uk",
      startsAt,
      status: "NS",
      competition: spec.competition,
      country: spec.country,
      round: `${div} Weekly Fixture`,
      venue: "",
      dataMode: "live",
      home: {
        id: stableId(`team:${homeName}`),
        name: homeName,
        shortCode: shortCode(homeName),
        badgeUrl: ""
      },
      away: {
        id: stableId(`team:${awayName}`),
        name: awayName,
        shortCode: shortCode(awayName),
        badgeUrl: ""
      }
    });
  }

  return fixtures;
}

async function loadAllUkFixtures(forceRefresh = false): Promise<ScheduledFixture[]> {
  if (!isFootballDataUkConfigured()) return [];
  if (!forceRefresh && globalUk.__ukFixturesCache && globalUk.__ukFixturesCache.expiresAt > Date.now()) {
    return globalUk.__ukFixturesCache.fixtures;
  }
  if (globalUk.__ukFixturesInFlight) return globalUk.__ukFixturesInFlight;

  const task = (async () => {
    let response: Response;
    try {
      response = await fetch(FIXTURES_CSV_URL, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; football-prediction-agent/1.0)" },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000)
      });
    } catch {
      throw new FootballDataUkFixtureError("football-data.co.uk network request failed.", "FOOTBALL_DATA_UK_NETWORK_ERROR");
    }
    if (!response.ok) {
      throw new FootballDataUkFixtureError(`football-data.co.uk returned HTTP ${response.status}.`, "FOOTBALL_DATA_UK_UPSTREAM_ERROR");
    }
    const bytes = await readLimitedResponseBytes(response, MAX_RESPONSE_BYTES);
    const fixtures = normalizeFootballDataUkFixtures(new TextDecoder().decode(bytes));
    globalUk.__ukFixturesCache = { expiresAt: Date.now() + CACHE_TTL_MS, fixtures };
    return fixtures;
  })();

  globalUk.__ukFixturesInFlight = task;
  try {
    return await task;
  } finally {
    globalUk.__ukFixturesInFlight = undefined;
  }
}

export async function getFootballDataUkFixturesByRange(
  dateFrom: string,
  dateTo: string,
  forceRefresh = false
): Promise<ScheduledFixture[]> {
  const all = await loadAllUkFixtures(forceRefresh);
  const startMs = Date.parse(`${dateFrom}T00:00:00+08:00`);
  const endMs = Date.parse(`${dateTo}T23:59:59+08:00`);
  return all.filter((fixture) => {
    const ms = Date.parse(fixture.startsAt);
    return Number.isFinite(ms) && ms >= startMs && ms <= endMs;
  });
}

export async function getFootballDataUkFixturesByDate(date: string, forceRefresh = false): Promise<ScheduledFixture[]> {
  return getFootballDataUkFixturesByRange(date, date, forceRefresh);
}
