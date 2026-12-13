import test from "node:test";
import assert from "node:assert/strict";
import {
  applyHybridCalibrationGuardrail,
  computeEvaluationMetrics,
  computeLiveStatisticalPrior,
  detectCompetitionFormat,
  dixonColesOutcome
} from "../src/lib/dixon-coles.ts";
import { fitDixonColesMle, predictWithDixonColesMle } from "../src/lib/dixon-coles-mle.ts";
import { canonicalFreeTeamKey, parseFootballDataUkCsv } from "../src/lib/free-quant-engine.ts";
import { buildMockMatchIntelligence } from "../src/lib/mock-match-intelligence.ts";
import { compactPredictionEvidence, groundPredictionEvidence } from "../src/lib/openai-prediction.ts";

test("Dixon-Coles goal matrix is strictly symmetric and sums to 100", () => {
  const ab = dixonColesOutcome(1.95, 1.12, { rho: -0.11, decimals: 1 });
  const ba = dixonColesOutcome(1.12, 1.95, { rho: -0.11, decimals: 1 });

  assert.equal(Math.round((ab.probabilities.teamA + ab.probabilities.draw + ab.probabilities.teamB) * 10) / 10, 100);
  assert.equal(ab.probabilities.teamA, ba.probabilities.teamB);
  assert.equal(ab.probabilities.teamB, ba.probabilities.teamA);
  assert.equal(ab.probabilities.draw, ba.probabilities.draw);
  assert.equal(ab.over25, ba.over25);
  assert.equal(ab.btts, ba.btts);
  assert.equal(ab.topScores[0].goalsA, ba.topScores[0].goalsB);
  assert.equal(ab.topScores[0].goalsB, ba.topScores[0].goalsA);
});

test("Dixon-Coles draw rate and over 2.5 respond realistically to match tempo", () => {
  const defensive = dixonColesOutcome(0.85, 0.85, { rho: -0.11, decimals: 1 });
  const openGame = dixonColesOutcome(2.15, 2.15, { rho: -0.11, decimals: 1 });

  assert.ok(defensive.probabilities.draw > openGame.probabilities.draw + 8);
  assert.ok(openGame.over25 > defensive.over25 + 40);
  assert.equal(defensive.probabilities.teamA, defensive.probabilities.teamB);
  assert.equal(openGame.probabilities.teamA, openGame.probabilities.teamB);
});

test("Mock match intelligence satisfies neutral permutation symmetry and H2H mirroring", () => {
  const ab = buildMockMatchIntelligence({
    teamA: "Manchester City",
    teamB: "Real Madrid",
    competition: "UEFA Champions League",
    homeTeam: "neutral"
  });
  const ba = buildMockMatchIntelligence({
    teamA: "Real Madrid",
    teamB: "Manchester City",
    competition: "UEFA Champions League",
    homeTeam: "neutral"
  });

  assert.equal(ab.probability.teamA, ba.probability.teamB);
  assert.equal(ab.probability.teamB, ba.probability.teamA);
  assert.equal(ab.probability.draw, ba.probability.draw);
  assert.equal(ab.probability.expectedGoalsA, ba.probability.expectedGoalsB);
  assert.equal(ab.probability.expectedGoalsB, ba.probability.expectedGoalsA);
  assert.equal(ab.h2h.teamAWins, ba.h2h.teamBWins);
  assert.equal(ab.h2h.teamBWins, ba.h2h.teamAWins);
  assert.equal(ab.h2h.goalsTeamA, ba.h2h.goalsTeamB);
  assert.equal(ab.h2h.goalsTeamB, ba.h2h.goalsTeamA);
});

test("League-tier Elo prevents cross-league inversion and removes artificial 67% cap", () => {
  const rmaVsShp = buildMockMatchIntelligence({
    teamA: "Real Madrid",
    teamB: "Shanghai Port",
    competition: "Club World Cup",
    homeTeam: "neutral"
  });
  const juvVsShp = buildMockMatchIntelligence({
    teamA: "Juventus",
    teamB: "Shanghai Port",
    competition: "Friendly",
    homeTeam: "neutral"
  });

  assert.ok(rmaVsShp.probability.teamA > 70, `Expected Real Madrid > 70%, got ${rmaVsShp.probability.teamA}%`);
  assert.ok(juvVsShp.probability.teamA > juvVsShp.probability.teamB + 25);
});

test("Live statistical prior extracts time-decayed features and is whitelisted in AI evidence", () => {
  const input = {
    teamA: "Arsenal",
    teamB: "Everton",
    matchDate: "2026-12-20T15:00:00Z",
    competition: "Premier League",
    homeTeam: "team_a",
    analysisDepth: "standard",
    billingMode: "platform",
    maxUserChargeCents: 300
  };
  const liveData = {
    ok: true,
    provider: "api-football",
    mode: "live",
    fetchedAt: "2026-12-19T12:00:00Z",
    sourceUrl: "https://example.test",
    fixture: { id: 101, name: "Arsenal vs Everton", startsAt: "2026-12-20T15:00:00Z", state: "NS", league: "Premier League", venue: "Emirates", weather: null },
    teams: [
      { id: 1, name: "Arsenal", shortCode: "ARS", imageUrl: "" },
      { id: 2, name: "Everton", shortCode: "EVE", imageUrl: "" }
    ],
    formations: [],
    lineups: [],
    playerProfiles: [],
    sidelined: [],
    events: [],
    teamStatistics: [
      { teamId: 1, type: "Expected Goals", canonicalType: "xg", value: 2.15 },
      { teamId: 2, type: "Expected Goals", canonicalType: "xg", value: 0.92 }
    ],
    recentMatches: [
      { fixtureId: 1, startsAt: "2026-12-14T15:00:00Z", league: "Premier League", homeTeam: "Arsenal", awayTeam: "Chelsea", homeScore: 3, awayScore: 1, status: "FT", source: "api-football" },
      { fixtureId: 2, startsAt: "2026-12-08T15:00:00Z", league: "Premier League", homeTeam: "Fulham", awayTeam: "Arsenal", homeScore: 0, awayScore: 2, status: "FT", source: "api-football" },
      { fixtureId: 3, startsAt: "2026-12-17T20:00:00Z", league: "Premier League", homeTeam: "Liverpool", awayTeam: "Everton", homeScore: 2, awayScore: 0, status: "FT", source: "api-football" },
      { fixtureId: 4, startsAt: "2026-12-10T15:00:00Z", league: "Premier League", homeTeam: "Everton", awayTeam: "Brentford", homeScore: 1, awayScore: 1, status: "FT", source: "api-football" }
    ],
    headToHeadMatches: [
      { fixtureId: 9, startsAt: "2026-04-01T15:00:00Z", league: "Premier League", homeTeam: "Arsenal", awayTeam: "Everton", homeScore: 2, awayScore: 0, status: "FT", source: "api-football" },
      { fixtureId: 10, startsAt: "2025-11-01T15:00:00Z", league: "Premier League", homeTeam: "Everton", awayTeam: "Arsenal", homeScore: 0, awayScore: 1, status: "FT", source: "api-football" }
    ],
    coverage: { confirmedLineup: false, lineups: 0, sidelined: 0, events: 0, teamStatistics: 2, hasWeather: false, hasFormations: false },
    analysisFeatures: { recentFormSamples: 4, headToHeadSamples: 2, playerSeasonProfiles: 0, injurySourceCount: 0 },
    evidence: [{ field: "recentMatches", source: "api-football", sourceFixtureId: 101, fetchedAt: "2026-12-19T12:00:00Z", confidence: "official-provider" }],
    warnings: []
  };

  const prior = computeLiveStatisticalPrior(input, liveData);
  assert.equal(prior.competitionFormat, "league");
  assert.ok(prior.probabilities.teamA > prior.probabilities.teamB + 30);
  assert.equal(prior.sampleStrength.teamAMatches, 2);
  assert.equal(prior.sampleStrength.teamBMatches, 2);
  assert.equal(prior.sampleStrength.hasXg, true);
  assert.equal(prior.features.restDaysA, 6);
  assert.equal(prior.features.restDaysB, 3);

  const evidence = compactPredictionEvidence(input, liveData, { score: 75, checks: [], missingRequired: [] }, prior);
  assert.ok(evidence.statisticalPrior);
  assert.ok(evidence.allowedEvidenceReferences.includes("statisticalPrior"));

  const grounded = groundPredictionEvidence({
    probabilities: prior.probabilities,
    likelyScores: prior.likelyScores,
    confidence: 70,
    summary: "Arsenal holds a clear statistical edge at home based on recent xG and rest.",
    factors: [{ title: "Statistical baseline", direction: "team_a", evidence: ["statisticalPrior", "recentMatches"] }],
    playerMatchups: [],
    tacticalChains: [],
    uncertainties: ["Lineups not yet confirmed"]
  }, liveData);
  assert.deepEqual(grounded.factors[0].evidence, ["statisticalPrior", "recentMatches"]);
});

test("Hybrid calibration guardrail bounds extreme LLM swings and discloses clipping", () => {
  const prior = {
    model: "dixon-coles-v1",
    competitionFormat: "league",
    expectedGoals: { teamA: 1.5, teamB: 1.2 },
    probabilities: { teamA: 46.0, draw: 26.5, teamB: 27.5 },
    likelyScores: ["1-1", "2-1", "1-0"],
    topScores: [],
    over25: 50.5,
    btts: 55.2,
    sampleStrength: { teamAMatches: 5, teamBMatches: 5, h2hMatches: 2, hasXg: true, sidelinedCount: 1 },
    features: { eloA: 1850, eloB: 1800, eloDiff: 50, homeAdvantageApplied: "team_a", restDaysA: 5, restDaysB: 5, sosAdjustedA: true, sosAdjustedB: true },
    summary: ""
  };

  const wildLlm = {
    probabilities: { teamA: 85.0, draw: 10.0, teamB: 5.0 },
    likelyScores: ["3-0"],
    confidence: 88,
    summary: "Wildly overconfident LLM prediction.",
    factors: [],
    playerMatchups: [],
    tacticalChains: [],
    uncertainties: ["Sample uncertainty"]
  };

  const guarded = applyHybridCalibrationGuardrail(wildLlm, prior);
  assert.equal(guarded.clipped, true);
  assert.equal(guarded.maxDeltaAllowed, 12);
  const sum = Math.round((guarded.result.probabilities.teamA + guarded.result.probabilities.draw + guarded.result.probabilities.teamB) * 10) / 10;
  assert.equal(sum, 100);
  assert.ok(Math.abs(guarded.result.probabilities.teamA - prior.probabilities.teamA) <= 12.1);
  assert.ok(Math.abs(guarded.result.probabilities.draw - prior.probabilities.draw) <= 12.1);
  assert.ok(Math.abs(guarded.result.probabilities.teamB - prior.probabilities.teamB) <= 12.1);
  assert.match(guarded.result.uncertainties.at(-1), /校准护栏收束/);
});

test("Proper scoring rules compute exact RPS, Brier Score, and Log-Loss", () => {
  assert.equal(detectCompetitionFormat("UEFA Champions League Quarter-Final"), "knockout");
  assert.equal(detectCompetitionFormat("International Friendly"), "friendly");
  assert.equal(detectCompetitionFormat("Premier League"), "league");

  const perfect = computeEvaluationMetrics([
    { probabilities: { teamA: 100, draw: 0, teamB: 0 }, outcome: "team_a", actualTotalGoals: 3, predictedOver25: 70 },
    { probabilities: { teamA: 0, draw: 100, teamB: 0 }, outcome: "draw", actualTotalGoals: 2, predictedOver25: 40 }
  ]);
  assert.equal(perfect.rps, 0);
  assert.equal(perfect.brierScore, 0);
  assert.equal(perfect.accuracy, 100);
  assert.equal(perfect.over25Accuracy, 100);

  const uniform = computeEvaluationMetrics([
    { probabilities: { teamA: 33.33, draw: 33.34, teamB: 33.33 }, outcome: "team_a" },
    { probabilities: { teamA: 33.33, draw: 33.34, teamB: 33.33 }, outcome: "draw" },
    { probabilities: { teamA: 33.33, draw: 33.34, teamB: 33.33 }, outcome: "team_b" }
  ]);
  assert.ok(Math.abs(uniform.rps - 0.2222) < 0.001);
  assert.ok(Math.abs(uniform.brierScore - 0.6667) < 0.001);
});

test("Joint Dixon-Coles MLE solver separates strong vs weak teams with SOS & xG and preserves neutral symmetry", () => {
  const matches = [
    { date: "2026-10-01T15:00:00Z", homeTeam: "Alpha", awayTeam: "Gamma", homeGoals: 3, awayGoals: 0, homeXg: 2.8, awayXg: 0.4 },
    { date: "2026-10-05T15:00:00Z", homeTeam: "Beta", awayTeam: "Delta", homeGoals: 2, awayGoals: 0, homeXg: 2.1, awayXg: 0.6 },
    { date: "2026-10-10T15:00:00Z", homeTeam: "Alpha", awayTeam: "Beta", homeGoals: 2, awayGoals: 1, homeXg: 2.0, awayXg: 1.0 },
    { date: "2026-10-15T15:00:00Z", homeTeam: "Gamma", awayTeam: "Delta", homeGoals: 1, awayGoals: 1, homeXg: 1.1, awayXg: 1.0 },
    { date: "2026-10-20T15:00:00Z", homeTeam: "Delta", awayTeam: "Alpha", homeGoals: 0, awayGoals: 3, homeXg: 0.5, awayXg: 2.7 },
    { date: "2026-10-25T15:00:00Z", homeTeam: "Gamma", awayTeam: "Beta", homeGoals: 0, awayGoals: 2, homeXg: 0.6, awayXg: 1.9 }
  ];

  const model = fitDixonColesMle(matches, { referenceDateMs: Date.parse("2026-11-01T15:00:00Z") });
  assert.equal(model.matchCount, 6);
  assert.equal(model.xgMatchCount, 6);

  const alpha = model.teams.get("alpha");
  const delta = model.teams.get("delta");
  assert.ok(alpha && delta);
  assert.ok(alpha.attack > delta.attack + 0.4);
  assert.ok(alpha.defense > delta.defense + 0.3);

  const ab = predictWithDixonColesMle(model, { teamA: "Alpha", teamB: "Delta", homeTeam: "neutral" });
  const ba = predictWithDixonColesMle(model, { teamA: "Delta", teamB: "Alpha", homeTeam: "neutral" });
  assert.equal(ab.outcome.probabilities.teamA, ba.outcome.probabilities.teamB);
  assert.equal(ab.outcome.probabilities.teamB, ba.outcome.probabilities.teamA);
  assert.equal(ab.outcome.probabilities.draw, ba.outcome.probabilities.draw);
  assert.ok(ab.outcome.probabilities.teamA > 65);
});

test("football-data.co.uk CSV parser extracts HxG/AxG and normalizes shorthand team aliases", () => {
  const sampleCsv = [
    "Div,Date,Time,HomeTeam,AwayTeam,FTHG,FTAG,FTR,HTHG,HTAG,HTR,Referee,HxG,AxG,HS,AS,HST,AST",
    "E0,06/12/2026,16:30,Tottenham,Arsenal,1,1,D,1,0,H,M Oliver,1.51,0.92,13,10,4,4",
    "E0,05/12/2026,15:00,Man City,Nott'm Forest,3,0,H,2,0,H,A Taylor,2.45,0.38,19,5,8,1"
  ].join("\n");

  const parsed = parseFootballDataUkCsv(sampleCsv, "test-csv");
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].date, "2026-12-06T16:30:00Z");
  assert.equal(parsed[0].homeXg, 1.51);
  assert.equal(parsed[0].awayXg, 0.92);
  assert.equal(canonicalFreeTeamKey("Man City"), canonicalFreeTeamKey("曼城"));
  assert.equal(canonicalFreeTeamKey("Nott'm Forest"), canonicalFreeTeamKey("Nottingham Forest"));
  assert.equal(canonicalFreeTeamKey("Ath Madrid"), canonicalFreeTeamKey("马竞"));
  assert.equal(canonicalFreeTeamKey("FC Bayern München"), canonicalFreeTeamKey("Bayern Munich"));
});
