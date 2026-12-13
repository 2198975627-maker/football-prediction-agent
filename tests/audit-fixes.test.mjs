import test from "node:test";
import assert from "node:assert/strict";
import { orderMatchesInput, paymentInputSnapshot } from "../src/lib/payment-matching.ts";
import { assessMatchDataQuality } from "../src/lib/match-data-quality.ts";
import { normalizePredictionProbabilities, parseModelJsonPayload } from "../src/lib/openai-prediction.ts";
import { buildMockMatchIntelligence } from "../src/lib/mock-match-intelligence.ts";

const sampleInput = {
  teamA: "Manchester City",
  teamB: "Arsenal",
  matchDate: "2026-12-20T15:00:00Z",
  competition: "Premier League",
  homeTeam: "team_a",
  analysisDepth: "standard",
  billingMode: "platform",
  maxUserChargeCents: 300
};

test("orderMatchesInput ignores PostgreSQL jsonb key reordering", () => {
  const snapshot = paymentInputSnapshot(sampleInput);
  // Simulate PostgreSQL jsonb sorting keys by length then lexicographically
  const reorderedFromPostgres = {
    teamA: snapshot.teamA,
    teamB: snapshot.teamB,
    homeTeam: snapshot.homeTeam,
    matchDate: snapshot.matchDate,
    billingMode: snapshot.billingMode,
    competition: snapshot.competition,
    analysisDepth: snapshot.analysisDepth,
    maxUserChargeCents: snapshot.maxUserChargeCents
  };
  assert.equal(orderMatchesInput(reorderedFromPostgres, sampleInput), true);
  assert.equal(orderMatchesInput({ ...reorderedFromPostgres, teamB: "Chelsea" }, sampleInput), false);
  assert.equal(orderMatchesInput({ ...reorderedFromPostgres, maxUserChargeCents: 200 }, sampleInput), false);
  assert.equal(orderMatchesInput(null, sampleInput), false);
});

test("pre-match (>2h before kickoff) with full pre-match evidence is not deadlocked by lineup/in-match stats", () => {
  const startsAt = new Date(Date.now() + 24 * 60 * 60_000).toISOString();
  const matches = Array.from({ length: 10 }, (_, index) => ({
    fixtureId: index + 10,
    startsAt,
    league: "Premier League",
    homeTeam: "Team A",
    awayTeam: "Opponent",
    homeScore: 2,
    awayScore: 1,
    status: "FT",
    source: "test"
  }));
  const playerProfiles = Array.from({ length: 20 }, (_, index) => ({
    playerId: index + 1,
    teamId: index < 10 ? 1 : 2,
    playerName: `Player ${index + 1}`,
    position: "Midfielder",
    season: 2026,
    appearances: 12,
    statistics: {},
    canonicalStatistics: { minutes: 900 }
  }));

  const quality = assessMatchDataQuality(
    {
      ok: true,
      provider: "api-football",
      mode: "live",
      fetchedAt: new Date().toISOString(),
      sourceUrl: "https://example.invalid/fixture/1",
      fixture: { id: 100, name: "Team A vs Team B", startsAt, state: "NS", league: "Premier League", venue: "Venue", weather: null },
      teams: [{ id: 1, name: "Team A", shortCode: "A", imageUrl: "" }, { id: 2, name: "Team B", shortCode: "B", imageUrl: "" }],
      formations: [],
      lineups: [],
      playerProfiles,
      sidelined: [],
      events: [],
      teamStatistics: [],
      recentMatches: matches,
      headToHeadMatches: matches.slice(0, 3),
      coverage: { confirmedLineup: false, lineups: 0, sidelined: 0, events: 0, teamStatistics: 0, hasWeather: false, hasFormations: false },
      analysisFeatures: { recentFormSamples: 10, headToHeadSamples: 3, playerSeasonProfiles: 20, injurySourceCount: 2 },
      evidence: [],
      warnings: []
    },
    { cacheAgeSeconds: 60 }
  );

  assert.equal(quality.score, 60);
  assert.equal(quality.missingRequired.length, 0);
  assert.equal(quality.canRunOfficialPrediction, true);
  assert.equal(quality.level, "ready");
});

test("normalizePredictionProbabilities always sums strictly to 100.0", () => {
  const base = {
    likelyScores: ["1-1"],
    confidence: 60,
    summary: "A balanced matchup with very close historical and tactical indicators.",
    factors: [],
    playerMatchups: [],
    tacticalChains: [],
    uncertainties: ["Lineups pending"]
  };
  for (const triple of [
    { teamA: 33.33, draw: 33.33, teamB: 33.33 },
    { teamA: 33.36, draw: 33.36, teamB: 33.28 },
    { teamA: 1, draw: 1, teamB: 1 },
    { teamA: 72.14, draw: 15.43, teamB: 12.43 }
  ]) {
    const normalized = normalizePredictionProbabilities({ ...base, probabilities: triple });
    const sum = Math.round((normalized.probabilities.teamA + normalized.probabilities.draw + normalized.probabilities.teamB) * 10) / 10;
    assert.equal(sum, 100);
  }
});

test("parseModelJsonPayload strips markdown code fences cleanly", () => {
  const fenced = "```json\n{\"ok\":true,\"score\":\"2-1\"}\n```";
  assert.deepEqual(parseModelJsonPayload(fenced), { ok: true, score: "2-1" });
  const raw = "{\"ok\":true}";
  assert.deepEqual(parseModelJsonPayload(raw), { ok: true });
});

test("mock intelligence injury counts match actual player statuses and h2h goals align with wins", () => {
  const pairs = [
    ["Manchester City", "Real Madrid"],
    ["Arsenal", "Liverpool"],
    ["Bayern Munich", "Inter Milan"],
    ["Shanghai Port", "Al Hilal"]
  ];
  for (const [teamA, teamB] of pairs) {
    const intel = buildMockMatchIntelligence({ teamA, teamB, homeTeam: "team_a" });
    for (const team of [intel.teamA, intel.teamB]) {
      const actualUnavailable = team.players.filter((p) => p.status === "injured" || p.status === "suspended").length;
      const actualDoubts = team.players.filter((p) => p.status === "doubt").length;
      assert.equal(team.unavailable, actualUnavailable);
      assert.equal(team.doubts, actualDoubts);
    }
    if (intel.h2h.teamAWins > intel.h2h.teamBWins) {
      assert.ok(intel.h2h.goalsTeamA >= intel.h2h.goalsTeamB, `expected goalsTeamA >= goalsTeamB for ${teamA} vs ${teamB}`);
    }
  }
});
