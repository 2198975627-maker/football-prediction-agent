import {
  detectCompetitionFormat,
  dixonColesOutcome,
  type CompetitionFormat,
  type DixonColesOutcome
} from "./dixon-coles.ts";

export type HistoricalMatchRecord = {
  date: string;
  homeTeam: string;
  awayTeam: string;
  homeGoals: number;
  awayGoals: number;
  homeXg?: number | null;
  awayXg?: number | null;
  homeShots?: number | null;
  awayShots?: number | null;
  homeShotsOnTarget?: number | null;
  awayShotsOnTarget?: number | null;
  source?: string;
};

export type MleTeamRating = {
  teamKey: string;
  teamName: string;
  attack: number;
  defense: number;
  overall: number;
  matches: number;
  xgMatches: number;
  goalsFor: number;
  goalsAgainst: number;
  xgFor: number;
  xgAgainst: number;
  points: number;
  lastMatchMs: number | null;
};

export type FittedDixonColesMle = {
  mu: number;
  homeAdvantage: number;
  rho: number;
  iterations: number;
  matchCount: number;
  xgMatchCount: number;
  referenceDateMs: number;
  teams: Map<string, MleTeamRating>;
};

export type FitMleOptions = {
  referenceDateMs?: number;
  decayHalfLifeDays?: number;
  ridgeLambda?: number;
  homePriorWeight?: number;
  homePriorValue?: number;
  xgWeight?: number;
  maxIterations?: number;
  tolerance?: number;
  canonicalize?: (name: string) => string;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function roundTo(value: number, digits = 3) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function defaultTeamKey(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ac|afc|bc|ssc|as|ss|ud|cd|rcd|sd|sv|vfb|tsg|rb|fsv|bsc|sg|ogc|olympique|de|club|athletic|real|sporting)\b/g, " ")
    .replace(/[^a-z0-9\u3400-\u9fff]+/g, "")
    .trim() || name.trim().toLowerCase();
}

function tauFactor(i: number, j: number, lambdaH: number, lambdaA: number, rho: number) {
  if (i === 0 && j === 0) return 1 - lambdaH * lambdaA * rho;
  if (i === 0 && j === 1) return 1 + lambdaH * rho;
  if (i === 1 && j === 0) return 1 + lambdaA * rho;
  if (i === 1 && j === 1) return 1 - rho;
  return 1;
}

/**
 * Joint L2-regularized Dixon-Coles Maximum Likelihood Estimator (MLE)
 * with exponential time decay and optional xG hybrid Poisson target.
 *
 * Jointly solves for all teams' attack (alpha) and defense (beta) parameters across the
 * full league match graph, automatically adjusting for Strength of Schedule (SOS).
 */
export function fitDixonColesMle(
  matches: HistoricalMatchRecord[],
  options: FitMleOptions = {}
): FittedDixonColesMle {
  const canonicalize = options.canonicalize ?? defaultTeamKey;
  const decayHalfLifeDays = options.decayHalfLifeDays ?? 120;
  const ridgeLambda = options.ridgeLambda ?? 1.8;
  const homePriorWeight = options.homePriorWeight ?? 4.0;
  const homePriorValue = options.homePriorValue ?? 0.22;
  const xgWeight = clamp(options.xgWeight ?? 0.58, 0, 1);
  const maxIterations = options.maxIterations ?? 45;
  const tolerance = options.tolerance ?? 1e-5;

  const parsedDates = matches.map((m) => Date.parse(m.date)).filter(Number.isFinite);
  const referenceDateMs = options.referenceDateMs
    ?? (parsedDates.length ? Math.max(...parsedDates) + 86_400_000 : Date.now());

  const teamNames = new Map<string, string>();
  const teamIndex = new Map<string, number>();
  const teamKeys: string[] = [];

  const ensureTeam = (rawName: string) => {
    const key = canonicalize(rawName);
    let idx = teamIndex.get(key);
    if (idx === undefined) {
      idx = teamKeys.length;
      teamKeys.push(key);
      teamIndex.set(key, idx);
      teamNames.set(key, rawName.trim());
    }
    return idx;
  };

  type EncodedMatch = {
    h: number;
    a: number;
    yH: number;
    yA: number;
    gH: number;
    gA: number;
    w: number;
    hasXg: boolean;
    xgH: number;
    xgA: number;
    ms: number;
  };

  const encoded: EncodedMatch[] = [];
  let xgMatchCount = 0;

  for (let i = 0; i < matches.length; i += 1) {
    const m = matches[i];
    if (!Number.isFinite(m.homeGoals) || !Number.isFinite(m.awayGoals)) continue;
    if (!m.homeTeam?.trim() || !m.awayTeam?.trim()) continue;
    const ms = Date.parse(m.date);
    if (Number.isFinite(ms) && ms > referenceDateMs) continue;

    const h = ensureTeam(m.homeTeam);
    const a = ensureTeam(m.awayTeam);
    if (h === a) continue;

    const daysAgo = Number.isFinite(ms)
      ? clamp((referenceDateMs - ms) / 86_400_000, 0.5, 730)
      : Math.max(1, (matches.length - i) * 3);
    const w = Math.exp((-Math.LN2 * daysAgo) / decayHalfLifeDays);

    const hasXg = typeof m.homeXg === "number" && Number.isFinite(m.homeXg) && m.homeXg >= 0
      && typeof m.awayXg === "number" && Number.isFinite(m.awayXg) && m.awayXg >= 0;
    if (hasXg) xgMatchCount += 1;

    const yH = hasXg ? (1 - xgWeight) * m.homeGoals + xgWeight * (m.homeXg as number) : m.homeGoals;
    const yA = hasXg ? (1 - xgWeight) * m.awayGoals + xgWeight * (m.awayXg as number) : m.awayGoals;

    encoded.push({
      h,
      a,
      yH: Math.max(0, yH),
      yA: Math.max(0, yA),
      gH: Math.max(0, Math.round(m.homeGoals)),
      gA: Math.max(0, Math.round(m.awayGoals)),
      w,
      hasXg,
      xgH: hasXg ? (m.homeXg as number) : 0,
      xgA: hasXg ? (m.awayXg as number) : 0,
      ms: Number.isFinite(ms) ? ms : 0
    });
  }

  const nTeams = teamKeys.length;
  const alpha = new Float64Array(nTeams);
  const beta = new Float64Array(nTeams);

  if (encoded.length === 0 || nTeams < 2) {
    return {
      mu: Math.log(1.32),
      homeAdvantage: homePriorValue,
      rho: -0.11,
      iterations: 0,
      matchCount: 0,
      xgMatchCount: 0,
      referenceDateMs,
      teams: new Map()
    };
  }

  // Initialize mu from weighted mean away goals
  let sumWeight = 0;
  let sumAwayTarget = 0;
  for (const m of encoded) {
    sumWeight += m.w;
    sumAwayTarget += m.w * m.yA;
  }
  let mu = Math.log(clamp(sumAwayTarget / Math.max(1e-6, sumWeight), 0.7, 2.2));
  let gamma = homePriorValue;

  const gradA = new Float64Array(nTeams);
  const hessA = new Float64Array(nTeams);
  const gradB = new Float64Array(nTeams);
  const hessB = new Float64Array(nTeams);

  let iterations = 0;
  for (let iter = 0; iter < maxIterations; iter += 1) {
    iterations = iter + 1;
    let maxStep = 0;

    // 1. Update global mu and homeAdvantage gamma
    let gMu = 0;
    let hMu = 0;
    let gGamma = -homePriorWeight * (gamma - homePriorValue);
    let hGamma = homePriorWeight;

    for (const m of encoded) {
      const lamH = Math.exp(clamp(mu + gamma + alpha[m.h] - beta[m.a], -2.5, 2.5));
      const lamA = Math.exp(clamp(mu + alpha[m.a] - beta[m.h], -2.5, 2.5));
      gMu += m.w * ((m.yH - lamH) + (m.yA - lamA));
      hMu += m.w * (lamH + lamA);
      gGamma += m.w * (m.yH - lamH);
      hGamma += m.w * lamH;
    }

    const stepMu = clamp(gMu / Math.max(1e-6, hMu), -0.35, 0.35);
    const stepGamma = clamp(gGamma / Math.max(1e-6, hGamma), -0.3, 0.3);
    mu = clamp(mu + stepMu, -0.8, 1.1);
    gamma = clamp(gamma + stepGamma, -0.05, 0.55);
    maxStep = Math.max(maxStep, Math.abs(stepMu), Math.abs(stepGamma));

    // 2. Simultaneous Newton-Raphson update for attack alpha_i
    gradA.fill(0);
    hessA.fill(ridgeLambda);
    for (const m of encoded) {
      const lamH = Math.exp(clamp(mu + gamma + alpha[m.h] - beta[m.a], -2.5, 2.5));
      const lamA = Math.exp(clamp(mu + alpha[m.a] - beta[m.h], -2.5, 2.5));
      gradA[m.h] += m.w * (m.yH - lamH);
      hessA[m.h] += m.w * lamH;
      gradA[m.a] += m.w * (m.yA - lamA);
      hessA[m.a] += m.w * lamA;
    }
    let alphaMean = 0;
    for (let i = 0; i < nTeams; i += 1) {
      const g = gradA[i] - ridgeLambda * alpha[i];
      const step = clamp(g / Math.max(1e-6, hessA[i]), -0.45, 0.45);
      alpha[i] = clamp(alpha[i] + step, -1.6, 1.6);
      alphaMean += alpha[i];
      maxStep = Math.max(maxStep, Math.abs(step));
    }
    alphaMean /= nTeams;
    for (let i = 0; i < nTeams; i += 1) alpha[i] -= alphaMean;

    // 3. Simultaneous Newton-Raphson update for defense beta_i (higher beta = fewer goals conceded)
    gradB.fill(0);
    hessB.fill(ridgeLambda);
    for (const m of encoded) {
      const lamH = Math.exp(clamp(mu + gamma + alpha[m.h] - beta[m.a], -2.5, 2.5));
      const lamA = Math.exp(clamp(mu + alpha[m.a] - beta[m.h], -2.5, 2.5));
      // d/d(beta_a) of [yH * (-beta_a) - lamH] = -(yH - lamH)
      gradB[m.a] -= m.w * (m.yH - lamH);
      hessB[m.a] += m.w * lamH;
      gradB[m.h] -= m.w * (m.yA - lamA);
      hessB[m.h] += m.w * lamA;
    }
    let betaMean = 0;
    for (let i = 0; i < nTeams; i += 1) {
      const g = gradB[i] - ridgeLambda * beta[i];
      const step = clamp(g / Math.max(1e-6, hessB[i]), -0.45, 0.45);
      beta[i] = clamp(beta[i] + step, -1.6, 1.6);
      betaMean += beta[i];
      maxStep = Math.max(maxStep, Math.abs(step));
    }
    betaMean /= nTeams;
    for (let i = 0; i < nTeams; i += 1) beta[i] -= betaMean;

    if (maxStep < tolerance) break;
  }

  // Stage 2: Profile log-likelihood for Dixon-Coles low-score correlation rho
  let bestRho = -0.11;
  let bestRhoLl = -Infinity;
  for (let r = -18; r <= 2; r += 1) {
    const candidateRho = r / 100;
    let ll = -14 * ((candidateRho + 0.11) ** 2); // gentle Bayesian shrinkage toward -0.11
    let valid = true;
    for (const m of encoded) {
      if (m.gH > 1 || m.gA > 1) continue;
      const lamH = Math.exp(clamp(mu + gamma + alpha[m.h] - beta[m.a], -2.5, 2.5));
      const lamA = Math.exp(clamp(mu + alpha[m.a] - beta[m.h], -2.5, 2.5));
      const t = tauFactor(m.gH, m.gA, lamH, lamA, candidateRho);
      if (t <= 0.05) {
        valid = false;
        break;
      }
      ll += m.w * Math.log(t);
    }
    if (valid && ll > bestRhoLl) {
      bestRhoLl = ll;
      bestRho = candidateRho;
    }
  }

  // Aggregate factual per-team summaries
  const stats = Array.from({ length: nTeams }, (_, i) => ({
    teamKey: teamKeys[i],
    teamName: teamNames.get(teamKeys[i]) ?? teamKeys[i],
    attack: roundTo(alpha[i], 4),
    defense: roundTo(beta[i], 4),
    overall: roundTo(alpha[i] + beta[i], 4),
    matches: 0,
    xgMatches: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    xgFor: 0,
    xgAgainst: 0,
    points: 0,
    lastMatchMs: null as number | null
  }));

  for (const m of encoded) {
    const homeStat = stats[m.h];
    const awayStat = stats[m.a];
    homeStat.matches += 1;
    awayStat.matches += 1;
    homeStat.goalsFor += m.gH;
    homeStat.goalsAgainst += m.gA;
    awayStat.goalsFor += m.gA;
    awayStat.goalsAgainst += m.gH;
    if (m.hasXg) {
      homeStat.xgMatches += 1;
      awayStat.xgMatches += 1;
      homeStat.xgFor += m.xgH;
      homeStat.xgAgainst += m.xgA;
      awayStat.xgFor += m.xgA;
      awayStat.xgAgainst += m.xgH;
    }
    if (m.gH > m.gA) homeStat.points += 3;
    else if (m.gH < m.gA) awayStat.points += 3;
    else {
      homeStat.points += 1;
      awayStat.points += 1;
    }
    if (m.ms > 0) {
      homeStat.lastMatchMs = homeStat.lastMatchMs === null ? m.ms : Math.max(homeStat.lastMatchMs, m.ms);
      awayStat.lastMatchMs = awayStat.lastMatchMs === null ? m.ms : Math.max(awayStat.lastMatchMs, m.ms);
    }
  }

  const teamsMap = new Map<string, MleTeamRating>();
  for (const s of stats) {
    s.xgFor = roundTo(s.xgFor, 2);
    s.xgAgainst = roundTo(s.xgAgainst, 2);
    teamsMap.set(s.teamKey, s);
  }

  return {
    mu: roundTo(mu, 4),
    homeAdvantage: roundTo(gamma, 4),
    rho: roundTo(bestRho, 3),
    iterations,
    matchCount: encoded.length,
    xgMatchCount,
    referenceDateMs,
    teams: teamsMap
  };
}

export type MleMatchPrediction = {
  outcome: DixonColesOutcome;
  teamA: MleTeamRating | null;
  teamB: MleTeamRating | null;
  competitionFormat: CompetitionFormat;
  restDaysA: number | null;
  restDaysB: number | null;
};

/**
 * Predicts a match from a fitted Dixon-Coles MLE model, supporting home/away/neutral venues,
 * competition format calibration, and optional rest-day fatigue adjustment.
 */
export function predictWithDixonColesMle(
  model: FittedDixonColesMle,
  input: {
    teamA: string;
    teamB: string;
    homeTeam: "team_a" | "team_b" | "neutral";
    competition?: string;
    matchDateMs?: number;
    decimals?: number;
    canonicalize?: (name: string) => string;
  }
): MleMatchPrediction {
  const canonicalize = input.canonicalize ?? defaultTeamKey;
  const format = detectCompetitionFormat(input.competition);
  const keyA = canonicalize(input.teamA);
  const keyB = canonicalize(input.teamB);
  const ratingA = model.teams.get(keyA) ?? null;
  const ratingB = model.teams.get(keyB) ?? null;

  const alphaA = ratingA?.attack ?? 0;
  const betaA = ratingA?.defense ?? 0;
  const alphaB = ratingB?.attack ?? 0;
  const betaB = ratingB?.defense ?? 0;

  const venueScale = format === "friendly" ? 0.55 : format === "knockout" ? 0.8 : 1.0;
  const effectiveGamma = model.homeAdvantage * venueScale;
  const tempoShift = format === "knockout" ? -0.05 : 0;

  let logLambdaA = model.mu + tempoShift + alphaA - betaB;
  let logLambdaB = model.mu + tempoShift + alphaB - betaA;

  if (input.homeTeam === "team_a") {
    logLambdaA += effectiveGamma;
  } else if (input.homeTeam === "team_b") {
    logLambdaB += effectiveGamma;
  } else {
    // Neutral venue sits halfway between home and away baseline
    logLambdaA += effectiveGamma * 0.45;
    logLambdaB += effectiveGamma * 0.45;
  }

  // Real rest-day fatigue differential (bounded)
  const kickoffMs = input.matchDateMs ?? model.referenceDateMs;
  const restDaysA = ratingA?.lastMatchMs && kickoffMs > ratingA.lastMatchMs
    ? Math.round(clamp((kickoffMs - ratingA.lastMatchMs) / 86_400_000, 1, 30))
    : null;
  const restDaysB = ratingB?.lastMatchMs && kickoffMs > ratingB.lastMatchMs
    ? Math.round(clamp((kickoffMs - ratingB.lastMatchMs) / 86_400_000, 1, 30))
    : null;

  if (restDaysA !== null && restDaysB !== null) {
    const restGap = clamp(restDaysA - restDaysB, -4, 4);
    if (Math.abs(restGap) >= 2) {
      logLambdaA += restGap * 0.012;
      logLambdaB -= restGap * 0.012;
    }
  }

  const lambdaA = Math.exp(clamp(logLambdaA, -1.4, 1.55));
  const lambdaB = Math.exp(clamp(logLambdaB, -1.4, 1.55));
  const rho = format === "knockout" ? Math.min(model.rho, -0.13) : model.rho;

  return {
    outcome: dixonColesOutcome(lambdaA, lambdaB, { rho, decimals: input.decimals ?? 1 }),
    teamA: ratingA,
    teamB: ratingB,
    competitionFormat: format,
    restDaysA,
    restDaysB
  };
}
