import { randomUUID } from "node:crypto";
import { estimateCost } from "./billing.ts";
import { dixonColesOutcome } from "./dixon-coles.ts";
import {
  fitDixonColesMle,
  predictWithDixonColesMle,
  type FittedDixonColesMle,
  type HistoricalMatchRecord
} from "./dixon-coles-mle.ts";
import { inferLeagueBaselineElo, resolveMockTeam } from "./mock-scenarios.ts";
import { getEspnFinishedMatchesByLeague } from "./providers/espn-fixtures.ts";
import { DISCLAIMER, baseWorkflowSteps, findSafetyIssue, markComplete, markWorkflowStep } from "./safety.ts";
import type { PredictionInput, PredictionResponse, StructuredPrediction } from "./schemas";

export type FreeLeagueCode = "E0" | "SP1" | "I1" | "D1" | "F1" | "P1" | "N1";

type LeagueSpec = {
  code: FreeLeagueCode;
  label: string;
  footballDataCode: string;
  openLigaCode?: string;
  tierElo: number;
  patterns: RegExp[];
};

const LEAGUE_SPECS: LeagueSpec[] = [
  { code: "E0", label: "英超 / Premier League", footballDataCode: "PL", tierElo: 1765, patterns: [/英超|premier league|epl/i] },
  { code: "SP1", label: "西甲 / La Liga", footballDataCode: "PD", tierElo: 1730, patterns: [/西甲|la liga|laliga|primera divisi/i] },
  { code: "I1", label: "意甲 / Serie A", footballDataCode: "SA", tierElo: 1715, patterns: [/意甲|serie a/i] },
  { code: "D1", label: "德甲 / Bundesliga", footballDataCode: "BL1", openLigaCode: "bl1", tierElo: 1710, patterns: [/德甲|bundesliga/i] },
  { code: "F1", label: "法甲 / Ligue 1", footballDataCode: "FL1", tierElo: 1675, patterns: [/法甲|ligue 1/i] },
  { code: "P1", label: "葡超 / Primeira Liga", footballDataCode: "PPL", tierElo: 1625, patterns: [/葡超|primeira liga|liga portugal/i] },
  { code: "N1", label: "荷甲 / Eredivisie", footballDataCode: "DED", tierElo: 1610, patterns: [/荷甲|eredivisie/i] }
];

// Explicit alias map bridging football-data.co.uk shorthand, OpenLigaDB German names,
// football-data.org names, and Chinese names to one canonical key.
const FREE_TEAM_ALIASES: Record<string, string> = {
  // EPL
  mancity: "mci",
  manchestercity: "mci",
  manchestercityfc: "mci",
  manunited: "mun",
  manutd: "mun",
  manchesterunited: "mun",
  manchesterunitedfc: "mun",
  nottmforest: "nfo",
  nottinghamforest: "nfo",
  nottinghamforestfc: "nfo",
  tottenham: "tot",
  tottenhamhotspur: "tot",
  tottenhamhotspurfc: "tot",
  spurs: "tot",
  wolves: "wol",
  wolverhampton: "wol",
  wolverhamptonwanderers: "wol",
  wolverhamptonwanderersfc: "wol",
  newcastle: "new",
  newcastleunited: "new",
  newcastleunitedfc: "new",
  westham: "whu",
  westhamunited: "whu",
  westhamunitedfc: "whu",
  brighton: "bha",
  brightonhovealbion: "bha",
  brightonhovealbionfc: "bha",
  brightonandhovealbion: "bha",
  brightonandhovealbionfc: "bha",
  astonvilla: "avl",
  astonvillafc: "avl",
  crystalpalace: "cry",
  crystalpalacefc: "cry",
  bournemouth: "bou",
  afcbournemouth: "bou",
  arsenal: "ars",
  arsenalfc: "ars",
  chelsea: "che",
  chelseafc: "che",
  liverpool: "liv",
  liverpoolfc: "liv",
  everton: "eve",
  evertonfc: "eve",
  fulham: "ful",
  fulhamfc: "ful",
  brentford: "bre",
  brentfordfc: "bre",
  leeds: "lee",
  leedsunited: "lee",
  leedsunitedfc: "lee",
  leicester: "lei",
  leicestercity: "lei",
  leicestercityfc: "lei",
  sunderland: "sun",
  sunderlandafc: "sun",
  burnley: "bur",
  burnleyfc: "bur",
  coventry: "cov",
  coventrycity: "cov",
  coventrycityfc: "cov",
  hull: "hul",
  hullcity: "hul",
  hullcityafc: "hul",
  ipswich: "ips",
  ipswichtown: "ips",
  ipswichtownfc: "ips",
  southampton: "sou",
  southamptonfc: "sou",
  sheffieldunited: "shu",
  sheffieldutd: "shu",
  luton: "lut",
  lutontown: "lut",
  norwich: "nor",
  norwichcity: "nor",
  middlesbrough: "mid",
  watford: "wat",
  westbrom: "wba",
  westbromwichalbion: "wba",
  // La Liga
  athmadrid: "atm",
  atleticomadrid: "atm",
  atleticodemadrid: "atm",
  clubatleticodemadrid: "atm",
  athbilbao: "ath",
  athleticbilbao: "ath",
  athleticclub: "ath",
  realmadrid: "rma",
  realmadridcf: "rma",
  barcelona: "bar",
  fcbarcelona: "bar",
  betis: "bet",
  realbetis: "bet",
  realbetisbalompie: "bet",
  sociedad: "rso",
  realsociedad: "rso",
  realsociedaddefutbol: "rso",
  celta: "cel",
  celtavigo: "cel",
  rcceltadevigo: "cel",
  vallecano: "ray",
  rayovallecano: "ray",
  alaves: "ala",
  deportivoalaves: "ala",
  espanol: "esp_club",
  espanyol: "esp_club",
  rcdespanyol: "esp_club",
  villarreal: "vil",
  villarrealcf: "vil",
  sevilla: "sev",
  sevillafc: "sev",
  valencia: "val",
  valenciacf: "val",
  getafe: "get",
  getafecf: "get",
  osasuna: "osa",
  caosasuna: "osa",
  mallorca: "mal",
  rcdmallorca: "mal",
  girona: "gir",
  gironafc: "gir",
  levante: "lev_es",
  elche: "elc",
  laspalmas: "lpa",
  // Bundesliga
  bayernmunich: "bay",
  fcbayernmunchen: "bay",
  fcbayernmunich: "bay",
  bayernmunchen: "bay",
  dortmund: "bvb",
  borussiadortmund: "bvb",
  leverkusen: "lev",
  bayerleverkusen: "lev",
  bayer04leverkusen: "lev",
  rbleipzig: "rbl",
  leipzig: "rbl",
  einfrankfurt: "sge",
  eintrachtfrankfurt: "sge",
  frankfurt: "sge",
  mgladbach: "bmg",
  borussiamonchengladbach: "bmg",
  gladbach: "bmg",
  stuttgart: "vfb",
  vfbstuttgart: "vfb",
  freiburg: "scf",
  scfreiburg: "scf",
  hoffenheim: "tsg",
  tsghoffenheim: "tsg",
  tsg1899hoffenheim: "tsg",
  unionberlin: "fcu",
  "1fcunionberlin": "fcu",
  fckoln: "koe",
  "1fckoln": "koe",
  koln: "koe",
  cologne: "koe",
  mainz: "m05",
  "1fsvmainz05": "m05",
  fsvmainz05: "m05",
  wolfsburg: "wob",
  vflwolfsburg: "wob",
  werderbremen: "svw",
  svwerderbremen: "svw",
  augsburg: "fca",
  fcaugsburg: "fca",
  heidenheim: "hdh",
  "1fcheidenheim": "hdh",
  "1fcheidenheim1846": "hdh",
  stpauli: "stp",
  fcstpauli: "stp",
  hamburg: "hsv",
  hamburgersv: "hsv",
  elversberg: "elv",
  svelversberg: "elv",
  bochum: "boc",
  vflbochum: "boc",
  // Serie A
  inter: "int",
  intermilan: "int",
  internazionale: "int",
  fcinternazionalemilano: "int",
  milan: "acm",
  acmilan: "acm",
  juventus: "juv",
  juventusfc: "juv",
  napoli: "nap",
  sscnapoli: "nap",
  atalanta: "ata",
  atalantabc: "ata",
  roma: "rom",
  asroma: "rom",
  lazio: "laz",
  sslazio: "laz",
  fiorentina: "fio",
  acffiorentina: "fio",
  bologna: "bol",
  bolognafc: "bol",
  bolognafc1909: "bol",
  torino: "tor",
  torinofc: "tor",
  udinese: "udi",
  udinesecalcio: "udi",
  genoa: "gen",
  genoacfc: "gen",
  cagliari: "cag",
  cagliaricalcio: "cag",
  verona: "ver",
  hellasverona: "ver",
  parma: "par",
  parmacalcio1913: "par",
  como: "com",
  como1907: "com",
  lecce: "lec",
  uslecce: "lec",
  sassuolo: "sas",
  cremonese: "cre",
  pisa: "pis",
  // Ligue 1
  parissg: "psg",
  parissaintgermain: "psg",
  parissaintgermainfc: "psg",
  marseille: "om",
  olympiquemarseille: "om",
  olympiquedemarseille: "om",
  monaco: "asm",
  asmonaco: "asm",
  asmonacofc: "asm",
  lille: "los",
  losclille: "los",
  losc: "los",
  lyon: "ol",
  olympiquelyonnais: "ol",
  nice: "nic",
  ogcnice: "nic",
  lens: "len",
  rclens: "len",
  rennes: "ren",
  staderennais: "ren",
  staderennaisfc: "ren",
  brest: "bre_fr",
  stadebrestois29: "bre_fr",
  strasbourg: "str",
  rcstrasbourgalsace: "str",
  toulouse: "tou",
  toulousefc: "tou",
  nantes: "nan",
  fcnantes: "nan",
  auxerre: "aux",
  ajauxerre: "aux",
  angers: "ang",
  angerssco: "ang",
  lehavre: "hav",
  lehavreac: "hav",
  stetienne: "ste",
  lorient: "lor",
  metz: "met",
  parisfc: "pfc",
  // Primeira Liga & Eredivisie
  splisbon: "scp",
  sportingcp: "scp",
  sportinglisbon: "scp",
  benfica: "ben",
  slbenfica: "ben",
  porto: "por",
  fcporto: "por",
  spbraga: "bra_pt",
  braga: "bra_pt",
  scbraga: "bra_pt",
  psveindhoven: "psv",
  psv: "psv",
  feyenoord: "fey",
  ajax: "aja",
  afcajax: "aja",
  azalkmaar: "aza",
  twente: "twe",
  fctwente: "twe",
  utrecht: "utr",
  fcutrecht: "utr",
  goaheadeagles: "gae"
};

function stripToAlnum(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u3400-\u9fff]+/g, "");
}

function stripClubAffixes(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(1\.|fc|afc|cf|sc|ac|bc|ssc|as|ss|sv|fsv|tsg|vfl|vfb|ogc|rc|rcd|ud|cd|ca|us|calcio|1899|1909|1907|1913|1846|04|05|29)\b/g, " ")
    .replace(/[^a-z0-9\u3400-\u9fff]+/g, "");
}

export function canonicalFreeTeamKey(name: string): string {
  const cleaned = stripToAlnum(name);
  if (FREE_TEAM_ALIASES[cleaned]) return FREE_TEAM_ALIASES[cleaned];
  const stripped = stripClubAffixes(name);
  if (stripped && FREE_TEAM_ALIASES[stripped]) return FREE_TEAM_ALIASES[stripped];
  const known = resolveMockTeam(name);
  if (known) return known.id;
  return stripped || cleaned;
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

function parseUkDate(dateText: string, timeText?: string): string {
  const parts = dateText.trim().split("/");
  if (parts.length !== 3) return "";
  const day = parts[0].padStart(2, "0");
  const month = parts[1].padStart(2, "0");
  const year = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
  const hhmm = timeText && /^\d{1,2}:\d{2}$/.test(timeText.trim()) ? timeText.trim().padStart(5, "0") : "15:00";
  return `${year}-${month}-${day}T${hhmm}:00Z`;
}

function parseOptionalNumber(raw?: string): number | null {
  if (!raw || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function parseFootballDataUkCsv(csvText: string, sourceLabel: string): HistoricalMatchRecord[] {
  const lines = csvText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const header = splitCsvRow(lines[0].replace(/^\uFEFF/, ""));
  const col = (name: string) => header.indexOf(name);

  const idxDate = col("Date");
  const idxTime = col("Time");
  const idxHome = col("HomeTeam");
  const idxAway = col("AwayTeam");
  const idxFthg = col("FTHG");
  const idxFtag = col("FTAG");
  const idxHxg = col("HxG");
  const idxAxg = col("AxG");
  const idxHs = col("HS");
  const idxAs = col("AS");
  const idxHst = col("HST");
  const idxAst = col("AST");

  if (idxDate < 0 || idxHome < 0 || idxAway < 0 || idxFthg < 0 || idxFtag < 0) return [];

  const matches: HistoricalMatchRecord[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvRow(lines[i]);
    const homeTeam = cells[idxHome]?.trim();
    const awayTeam = cells[idxAway]?.trim();
    const homeGoals = parseOptionalNumber(cells[idxFthg]);
    const awayGoals = parseOptionalNumber(cells[idxFtag]);
    const isoDate = parseUkDate(cells[idxDate] ?? "", idxTime >= 0 ? cells[idxTime] : undefined);
    if (!homeTeam || !awayTeam || homeGoals === null || awayGoals === null || !isoDate) continue;

    matches.push({
      date: isoDate,
      homeTeam,
      awayTeam,
      homeGoals,
      awayGoals,
      homeXg: idxHxg >= 0 ? parseOptionalNumber(cells[idxHxg]) : null,
      awayXg: idxAxg >= 0 ? parseOptionalNumber(cells[idxAxg]) : null,
      homeShots: idxHs >= 0 ? parseOptionalNumber(cells[idxHs]) : null,
      awayShots: idxAs >= 0 ? parseOptionalNumber(cells[idxAs]) : null,
      homeShotsOnTarget: idxHst >= 0 ? parseOptionalNumber(cells[idxHst]) : null,
      awayShotsOnTarget: idxAst >= 0 ? parseOptionalNumber(cells[idxAst]) : null,
      source: sourceLabel
    });
  }
  return matches;
}

function currentSeasonStartYear(now = new Date()) {
  const year = now.getUTCFullYear();
  return now.getUTCMonth() >= 7 ? year : year - 1;
}

function seasonCodeForUk(startYear: number) {
  return `${String(startYear).slice(-2)}${String(startYear + 1).slice(-2)}`;
}

type LeagueDataset = {
  league: LeagueSpec;
  matches: HistoricalMatchRecord[];
  sources: string[];
  fetchedAt: number;
};

const CACHE_TTL_MS = 30 * 60_000;
const globalQuant = globalThis as typeof globalThis & {
  __footballFreeQuantCache?: Map<FreeLeagueCode, LeagueDataset>;
  __footballFreeQuantInFlight?: Map<FreeLeagueCode, Promise<LeagueDataset>>;
};
const leagueCache = globalQuant.__footballFreeQuantCache ?? new Map<FreeLeagueCode, LeagueDataset>();
const leagueInFlight = globalQuant.__footballFreeQuantInFlight ?? new Map<FreeLeagueCode, Promise<LeagueDataset>>();
globalQuant.__footballFreeQuantCache = leagueCache;
globalQuant.__footballFreeQuantInFlight = leagueInFlight;

async function fetchFootballDataUkSeason(code: FreeLeagueCode, startYear: number): Promise<HistoricalMatchRecord[]> {
  const sc = seasonCodeForUk(startYear);
  const url = `https://www.football-data.co.uk/mmz4281/${sc}/${code}.csv`;
  const response = await fetch(url, {
    headers: { "User-Agent": "football-prediction-agent/1.0" },
    signal: AbortSignal.timeout(11_000)
  });
  if (!response.ok) return [];
  const csv = await response.text();
  return parseFootballDataUkCsv(csv, `football-data.co.uk:${sc}/${code}`);
}

async function fetchOpenLigaDbSeason(leagueSlug: string, startYear: number): Promise<HistoricalMatchRecord[]> {
  const url = `https://api.openligadb.de/getmatchdata/${encodeURIComponent(leagueSlug)}/${startYear}`;
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(7500)
  });
  if (!response.ok) return [];
  const rows = (await response.json()) as Array<{
    matchIsFinished?: boolean;
    matchDateTimeUTC?: string;
    matchDateTime?: string;
    team1?: { teamName?: string };
    team2?: { teamName?: string };
    matchResults?: Array<{ resultTypeID?: number; pointsTeam1?: number; pointsTeam2?: number }>;
  }>;
  if (!Array.isArray(rows)) return [];
  const matches: HistoricalMatchRecord[] = [];
  for (const row of rows) {
    if (!row?.matchIsFinished) continue;
    const results = Array.isArray(row.matchResults) ? row.matchResults : [];
    const finalResult = results.find((r) => r?.resultTypeID === 2) ?? results.at(-1);
    if (!finalResult) continue;
    const homeGoals = Number(finalResult.pointsTeam1);
    const awayGoals = Number(finalResult.pointsTeam2);
    const homeTeam = row.team1?.teamName?.trim() ?? "";
    const awayTeam = row.team2?.teamName?.trim() ?? "";
    const date = row.matchDateTimeUTC || row.matchDateTime || "";
    if (!homeTeam || !awayTeam || !Number.isFinite(homeGoals) || !Number.isFinite(awayGoals) || !date) continue;
    matches.push({
      date,
      homeTeam,
      awayTeam,
      homeGoals,
      awayGoals,
      source: `openligadb:${leagueSlug}/${startYear}`
    });
  }
  return matches;
}

async function fetchFootballDataOrgSeason(competitionCode: string, startYear: number): Promise<HistoricalMatchRecord[]> {
  const apiKey = process.env.FOOTBALL_DATA_API_KEY?.trim();
  if (!apiKey) return [];
  const url = `https://api.football-data.org/v4/competitions/${encodeURIComponent(competitionCode)}/matches?season=${startYear}&status=FINISHED`;
  const response = await fetch(url, {
    headers: { Accept: "application/json", "X-Auth-Token": apiKey },
    signal: AbortSignal.timeout(7500)
  });
  if (!response.ok) return [];
  const payload = (await response.json()) as {
    matches?: Array<{
      utcDate?: string;
      homeTeam?: { name?: string };
      awayTeam?: { name?: string };
      score?: { fullTime?: { home?: number | null; away?: number | null } };
    }>;
  };
  const rows = Array.isArray(payload?.matches) ? payload.matches : [];
  const matches: HistoricalMatchRecord[] = [];
  for (const row of rows) {
    const h = row?.score?.fullTime?.home;
    const a = row?.score?.fullTime?.away;
    const homeTeam = row?.homeTeam?.name?.trim() ?? "";
    const awayTeam = row?.awayTeam?.name?.trim() ?? "";
    const date = row?.utcDate ?? "";
    if (typeof h !== "number" || typeof a !== "number" || !homeTeam || !awayTeam || !date) continue;
    matches.push({
      date,
      homeTeam,
      awayTeam,
      homeGoals: h,
      awayGoals: a,
      source: `football-data.org:${competitionCode}/${startYear}`
    });
  }
  return matches;
}

function mergeMatchRecords(lists: HistoricalMatchRecord[][]): HistoricalMatchRecord[] {
  const byKey = new Map<string, HistoricalMatchRecord>();
  const findNearbyKey = (dateIso: string, homeKey: string, awayKey: string) => {
    const exact = `${dateIso.slice(0, 10)}|${homeKey}|${awayKey}`;
    if (byKey.has(exact)) return exact;
    const ms = Date.parse(dateIso);
    if (!Number.isFinite(ms)) return exact;
    for (const offset of [-86_400_000, 86_400_000]) {
      const altDay = new Date(ms + offset).toISOString().slice(0, 10);
      const altKey = `${altDay}|${homeKey}|${awayKey}`;
      if (byKey.has(altKey)) return altKey;
    }
    return exact;
  };

  for (const list of lists) {
    for (const m of list) {
      const homeKey = canonicalFreeTeamKey(m.homeTeam);
      const awayKey = canonicalFreeTeamKey(m.awayTeam);
      const key = findNearbyKey(m.date, homeKey, awayKey);
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, m);
      } else if ((existing.homeXg === null || existing.homeXg === undefined) && typeof m.homeXg === "number") {
        // Prefer record that carries real HxG / AxG
        byKey.set(key, { ...existing, homeXg: m.homeXg, awayXg: m.awayXg, homeShots: m.homeShots, awayShots: m.awayShots, homeShotsOnTarget: m.homeShotsOnTarget, awayShotsOnTarget: m.awayShotsOnTarget });
      }
    }
  }
  return [...byKey.values()].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

export async function loadFreeLeagueDataset(code: FreeLeagueCode): Promise<LeagueDataset> {
  const cached = leagueCache.get(code);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached;
  }
  const existingFlight = leagueInFlight.get(code);
  if (existingFlight) return existingFlight;

  const spec = LEAGUE_SPECS.find((l) => l.code === code)!;
  const season = currentSeasonStartYear();

  const task = (async () => {
    const fetches: Array<Promise<HistoricalMatchRecord[]>> = [
      fetchFootballDataUkSeason(code, season).catch(() => []),
      fetchFootballDataOrgSeason(spec.footballDataCode, season).catch(() => []),
      getEspnFinishedMatchesByLeague(code, 21).catch(() => [])
    ];
    if (spec.openLigaCode) {
      fetches.push(fetchOpenLigaDbSeason(spec.openLigaCode, season).catch(() => []));
    }

    const currentResults = await Promise.all(fetches);
    let merged = mergeMatchRecords(currentResults);

    // If very early in the season (< 70 matches), also blend previous season with decay to prevent cold-start variance
    if (merged.length < 70) {
      const prevFetches: Array<Promise<HistoricalMatchRecord[]>> = [
        fetchFootballDataUkSeason(code, season - 1).catch(() => [])
      ];
      if (spec.openLigaCode) {
        prevFetches.push(fetchOpenLigaDbSeason(spec.openLigaCode, season - 1).catch(() => []));
      }
      const prevResults = await Promise.all(prevFetches);
      merged = mergeMatchRecords([...prevResults, merged]);
    }

    const sources = Array.from(new Set(merged.map((m) => m.source).filter(Boolean) as string[]));
    const dataset: LeagueDataset = {
      league: spec,
      matches: merged,
      sources,
      fetchedAt: Date.now()
    };
    if (merged.length > 0) {
      leagueCache.set(code, dataset);
    }
    return dataset;
  })();

  leagueInFlight.set(code, task);
  try {
    return await task;
  } finally {
    leagueInFlight.delete(code);
  }
}

function leagueCodeForName(text?: string | null): FreeLeagueCode | null {
  const value = (text ?? "").trim();
  if (!value) return null;
  for (const spec of LEAGUE_SPECS) {
    if (spec.patterns.some((pattern) => pattern.test(value))) {
      return spec.code;
    }
  }
  return null;
}

function inferLeagueCodesForFixture(input: Pick<PredictionInput, "teamA" | "teamB" | "competition">) {
  const fromCompetition = leagueCodeForName(input.competition);
  const teamAProfile = resolveMockTeam(input.teamA);
  const teamBProfile = resolveMockTeam(input.teamB);
  const codeA = leagueCodeForName(teamAProfile?.league);
  const codeB = leagueCodeForName(teamBProfile?.league);

  if (fromCompetition) {
    return { mode: "single" as const, leagueA: fromCompetition, leagueB: fromCompetition };
  }
  if (codeA && codeB && codeA === codeB) {
    return { mode: "single" as const, leagueA: codeA, leagueB: codeB };
  }
  if (codeA && codeB && codeA !== codeB) {
    return { mode: "cross-league" as const, leagueA: codeA, leagueB: codeB };
  }
  return null;
}

function recentFiveForTeam(matches: HistoricalMatchRecord[], teamKey: string) {
  const played = matches
    .filter((m) => canonicalFreeTeamKey(m.homeTeam) === teamKey || canonicalFreeTeamKey(m.awayTeam) === teamKey)
    .slice(-5)
    .reverse();

  return played.map((m) => {
    const isHome = canonicalFreeTeamKey(m.homeTeam) === teamKey;
    const gf = isHome ? m.homeGoals : m.awayGoals;
    const ga = isHome ? m.awayGoals : m.homeGoals;
    const xgf = isHome ? m.homeXg : m.awayXg;
    const xga = isHome ? m.awayXg : m.homeXg;
    const opp = isHome ? m.awayTeam : m.homeTeam;
    const res = gf > ga ? "胜" : gf < ga ? "负" : "平";
    const xgText = typeof xgf === "number" && typeof xga === "number" ? `（xG ${xgf.toFixed(2)}-${xga.toFixed(2)}）` : "";
    return `${m.date.slice(5, 10)} ${isHome ? "主" : "客"} ${gf}-${ga} ${opp} [${res}]${xgText}`;
  });
}

function formatAttackDefense(val: number) {
  return val >= 0 ? `+${val.toFixed(2)}` : val.toFixed(2);
}

function computeRank(model: FittedDixonColesMle, teamKey: string) {
  const sorted = [...model.teams.values()].sort((a, b) => b.overall - a.overall);
  const idx = sorted.findIndex((t) => t.teamKey === teamKey);
  return idx >= 0 ? { rank: idx + 1, total: sorted.length } : null;
}

export async function runFreeQuantPrediction(input: PredictionInput): Promise<PredictionResponse | null> {
  const safetyIssue = findSafetyIssue(input);
  if (safetyIssue) return null;

  const inferred = inferLeagueCodesForFixture(input);
  if (!inferred) return null;

  const keyA = canonicalFreeTeamKey(input.teamA);
  const keyB = canonicalFreeTeamKey(input.teamB);
  if (!keyA || !keyB || keyA === keyB) return null;

  const kickoffMs = Date.parse(input.matchDate) || Date.now();

  let outcome;
  let ratingA;
  let ratingB;
  let restDaysA: number | null = null;
  let restDaysB: number | null = null;
  let fittedModelSummary = "";
  let sourcesUsed: string[] = [];
  let recentA: string[] = [];
  let recentB: string[] = [];
  let rankTextA = "";
  let rankTextB = "";
  let h2hLines: string[] = [];

  if (inferred.mode === "single") {
    const dataset = await loadFreeLeagueDataset(inferred.leagueA);
    if (dataset.matches.length < 25) return null;

    const model = fitDixonColesMle(dataset.matches, {
      referenceDateMs: kickoffMs,
      canonicalize: canonicalFreeTeamKey
    });
    const pred = predictWithDixonColesMle(model, {
      teamA: input.teamA,
      teamB: input.teamB,
      homeTeam: input.homeTeam,
      competition: input.competition,
      matchDateMs: kickoffMs,
      decimals: 1,
      canonicalize: canonicalFreeTeamKey
    });
    if (!pred.teamA || !pred.teamB || pred.teamA.matches < 2 || pred.teamB.matches < 2) {
      return null;
    }

    outcome = pred.outcome;
    ratingA = pred.teamA;
    ratingB = pred.teamB;
    restDaysA = pred.restDaysA;
    restDaysB = pred.restDaysB;
    sourcesUsed = dataset.sources;
    recentA = recentFiveForTeam(dataset.matches, keyA);
    recentB = recentFiveForTeam(dataset.matches, keyB);
    const rA = computeRank(model, keyA);
    const rB = computeRank(model, keyB);
    rankTextA = rA ? `模型综合第 ${rA.rank}/${rA.total}` : "";
    rankTextB = rB ? `模型综合第 ${rB.rank}/${rB.total}` : "";
    fittedModelSummary = `${dataset.league.label} ${model.matchCount} 场真实完赛（含 ${model.xgMatchCount} 场真实 xG），MLE 拟合主场增益 γ=${model.homeAdvantage.toFixed(3)}，低比分相关 ρ=${model.rho.toFixed(2)}`;
    h2hLines = dataset.matches
      .filter((m) => {
        const h = canonicalFreeTeamKey(m.homeTeam);
        const a = canonicalFreeTeamKey(m.awayTeam);
        return (h === keyA && a === keyB) || (h === keyB && a === keyA);
      })
      .slice(-4)
      .map((m) => `${m.date.slice(0, 10)} ${m.homeTeam} ${m.homeGoals}-${m.awayGoals} ${m.awayTeam}`);
  } else {
    // Cross-league European match (e.g., UCL Real Madrid vs Man City): fit each domestic league + anchor by League Tier Elo
    const [dataA, dataB] = await Promise.all([
      loadFreeLeagueDataset(inferred.leagueA),
      loadFreeLeagueDataset(inferred.leagueB)
    ]);
    if (dataA.matches.length < 25 || dataB.matches.length < 25) return null;

    const modelA = fitDixonColesMle(dataA.matches, { referenceDateMs: kickoffMs, canonicalize: canonicalFreeTeamKey });
    const modelB = fitDixonColesMle(dataB.matches, { referenceDateMs: kickoffMs, canonicalize: canonicalFreeTeamKey });
    ratingA = modelA.teams.get(keyA) ?? null;
    ratingB = modelB.teams.get(keyB) ?? null;
    if (!ratingA || !ratingB || ratingA.matches < 2 || ratingB.matches < 2) return null;

    const leagueEloA = inferLeagueBaselineElo(dataA.league.label);
    const leagueEloB = inferLeagueBaselineElo(dataB.league.label);
    const leagueShift = (leagueEloA - leagueEloB) / 760;
    const baseMu = (modelA.mu + modelB.mu) / 2 - 0.04;
    const hfa = ((modelA.homeAdvantage + modelB.homeAdvantage) / 2) * 0.85;

    let logLamA = baseMu + ratingA.attack - ratingB.defense + leagueShift * 0.5;
    let logLamB = baseMu + ratingB.attack - ratingA.defense - leagueShift * 0.5;
    if (input.homeTeam === "team_a") logLamA += hfa;
    else if (input.homeTeam === "team_b") logLamB += hfa;
    else {
      logLamA += hfa * 0.45;
      logLamB += hfa * 0.45;
    }

    outcome = dixonColesOutcome(Math.exp(logLamA), Math.exp(logLamB), { rho: -0.13, decimals: 1 });
    restDaysA = ratingA.lastMatchMs && kickoffMs > ratingA.lastMatchMs ? Math.round((kickoffMs - ratingA.lastMatchMs) / 86_400_000) : null;
    restDaysB = ratingB.lastMatchMs && kickoffMs > ratingB.lastMatchMs ? Math.round((kickoffMs - ratingB.lastMatchMs) / 86_400_000) : null;
    sourcesUsed = Array.from(new Set([...dataA.sources, ...dataB.sources]));
    recentA = recentFiveForTeam(dataA.matches, keyA);
    recentB = recentFiveForTeam(dataB.matches, keyB);
    const rA = computeRank(modelA, keyA);
    const rB = computeRank(modelB, keyB);
    rankTextA = rA ? `${dataA.league.label.split(" / ")[0]}模型第 ${rA.rank}/${rA.total}` : "";
    rankTextB = rB ? `${dataB.league.label.split(" / ")[0]}模型第 ${rB.rank}/${rB.total}` : "";
    fittedModelSummary = `跨联赛双 MLE 拟合（${dataA.league.label.split(" / ")[0]} ${modelA.matchCount} 场 + ${dataB.league.label.split(" / ")[0]} ${modelB.matchCount} 场，含 ${modelA.xgMatchCount + modelB.xgMatchCount} 场真实 xG）+ 联赛等级 Elo 桥接`;
  }

  const sortedProbs = [outcome.probabilities.teamA, outcome.probabilities.draw, outcome.probabilities.teamB].sort((x, y) => y - x);
  const confidence = Math.min(84, Math.max(58, Math.round(58 + (sortedProbs[0] - sortedProbs[1]) * 0.52)));
  const leader = outcome.probabilities.teamA > outcome.probabilities.teamB + 4
    ? input.teamA
    : outcome.probabilities.teamB > outcome.probabilities.teamA + 4
      ? input.teamB
      : "双方接近";

  const prediction: StructuredPrediction = {
    probabilities: outcome.probabilities,
    likelyScores: outcome.topScores.map((s) => s.score),
    confidence,
    summary: `零 AI 成本真实赛果量化（Dixon-Coles 极大似然拟合）：${leader}占优。${input.teamA} 预期进球 λ=${outcome.lambdaA} vs ${input.teamB} λ=${outcome.lambdaB}，大 2.5 球 ${outcome.over25}%，双方均有进球 ${outcome.btts}%。模型基于真实已完赛比分与 xG 联合优化全联赛攻防实力，自动剥离赛程强弱差异。`,
    factors: [
      {
        title: "全联赛联合 MLE 攻防实力（已剥离对手强弱）",
        direction: ratingA.overall > ratingB.overall + 0.08 ? "team_a" : ratingB.overall > ratingA.overall + 0.08 ? "team_b" : "neutral",
        evidence: [
          `${input.teamA}：进攻 α=${formatAttackDefense(ratingA.attack)} / 防守 β=${formatAttackDefense(ratingA.defense)}（${rankTextA}，${ratingA.matches} 场进 ${ratingA.goalsFor} 失 ${ratingA.goalsAgainst}${ratingA.xgMatches > 0 ? `，xG ${ratingA.xgFor} / xGA ${ratingA.xgAgainst}` : ""}）`,
          `${input.teamB}：进攻 α=${formatAttackDefense(ratingB.attack)} / 防守 β=${formatAttackDefense(ratingB.defense)}（${rankTextB}，${ratingB.matches} 场进 ${ratingB.goalsFor} 失 ${ratingB.goalsAgainst}${ratingB.xgMatches > 0 ? `，xG ${ratingB.xgFor} / xGA ${ratingB.xgAgainst}` : ""}）`
        ]
      },
      {
        title: "主客场与低比分相关性（Dixon-Coles 泊松矩阵）",
        direction: input.homeTeam === "team_a" ? "team_a" : input.homeTeam === "team_b" ? "team_b" : "neutral",
        evidence: [
          `场地：${input.homeTeam === "team_a" ? `${input.teamA} 主场` : input.homeTeam === "team_b" ? `${input.teamB} 主场` : "中立场"}；Top-3 比分：${outcome.topScores.map((s) => `${s.score} (${s.probability}%)`).join("、")}`,
          fittedModelSummary
        ]
      },
      {
        title: "真实体能间隔与交锋记录",
        direction: restDaysA !== null && restDaysB !== null && Math.abs(restDaysA - restDaysB) >= 2
          ? (restDaysA > restDaysB ? "team_a" : "team_b")
          : "neutral",
        evidence: [
          `距上一场完赛间隔：${input.teamA} ${restDaysA !== null ? `${restDaysA} 天` : "未知"} vs ${input.teamB} ${restDaysB !== null ? `${restDaysB} 天` : "未知"}`,
          h2hLines.length > 0 ? `近期同赛季交锋：${h2hLines.join("；")}` : "本赛季当前数据集内暂无同场交锋样本。"
        ]
      }
    ],
    playerMatchups: [],
    tacticalChains: [
      {
        pattern: `${input.teamA} 近期真实 5 场走势`,
        effect: recentA.join(" ｜ ") || "暂无记录",
        evidence: sourcesUsed.slice(0, 3)
      },
      {
        pattern: `${input.teamB} 近期真实 5 场走势`,
        effect: recentB.join(" ｜ ") || "暂无记录",
        evidence: sourcesUsed.slice(0, 3)
      }
    ],
    uncertainties: [
      "当前为零 AI 成本纯量化预测（未调用 DeepSeek/OpenAI），结果严格来自真实已完赛比分与 xG 极大似然拟合。",
      "未包含临场首发名单、赛前突发伤停、天气及杯赛战意轮换——如需结合这些临场定性情报，请以本概率为基准人工复核或按需调用 AI。"
    ]
  };

  let workflow = baseWorkflowSteps();
  workflow = markComplete(workflow, "validate-input", "输入与安全规则已通过。");
  workflow = markComplete(workflow, "billing-authorized", "零 AI 成本免费真实赛果模式：固定 ¥0.00，无扣费。");
  workflow = markComplete(workflow, "team-resolution", `已在真实联赛数据库中匹配两队：${ratingA.teamName}（${ratingA.matches}场）、${ratingB.teamName}（${ratingB.matches}场）。`);
  workflow = markComplete(workflow, "football-data", `已拉取免费真实完赛与 xG 数据（${sourcesUsed.join("、")}）。`);
  workflow = markWorkflowStep(workflow, "player-matchups", "skipped", "免费量化引擎聚焦全队真实赛果与 xG，不含单场球员级临场伤停。");
  workflow = markComplete(workflow, "tactical-coach", `已完成全联赛攻防实力分解与体能间隔计算（${rankTextA} vs ${rankTextB}）。`);
  workflow = markWorkflowStep(workflow, "public-research", "skipped", "未使用社媒主观文本。");
  workflow = markComplete(workflow, "source-verification", fittedModelSummary);
  workflow = markComplete(workflow, "prediction", "已完成 Dixon-Coles 极大似然（MLE）泊松概率矩阵计算。");
  workflow = markWorkflowStep(workflow, "settlement", "skipped", "零 AI 成本量化预测无费用结算。");

  const cost = estimateCost(input);
  const provenance: PredictionResponse["provenance"] = {
    fixture: input.fixtureProvider === "mock-offline" ? "mock" : input.fixtureId ? "live" : "manual",
    analysis: "free-quant-mle",
    rosters: "missing",
    billing: "free-quant"
  };

  const report = `# ${input.teamA} vs ${input.teamB} 零成本真实赛果量化报告（Dixon-Coles MLE）

> 数据与模型：${fittedModelSummary}。**本次费用 ¥0.00（未调用大模型）**。

## 胜平负与进球概率
- **${input.teamA}**：${outcome.probabilities.teamA}%
- **平局**：${outcome.probabilities.draw}%
- **${input.teamB}**：${outcome.probabilities.teamB}%
- **预期进球（MLE λ）**：${input.teamA} ${outcome.lambdaA} vs ${input.teamB} ${outcome.lambdaB}
- **最可能比分（Top 3）**：${outcome.topScores.map((s) => `${s.score} (${s.probability}%)`).join("、")}
- **进球参考**：大 2.5 球 **${outcome.over25}%** ｜ 双方均有进球 **${outcome.btts}%**
- **模型置信度**：${confidence}%

## 全联赛联合拟合攻防实力（已剥离对手强弱）
- **${input.teamA}**（${rankTextA}）：进攻 α=${formatAttackDefense(ratingA.attack)}，防守 β=${formatAttackDefense(ratingA.defense)}｜真实 ${ratingA.matches} 场进 ${ratingA.goalsFor} 失 ${ratingA.goalsAgainst}${ratingA.xgMatches > 0 ? `（xG ${ratingA.xgFor} / xGA ${ratingA.xgAgainst}）` : ""}｜休 ${restDaysA ?? "?"} 天
- **${input.teamB}**（${rankTextB}）：进攻 α=${formatAttackDefense(ratingB.attack)}，防守 β=${formatAttackDefense(ratingB.defense)}｜真实 ${ratingB.matches} 场进 ${ratingB.goalsFor} 失 ${ratingB.goalsAgainst}${ratingB.xgMatches > 0 ? `（xG ${ratingB.xgFor} / xGA ${ratingB.xgAgainst}）` : ""}｜休 ${restDaysB ?? "?"} 天

## 近期真实战绩（含真实 xG）
### ${input.teamA}
${recentA.map((line) => `- ${line}`).join("\n") || "- 暂无近期样本"}

### ${input.teamB}
${recentB.map((line) => `- ${line}`).join("\n") || "- 暂无近期样本"}

${h2hLines.length > 0 ? `## 近期交锋\n${h2hLines.map((line) => `- ${line}`).join("\n")}\n` : ""}
## 风险提示与使用建议
${prediction.uncertainties.map((item) => `- ${item}`).join("\n")}

## 真实数据源
${sourcesUsed.map((src) => `- ${src}`).join("\n")}

${DISCLAIMER}`;

  return {
    jobId: randomUUID(),
    providerMode: "mock",
    billingMode: input.billingMode,
    cost,
    workflow,
    prediction,
    provenance,
    report,
    model: "dixon-coles-mle-xg-v1",
    generatedAt: new Date().toISOString()
  };
}
