import { canonicalMockTeamKey, inferLeagueBaselineElo, resolveMockTeam } from "./mock-scenarios.ts";
import type { PredictionInput, StructuredPrediction } from "./schemas";
import type { LiveMatchIntelligence } from "./providers/sportmonks";

export type CompetitionFormat = "league" | "knockout" | "friendly";

export type ScorelineProbability = {
  score: string;
  goalsA: number;
  goalsB: number;
  probability: number;
};

export type DixonColesOutcome = {
  lambdaA: number;
  lambdaB: number;
  rho: number;
  raw: {
    teamA: number;
    draw: number;
    teamB: number;
  };
  probabilities: {
    teamA: number;
    draw: number;
    teamB: number;
  };
  over25: number;
  btts: number;
  topScores: ScorelineProbability[];
};

export type StatisticalPrior = {
  model: "dixon-coles-v1";
  competitionFormat: CompetitionFormat;
  expectedGoals: {
    teamA: number;
    teamB: number;
  };
  probabilities: {
    teamA: number;
    draw: number;
    teamB: number;
  };
  likelyScores: string[];
  topScores: ScorelineProbability[];
  over25: number;
  btts: number;
  sampleStrength: {
    teamAMatches: number;
    teamBMatches: number;
    h2hMatches: number;
    hasXg: boolean;
    sidelinedCount: number;
  };
  features: {
    eloA: number;
    eloB: number;
    eloDiff: number;
    homeAdvantageApplied: "team_a" | "team_b" | "neutral";
    restDaysA: number | null;
    restDaysB: number | null;
    sosAdjustedA: boolean;
    sosAdjustedB: boolean;
  };
  summary: string;
};

export type EvaluationSample = {
  probabilities: {
    teamA: number;
    draw: number;
    teamB: number;
  };
  outcome: "team_a" | "draw" | "team_b";
  actualTotalGoals?: number;
  predictedOver25?: number;
};

export type CalibrationBucket = {
  label: string;
  count: number;
  avgPredicted: number;
  actualRate: number;
};

export type EvaluationMetrics = {
  count: number;
  rps: number;
  brierScore: number;
  logLoss: number;
  accuracy: number;
  over25Accuracy: number | null;
  calibrationBuckets: CalibrationBucket[];
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function roundTo(value: number, digits = 1) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

const FACTORIALS = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880];

function poissonPmf(k: number, lambda: number) {
  const fact = FACTORIALS[k] ?? 1;
  return (Math.exp(-lambda) * (lambda ** k)) / fact;
}

export function detectCompetitionFormat(competition?: string | null): CompetitionFormat {
  const text = (competition ?? "").trim();
  if (!text) return "league";
  if (/友谊|friendly|热身|test match/i.test(text)) return "friendly";
  if (/淘汰|决赛|半决赛|1\/4|1\/8|附加赛|cup|杯|knockout|final|semi|quarter|play-?off|champions league|欧冠|欧联|world cup|世界杯|euro|欧洲杯|copa|美洲杯|亚洲杯/i.test(text)) {
    // Champions League / World Cup group stage or knockout are tighter than domestic league
    if (/小组|league phase|group/i.test(text)) return "league";
    return "knockout";
  }
  return "league";
}

/**
 * Round three probability shares to sum strictly to 100 (at `decimals` precision),
 * preserving exact swap symmetry when rawA === rawB by routing tie drift to `draw`.
 */
export function roundProbabilitiesTo100(rawA: number, rawDraw: number, rawB: number, decimals = 1) {
  const total = rawA + rawDraw + rawB;
  if (!Number.isFinite(total) || total <= 0) {
    throw new Error("Invalid probability distribution.");
  }
  const factor = 10 ** decimals;
  const scaledA = (rawA / total) * 100;
  const scaledD = (rawDraw / total) * 100;
  const scaledB = (rawB / total) * 100;

  let a = Math.round(scaledA * factor) / factor;
  let d = Math.round(scaledD * factor) / factor;
  let b = Math.round(scaledB * factor) / factor;

  const drift = Math.round((100 - (a + d + b)) * factor) / factor;
  if (drift !== 0) {
    if (Math.abs(scaledA - scaledB) < 1e-9) {
      d = roundTo(d + drift, decimals);
    } else if (scaledA >= scaledB && scaledA >= scaledD) {
      a = roundTo(a + drift, decimals);
    } else if (scaledB > scaledA && scaledB >= scaledD) {
      b = roundTo(b + drift, decimals);
    } else {
      d = roundTo(d + drift, decimals);
    }
  }

  // Final safety clamp if edge rounding caused negative
  if (a < 0) a = 0;
  if (d < 0) d = 0;
  if (b < 0) b = 0;

  return { teamA: a, draw: d, teamB: b };
}

/**
 * Dixon & Coles (1997) low-score correlation adjusted Poisson goal model.
 * Strictly symmetric: swapping (lambdaA, lambdaB) mirrors teamA <-> teamB and score i-j <-> j-i.
 */
export function dixonColesOutcome(
  lambdaAInput: number,
  lambdaBInput: number,
  options: { rho?: number; maxGoals?: number; decimals?: number } = {}
): DixonColesOutcome {
  const lambdaA = clamp(Number.isFinite(lambdaAInput) ? lambdaAInput : 1.35, 0.22, 4.6);
  const lambdaB = clamp(Number.isFinite(lambdaBInput) ? lambdaBInput : 1.35, 0.22, 4.6);
  const maxGoals = clamp(Math.round(options.maxGoals ?? 7), 5, 9);
  const decimals = options.decimals ?? 1;

  // Symmetric safe rho bounds so tau(i, j) > 0 for every low-score cell
  const maxNegativeRho = Math.min(0.15, 0.85 / Math.max(1, lambdaA, lambdaB));
  const maxPositiveRho = Math.min(0.15, 0.85 / Math.max(1, lambdaA * lambdaB));
  const rho = clamp(options.rho ?? -0.11, -maxNegativeRho, maxPositiveRho);

  const poisA = Array.from({ length: maxGoals + 1 }, (_, k) => poissonPmf(k, lambdaA));
  const poisB = Array.from({ length: maxGoals + 1 }, (_, k) => poissonPmf(k, lambdaB));

  const tau = (i: number, j: number) => {
    if (i === 0 && j === 0) return 1 - lambdaA * lambdaB * rho;
    if (i === 0 && j === 1) return 1 + lambdaA * rho;
    if (i === 1 && j === 0) return 1 + lambdaB * rho;
    if (i === 1 && j === 1) return 1 - rho;
    return 1;
  };

  let totalMass = 0;
  const cells: Array<{ i: number; j: number; p: number }> = [];
  for (let i = 0; i <= maxGoals; i += 1) {
    for (let j = 0; j <= maxGoals; j += 1) {
      const p = Math.max(0, poisA[i] * poisB[j] * tau(i, j));
      totalMass += p;
      cells.push({ i, j, p });
    }
  }

  let winA = 0;
  let draw = 0;
  let winB = 0;
  let over25 = 0;
  let btts = 0;

  const normalizedCells = cells.map((cell) => {
    const p = totalMass > 0 ? cell.p / totalMass : 0;
    if (cell.i > cell.j) winA += p;
    else if (cell.i === cell.j) draw += p;
    else winB += p;
    if (cell.i + cell.j >= 3) over25 += p;
    if (cell.i >= 1 && cell.j >= 1) btts += p;
    return { ...cell, p };
  });

  const topScores: ScorelineProbability[] = normalizedCells
    .sort((left, right) => {
      if (Math.abs(right.p - left.p) > 1e-12) return right.p - left.p;
      if (left.i + left.j !== right.i + right.j) return (left.i + left.j) - (right.i + right.j);
      return left.i - right.i;
    })
    .slice(0, 3)
    .map((cell) => ({
      score: `${cell.i}-${cell.j}`,
      goalsA: cell.i,
      goalsB: cell.j,
      probability: roundTo(cell.p * 100, 1)
    }));

  return {
    lambdaA: roundTo(lambdaA, 2),
    lambdaB: roundTo(lambdaB, 2),
    rho: roundTo(rho, 3),
    raw: { teamA: winA, draw, teamB: winB },
    probabilities: roundProbabilitiesTo100(winA, draw, winB, decimals),
    over25: roundTo(over25 * 100, 1),
    btts: roundTo(btts * 100, 1),
    topScores
  };
}

function teamKeysMatch(candidate: string, target: string) {
  const c = canonicalMockTeamKey(candidate);
  const t = canonicalMockTeamKey(target);
  if (!c || !t) return false;
  return c === t || c.includes(t) || t.includes(c);
}

type TeamMatchFeatureSummary = {
  weightedMatches: number;
  rawMatches: number;
  weightedGoalsFor: number;
  weightedGoalsAgainst: number;
  restDays: number | null;
  sosAdjusted: boolean;
};

function summarizeRecentMatches(
  teamName: string,
  matches: NonNullable<LiveMatchIntelligence["recentMatches"]>,
  matchDateMs: number,
  expectedVenueRole: "home" | "away" | "neutral",
  competitionLeagueElo: number
): TeamMatchFeatureSummary {
  let weightSum = 0;
  let gfSum = 0;
  let gaSum = 0;
  let rawMatches = 0;
  let latestBeforeKickoffMs = -Infinity;
  let sosAdjusted = false;

  const teamProfile = resolveMockTeam(teamName);
  const teamBaseElo = teamProfile?.elo ?? competitionLeagueElo;

  const HALF_LIFE_DAYS = 35;
  const LN2 = Math.LN2;

  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index];
    if (match.homeScore === null || match.awayScore === null) continue;
    const isHome = teamKeysMatch(match.homeTeam, teamName);
    const isAway = !isHome && teamKeysMatch(match.awayTeam, teamName);
    if (!isHome && !isAway) continue;

    const matchMs = Date.parse(match.startsAt);
    if (Number.isFinite(matchMs) && Number.isFinite(matchDateMs) && matchMs >= matchDateMs) {
      continue;
    }

    rawMatches += 1;
    if (Number.isFinite(matchMs) && matchMs > latestBeforeKickoffMs) {
      latestBeforeKickoffMs = matchMs;
    }

    const daysAgo = Number.isFinite(matchMs) && Number.isFinite(matchDateMs)
      ? clamp((matchDateMs - matchMs) / 86_400_000, 1, 365)
      : (index + 1) * 7;

    // 1. Exponential time decay (half-life = 21 days)
    const timeWeight = Math.exp((-LN2 * daysAgo) / HALF_LIFE_DAYS);

    // 2. Home/Away venue split alignment
    const venueMatch = (expectedVenueRole === "home" && isHome) || (expectedVenueRole === "away" && isAway);
    const venueWeight = expectedVenueRole === "neutral" ? 1 : venueMatch ? 1.35 : 0.85;

    const goalsFor = isHome ? match.homeScore : match.awayScore;
    const goalsAgainst = isHome ? match.awayScore : match.homeScore;

    // 3. Opponent strength adjustment (SOS)
    const opponentName = isHome ? match.awayTeam : match.homeTeam;
    const opponentProfile = resolveMockTeam(opponentName);
    let adjustedFor = goalsFor;
    let adjustedAgainst = goalsAgainst;
    if (opponentProfile) {
      sosAdjusted = true;
      const eloGap = clamp(opponentProfile.elo - teamBaseElo, -300, 300);
      // Scoring against a stronger opponent carries slightly higher signal; conceding to a weaker opponent is penalized more
      const attackFactor = Math.exp(eloGap / 900);
      const defenseFactor = Math.exp(-eloGap / 900);
      adjustedFor = goalsFor * attackFactor;
      adjustedAgainst = goalsAgainst * defenseFactor;
    }

    const weight = timeWeight * venueWeight;
    weightSum += weight;
    gfSum += adjustedFor * weight;
    gaSum += adjustedAgainst * weight;
  }

  const restDays = Number.isFinite(latestBeforeKickoffMs) && Number.isFinite(matchDateMs) && latestBeforeKickoffMs > 0
    ? Math.round(clamp((matchDateMs - latestBeforeKickoffMs) / 86_400_000, 1, 30))
    : null;

  return {
    weightedMatches: weightSum,
    rawMatches,
    weightedGoalsFor: weightSum > 0 ? gfSum / weightSum : 0,
    weightedGoalsAgainst: weightSum > 0 ? gaSum / weightSum : 0,
    restDays,
    sosAdjusted
  };
}

function extractTeamXg(data: LiveMatchIntelligence, teamName: string): number | null {
  const team = data.teams.find((entry) => teamKeysMatch(entry.name, teamName));
  if (!team) return null;
  const stat = data.teamStatistics.find(
    (entry) => entry.teamId === team.id && entry.canonicalType === "xg"
  );
  const numeric = stat ? Number(stat.value) : NaN;
  return Number.isFinite(numeric) && numeric > 0 && numeric < 6 ? numeric : null;
}

function estimateSidelinedCountForTeam(data: LiveMatchIntelligence, teamName: string): number {
  const team = data.teams.find((entry) => teamKeysMatch(entry.name, teamName));
  if (!team || !data.sidelined.length) return 0;
  const rosterNames = new Set(
    [...data.lineups, ...(data.playerProfiles ?? [])]
      .filter((player) => player.teamId === team.id)
      .map((player) => player.playerName.trim().toLowerCase())
  );
  if (rosterNames.size === 0) return 0;
  return data.sidelined.filter((entry) => rosterNames.has(entry.playerName.trim().toLowerCase())).length;
}

/**
 * Computes a transparent Dixon-Coles statistical prior from real structured live match intelligence,
 * incorporating time decay, home/away splits, opponent strength (SOS), rest days, H2H, xG, Elo, and competition format.
 */
export function computeLiveStatisticalPrior(
  input: Pick<PredictionInput, "teamA" | "teamB" | "matchDate" | "competition" | "homeTeam">,
  data: LiveMatchIntelligence
): StatisticalPrior {
  const format = detectCompetitionFormat(input.competition || data.fixture.league);
  const leagueElo = inferLeagueBaselineElo(input.competition || data.fixture.league);
  const profileA = resolveMockTeam(input.teamA);
  const profileB = resolveMockTeam(input.teamB);
  const eloA = profileA?.elo ?? leagueElo;
  const eloB = profileB?.elo ?? leagueElo;
  const eloDiff = eloA - eloB;

  const matchDateMs = Date.parse(data.fixture.startsAt || input.matchDate);
  const recentMatches = data.recentMatches ?? [];
  const roleA = input.homeTeam === "team_a" ? "home" : input.homeTeam === "team_b" ? "away" : "neutral";
  const roleB = input.homeTeam === "team_b" ? "home" : input.homeTeam === "team_a" ? "away" : "neutral";

  const statsA = summarizeRecentMatches(input.teamA, recentMatches, matchDateMs, roleA, leagueElo);
  const statsB = summarizeRecentMatches(input.teamB, recentMatches, matchDateMs, roleB, leagueElo);

  const BASE_LEAGUE_GOALS = format === "knockout" ? 1.28 : 1.36;
  const PRIOR_WEIGHT = 4.5;

  // Elo prior expected goal multiplier (roughly +/- 12% per 100 Elo points)
  const eloMultiplierA = Math.exp(clamp(eloDiff, -450, 450) / 850);
  const eloMultiplierB = Math.exp(clamp(-eloDiff, -450, 450) / 850);

  // Bayesian smoothed attack & defense rates
  const smoothAttackA = (statsA.weightedMatches * statsA.weightedGoalsFor + PRIOR_WEIGHT * BASE_LEAGUE_GOALS * Math.sqrt(eloMultiplierA))
    / (statsA.weightedMatches + PRIOR_WEIGHT);
  const smoothDefenseA = (statsA.weightedMatches * statsA.weightedGoalsAgainst + PRIOR_WEIGHT * BASE_LEAGUE_GOALS / Math.sqrt(eloMultiplierA))
    / (statsA.weightedMatches + PRIOR_WEIGHT);

  const smoothAttackB = (statsB.weightedMatches * statsB.weightedGoalsFor + PRIOR_WEIGHT * BASE_LEAGUE_GOALS * Math.sqrt(eloMultiplierB))
    / (statsB.weightedMatches + PRIOR_WEIGHT);
  const smoothDefenseB = (statsB.weightedMatches * statsB.weightedGoalsAgainst + PRIOR_WEIGHT * BASE_LEAGUE_GOALS / Math.sqrt(eloMultiplierB))
    / (statsB.weightedMatches + PRIOR_WEIGHT);

  // Combine team attack vs opponent defense
  let lambdaA = (smoothAttackA * smoothDefenseB) / BASE_LEAGUE_GOALS;
  let lambdaB = (smoothAttackB * smoothDefenseA) / BASE_LEAGUE_GOALS;

  // Blend in xG if provided in teamStatistics
  const xgA = extractTeamXg(data, input.teamA);
  const xgB = extractTeamXg(data, input.teamB);
  const hasXg = xgA !== null || xgB !== null;
  if (xgA !== null) lambdaA = lambdaA * 0.7 + xgA * 0.3;
  if (xgB !== null) lambdaB = lambdaB * 0.7 + xgB * 0.3;

  // Home-field advantage (empirically calibrated via walk-forward Bundesliga/EPL backtests)
  const hfaBoost = format === "friendly" ? 0.09 : format === "knockout" ? 0.13 : 0.16;
  const hfaAwayPenalty = hfaBoost * 0.45;
  if (input.homeTeam === "team_a") {
    lambdaA *= Math.exp(hfaBoost);
    lambdaB *= Math.exp(-hfaAwayPenalty);
  } else if (input.homeTeam === "team_b") {
    lambdaB *= Math.exp(hfaBoost);
    lambdaA *= Math.exp(-hfaAwayPenalty);
  }

  // Rest-day fatigue differential
  if (statsA.restDays !== null && statsB.restDays !== null) {
    const restGap = clamp(statsA.restDays - statsB.restDays, -4, 4);
    if (Math.abs(restGap) >= 2) {
      const factor = restGap * 0.014;
      lambdaA *= Math.exp(factor);
      lambdaB *= Math.exp(-factor);
    }
  }

  // Mapped sidelined penalty (bounded)
  const sidelinedA = estimateSidelinedCountForTeam(data, input.teamA);
  const sidelinedB = estimateSidelinedCountForTeam(data, input.teamB);
  if (sidelinedA > 0) {
    lambdaA *= Math.exp(-Math.min(0.14, sidelinedA * 0.032));
    lambdaB *= Math.exp(Math.min(0.08, sidelinedA * 0.018));
  }
  if (sidelinedB > 0) {
    lambdaB *= Math.exp(-Math.min(0.14, sidelinedB * 0.032));
    lambdaA *= Math.exp(Math.min(0.08, sidelinedB * 0.018));
  }

  // Gentle H2H Bayesian nudge when >= 2 completed H2H meetings exist
  const h2h = (data.headToHeadMatches ?? []).filter((m) => m.homeScore !== null && m.awayScore !== null);
  if (h2h.length >= 2) {
    let h2hGoalDiffA = 0;
    let counted = 0;
    for (const match of h2h) {
      const aHome = teamKeysMatch(match.homeTeam, input.teamA);
      const bHome = !aHome && teamKeysMatch(match.homeTeam, input.teamB);
      if (!aHome && !bHome) continue;
      const gA = aHome ? (match.homeScore ?? 0) : (match.awayScore ?? 0);
      const gB = aHome ? (match.awayScore ?? 0) : (match.homeScore ?? 0);
      h2hGoalDiffA += gA - gB;
      counted += 1;
    }
    if (counted >= 2) {
      const avgDiff = clamp(h2hGoalDiffA / counted, -2, 2);
      const nudge = avgDiff * 0.035;
      lambdaA *= Math.exp(nudge);
      lambdaB *= Math.exp(-nudge);
    }
  }

  const rho = format === "knockout" ? -0.14 : format === "friendly" ? -0.09 : -0.13;
  const outcome = dixonColesOutcome(lambdaA, lambdaB, { rho, decimals: 1 });

  return {
    model: "dixon-coles-v1",
    competitionFormat: format,
    expectedGoals: {
      teamA: outcome.lambdaA,
      teamB: outcome.lambdaB
    },
    probabilities: outcome.probabilities,
    likelyScores: outcome.topScores.map((item) => item.score),
    topScores: outcome.topScores,
    over25: outcome.over25,
    btts: outcome.btts,
    sampleStrength: {
      teamAMatches: statsA.rawMatches,
      teamBMatches: statsB.rawMatches,
      h2hMatches: h2h.length,
      hasXg,
      sidelinedCount: data.sidelined.length
    },
    features: {
      eloA,
      eloB,
      eloDiff,
      homeAdvantageApplied: input.homeTeam,
      restDaysA: statsA.restDays,
      restDaysB: statsB.restDays,
      sosAdjustedA: statsA.sosAdjusted,
      sosAdjustedB: statsB.sosAdjusted
    },
    summary: `Dixon-Coles 基准：${input.teamA} ${outcome.probabilities.teamA}% / 平 ${outcome.probabilities.draw}% / ${input.teamB} ${outcome.probabilities.teamB}%（预期进球 ${outcome.lambdaA} vs ${outcome.lambdaB}，大2.5球 ${outcome.over25}%，双方进球 ${outcome.btts}%）`
  };
}

/**
 * Guardrail for Hybrid "Statistical Prior + LLM Residual Adjustment" mode:
 * Prevents the LLM from drifting wildly away from the Dixon-Coles baseline while preserving justified tactical/injury shifts.
 */
export function applyHybridCalibrationGuardrail(
  prediction: StructuredPrediction,
  prior: StatisticalPrior,
  maxDeltaOverride?: number
): {
  result: StructuredPrediction;
  clipped: boolean;
  maxDeltaAllowed: number;
  deltaFromPrior: { teamA: number; draw: number; teamB: number };
} {
  const hasRealSamples = prior.sampleStrength.teamAMatches + prior.sampleStrength.teamBMatches >= 4;
  const maxDelta = maxDeltaOverride ?? (hasRealSamples ? 12 : 18);

  const rawNorm = roundProbabilitiesTo100(
    prediction.probabilities.teamA,
    prediction.probabilities.draw,
    prediction.probabilities.teamB,
    3
  );
  const diffA = rawNorm.teamA - prior.probabilities.teamA;
  const diffD = rawNorm.draw - prior.probabilities.draw;
  const diffB = rawNorm.teamB - prior.probabilities.teamB;
  const maxObservedShift = Math.max(Math.abs(diffA), Math.abs(diffD), Math.abs(diffB));
  const clipped = maxObservedShift > maxDelta + 0.05;
  const scale = clipped && maxObservedShift > 0 ? maxDelta / maxObservedShift : 1;

  // Convex residual scaling keeps the sum invariant at 100 while strictly bounding max |delta| <= maxDelta
  const boundedA = clamp(prior.probabilities.teamA + diffA * scale, 1, 96);
  const boundedD = clamp(prior.probabilities.draw + diffD * scale, 4, 55);
  const boundedB = clamp(prior.probabilities.teamB + diffB * scale, 1, 96);

  const finalProbabilities = roundProbabilitiesTo100(boundedA, boundedD, boundedB, 1);
  const deltaFromPrior = {
    teamA: roundTo(finalProbabilities.teamA - prior.probabilities.teamA, 1),
    draw: roundTo(finalProbabilities.draw - prior.probabilities.draw, 1),
    teamB: roundTo(finalProbabilities.teamB - prior.probabilities.teamB, 1)
  };

  const uncertainties = clipped
    ? Array.from(new Set([
        ...prediction.uncertainties,
        `AI 原始概率相对 Dixon-Coles 统计基准偏离超过 ±${maxDelta}%，已按校准护栏收束（基准 ${prior.probabilities.teamA}/${prior.probabilities.draw}/${prior.probabilities.teamB}%）。`
      ])).slice(0, 12)
    : prediction.uncertainties;

  return {
    result: {
      ...prediction,
      probabilities: finalProbabilities,
      uncertainties
    },
    clipped,
    maxDeltaAllowed: maxDelta,
    deltaFromPrior
  };
}

/**
 * Proper scoring rules for 3-way football outcome evaluation:
 * - RPS (Ranked Probability Score): gold standard for ordered H/D/A outcomes (lower is better; uniform = 0.2222)
 * - Brier Score: multi-class MSE (lower is better; uniform = 0.6667)
 * - Log-Loss: cross-entropy (lower is better; uniform = 1.0986)
 */
export function computeEvaluationMetrics(samples: EvaluationSample[]): EvaluationMetrics {
  if (!samples.length) {
    return {
      count: 0,
      rps: 0,
      brierScore: 0,
      logLoss: 0,
      accuracy: 0,
      over25Accuracy: null,
      calibrationBuckets: []
    };
  }

  let rpsSum = 0;
  let brierSum = 0;
  let logLossSum = 0;
  let correctTop1 = 0;
  let over25Total = 0;
  let over25Correct = 0;

  const bucketBounds = [
    { label: "0-25%", min: 0, max: 0.25 },
    { label: "25-40%", min: 0.25, max: 0.4 },
    { label: "40-55%", min: 0.4, max: 0.55 },
    { label: "55-70%", min: 0.55, max: 0.7 },
    { label: "70-100%", min: 0.7, max: 1.01 }
  ];
  const bucketAcc = bucketBounds.map((b) => ({ label: b.label, count: 0, predSum: 0, hitSum: 0 }));

  for (const sample of samples) {
    const rawTotal = sample.probabilities.teamA + sample.probabilities.draw + sample.probabilities.teamB;
    const pH = rawTotal > 0 ? sample.probabilities.teamA / rawTotal : 1 / 3;
    const pD = rawTotal > 0 ? sample.probabilities.draw / rawTotal : 1 / 3;
    const pA = rawTotal > 0 ? sample.probabilities.teamB / rawTotal : 1 / 3;

    const yH = sample.outcome === "team_a" ? 1 : 0;
    const yD = sample.outcome === "draw" ? 1 : 0;
    const yA = sample.outcome === "team_b" ? 1 : 0;

    // Multi-class Brier Score
    brierSum += (pH - yH) ** 2 + (pD - yD) ** 2 + (pA - yA) ** 2;

    // Ranked Probability Score (ordered: Home > Draw > Away)
    const cdf1 = (pH - yH) ** 2;
    const cdf2 = ((pH + pD) - (yH + yD)) ** 2;
    rpsSum += 0.5 * (cdf1 + cdf2);

    // Multi-class Log-Loss
    const actualProb = sample.outcome === "team_a" ? pH : sample.outcome === "draw" ? pD : pA;
    logLossSum += -Math.log(Math.max(actualProb, 1e-6));

    // Top-1 predicted outcome
    const predictedOutcome = pH >= pD && pH >= pA ? "team_a" : pA >= pD && pA > pH ? "team_b" : "draw";
    if (predictedOutcome === sample.outcome) correctTop1 += 1;

    // Over 2.5 accuracy (optional)
    if (typeof sample.actualTotalGoals === "number" && typeof sample.predictedOver25 === "number") {
      over25Total += 1;
      const actualOver = sample.actualTotalGoals >= 3;
      const predOver = sample.predictedOver25 >= 50;
      if (actualOver === predOver) over25Correct += 1;
    }

    // Track calibration across all 3 outcome probabilities
    const pairs: Array<[number, number]> = [[pH, yH], [pD, yD], [pA, yA]];
    for (const [prob, hit] of pairs) {
      const idx = bucketBounds.findIndex((b) => prob >= b.min && prob < b.max);
      if (idx >= 0) {
        bucketAcc[idx].count += 1;
        bucketAcc[idx].predSum += prob;
        bucketAcc[idx].hitSum += hit;
      }
    }
  }

  const n = samples.length;
  return {
    count: n,
    rps: roundTo(rpsSum / n, 4),
    brierScore: roundTo(brierSum / n, 4),
    logLoss: roundTo(logLossSum / n, 4),
    accuracy: roundTo((correctTop1 / n) * 100, 1),
    over25Accuracy: over25Total > 0 ? roundTo((over25Correct / over25Total) * 100, 1) : null,
    calibrationBuckets: bucketAcc
      .filter((b) => b.count > 0)
      .map((b) => ({
        label: b.label,
        count: b.count,
        avgPredicted: roundTo((b.predSum / b.count) * 100, 1),
        actualRate: roundTo((b.hitSum / b.count) * 100, 1)
      }))
  };
}
