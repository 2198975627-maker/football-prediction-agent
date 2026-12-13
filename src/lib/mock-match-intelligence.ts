import {
  detectCompetitionFormat,
  dixonColesOutcome,
  type ScorelineProbability
} from "./dixon-coles.ts";
import {
  canonicalMockTeamKey,
  getMockScenarioForTeams,
  inferLeagueBaselineElo,
  resolveMockTeam
} from "./mock-scenarios.ts";

export type MockHomeTeam = "team_a" | "team_b" | "neutral";

export type MockPlayerIntelligence = {
  name: string;
  nameZh: string;
  role: string;
  status: "ready" | "doubt" | "injured" | "suspended";
  form: number;
  goals: number;
  assists: number;
  defense: number;
  minutes: number;
  age: number;
  shirtNumber: number;
  heightCm: number;
  preferredFoot: "left" | "right" | "both";
  shotsOnTarget: number;
  saves: number;
  penaltiesTaken: number;
  penaltiesScored: number;
  penaltiesFaced: number;
  penaltySaves: number;
  note: string;
  avatarUrl: string;
  starter: boolean;
  eventMetrics: {
    shots: number;
    xg: number;
    tackles: number;
    interceptions: number;
    blocks: number;
    dribbledPast: number;
  };
  heatmap: Array<{ x: number; y: number; intensity: number }>;
};

export type MockTeamIntelligence = {
  name: string;
  elo: number;
  attack: number;
  defense: number;
  form: number;
  fitness: number;
  possession: number;
  press: number;
  injurySafety: number;
  xgFor: number;
  xgAgainst: number;
  recent: Array<"W" | "D" | "L">;
  recentPoints: number;
  recentGoalsFor: number;
  recentGoalsAgainst: number;
  formation: string;
  buildStyle: string;
  defensiveBlock: string;
  setPieceProfile: string;
  restDays: number;
  travelLoad: "low" | "medium" | "high";
  unavailable: number;
  doubts: number;
  players: MockPlayerIntelligence[];
  coach: {
    name: string;
    flexibility: number;
    substitution: number;
    gameState: number;
  };
};

export type MockMatchIntelligence = {
  mode: "mock";
  label: string;
  disclaimer: string;
  competition: string;
  venue: string;
  teamA: MockTeamIntelligence;
  teamB: MockTeamIntelligence;
  probability: {
    teamA: number;
    draw: number;
    teamB: number;
    score: string;
    confidence: number;
    expectedGoalsA: number;
    expectedGoalsB: number;
    over25: number;
    btts: number;
    topScores: ScorelineProbability[];
    eloDiff: number;
  };
  h2h: {
    meetings: number;
    teamAWins: number;
    draws: number;
    teamBWins: number;
    goalsTeamA: number;
    goalsTeamB: number;
  };
  keySignals: Array<{
    id: string;
    label: string;
    detail: string;
    edge: "team_a" | "team_b" | "balanced";
    importance: "high" | "medium";
  }>;
  scenarioId: string | null;
};

type MockMatchInput = {
  teamA: string;
  teamB: string;
  competition?: string;
  homeTeam?: MockHomeTeam;
};

type PlayerTemplate = {
  number: number;
  role: string;
  nameZh: string;
  height: number;
  attackWeight: number;
  defenseWeight: number;
};

const playerTemplates: PlayerTemplate[] = [
  { number: 1, role: "Goalkeeper", nameZh: "演示门将", height: 191, attackWeight: 0.05, defenseWeight: 1 },
  { number: 2, role: "Right Back", nameZh: "演示右后卫", height: 181, attackWeight: 0.35, defenseWeight: 0.82 },
  { number: 4, role: "Centre Back", nameZh: "演示中后卫", height: 188, attackWeight: 0.12, defenseWeight: 1 },
  { number: 6, role: "Defensive Midfielder", nameZh: "演示后腰", height: 184, attackWeight: 0.3, defenseWeight: 0.78 },
  { number: 8, role: "Central Midfielder", nameZh: "演示中场", height: 179, attackWeight: 0.58, defenseWeight: 0.52 },
  { number: 10, role: "Attacking Midfielder", nameZh: "演示前腰", height: 177, attackWeight: 0.86, defenseWeight: 0.2 },
  { number: 7, role: "Right Winger", nameZh: "演示边锋", height: 175, attackWeight: 0.94, defenseWeight: 0.16 },
  { number: 9, role: "Centre Forward", nameZh: "演示中锋", height: 186, attackWeight: 1, defenseWeight: 0.1 }
];

const formations = ["4-3-3", "4-2-3-1", "3-4-2-1", "4-4-2"];
const buildStyles = ["控球推进", "快速转换", "边路宽度", "中路渗透"];
const defensiveBlocks = ["高位压迫", "中位封锁", "紧凑低位", "混合压迫"];
const setPieceProfiles = ["前点冲击", "后点包抄", "二点控制", "短角球变化"];

function hashText(value: string) {
  let hash = 2166136261;
  for (const char of value.trim().toLowerCase()) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createRandom(seed: number) {
  let state = seed || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function rounded(value: number, digits = 0) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function metric(random: () => number, min: number, max: number) {
  return Math.round(min + random() * (max - min));
}

function recentForm(random: () => number, formRating: number): Array<"W" | "D" | "L"> {
  const winThreshold = clamp(0.42 + (formRating - 75) * 0.012, 0.22, 0.68);
  const drawThreshold = clamp(winThreshold + 0.26, winThreshold + 0.15, 0.88);
  return Array.from({ length: 5 }, () => {
    const value = random();
    return value < winThreshold ? "W" : value < drawThreshold ? "D" : "L";
  });
}

function formPoints(recent: Array<"W" | "D" | "L">) {
  return recent.reduce((total, result) => total + (result === "W" ? 3 : result === "D" ? 1 : 0), 0);
}

function shortTeamName(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const initials = words.map((word) => word[0]?.toUpperCase()).join("").slice(0, 3);
  return initials || "TM";
}

function buildPlayers(seedName: string, random: () => number, attack: number, defense: number, form: number) {
  const shortName = shortTeamName(seedName);
  return playerTemplates.map((template, index): MockPlayerIntelligence => {
    const isKeeper = template.number === 1;
    const playerForm = clamp(Math.round(form + (random() - 0.5) * 18), 54, 94);
    const availabilityRoll = random();
    const status = availabilityRoll < 0.07
      ? "injured"
      : availabilityRoll < 0.16
        ? "doubt"
        : "ready";
    const attackingOutput = attack * template.attackWeight * (0.75 + random() * 0.45);
    const defensiveOutput = defense * template.defenseWeight * (0.75 + random() * 0.4);
    const penaltiesTaken = template.number === 9 || template.number === 10 ? metric(random, 2, 6) : 0;
    const penaltiesScored = penaltiesTaken ? Math.max(0, penaltiesTaken - metric(random, 0, 1)) : 0;
    const penaltiesFaced = isKeeper ? metric(random, 3, 8) : 0;
    const penaltySaves = isKeeper ? metric(random, 0, Math.min(3, penaltiesFaced)) : 0;
    const shots = isKeeper ? 0 : clamp(Math.round(attackingOutput / 8 + random() * 3), 0, 14);
    const xg = isKeeper ? 0 : rounded(shots * (0.08 + random() * 0.08), 2);
    const tackles = isKeeper ? 0 : clamp(Math.round(defensiveOutput / 14 + random() * 2), 0, 9);
    const interceptions = isKeeper ? 0 : clamp(Math.round(defensiveOutput / 18 + random()), 0, 7);
    const blocks = isKeeper ? metric(random, 0, 2) : clamp(Math.round(defensiveOutput / 28 + random()), 0, 5);
    const dribbledPast = isKeeper ? 0 : metric(random, 0, 3);
    const roleX = isKeeper ? 8 : template.number === 4 ? 28 : template.number <= 6 ? 45 : template.number <= 8 ? 68 : 84;

    return {
      name: `${shortName} Scenario ${template.number}`,
      nameZh: template.nameZh,
      role: template.role,
      status,
      form: playerForm,
      goals: isKeeper ? 0 : clamp(Math.round((attackingOutput - 48) / 8), 0, 11),
      assists: isKeeper ? 0 : clamp(Math.round((attackingOutput - 42) / 10 + random() * 2), 0, 9),
      defense: clamp(Math.round(defensiveOutput), 12, 94),
      minutes: status === "injured" ? metric(random, 120, 260) : metric(random, 330, 450),
      age: metric(random, 21, 32),
      shirtNumber: template.number,
      heightCm: template.height + metric(random, -3, 3),
      preferredFoot: index % 3 === 0 ? "left" : index % 3 === 1 ? "right" : "both",
      shotsOnTarget: isKeeper ? metric(random, 16, 30) : clamp(Math.round(attackingOutput / 5), 1, 20),
      saves: isKeeper ? metric(random, 12, 26) : 0,
      penaltiesTaken,
      penaltiesScored,
      penaltiesFaced,
      penaltySaves,
      avatarUrl: "/assets/mock-player-portrait.png",
      starter: true,
      eventMetrics: { shots, xg, tackles, interceptions, blocks, dribbledPast },
      heatmap: Array.from({ length: 5 }, () => ({
        x: clamp(roleX + metric(random, -8, 8), 4, 96),
        y: metric(random, 15, 85),
        intensity: metric(random, 45, 100)
      })),
      note: status === "injured"
        ? "演示伤停：用于展示缺阵对阵容深度的影响。"
        : status === "doubt"
          ? "演示待定：赛前状态存在不确定性。"
          : "演示状态：近五场角色贡献保持稳定。"
    };
  });
}

/**
 * Seeds intrinsic team metrics solely from the team's canonical key (and league tier baseline for unknown teams),
 * ensuring permutation symmetry: swapping Team A and Team B never alters a team's intrinsic stats.
 */
function buildTeam(name: string, competition?: string) {
  const identity = resolveMockTeam(name);
  const seedName = identity?.canonicalName ?? name;
  const canonicalKey = canonicalMockTeamKey(name);
  const random = createRandom(hashText(`team-profile-v2|${canonicalKey}`));

  const leagueBaseline = inferLeagueBaselineElo(identity?.league ?? competition);
  const elo = identity?.elo ?? Math.round(leagueBaseline + (random() - 0.5) * 110);
  const eloRatingAnchor = clamp(Math.round(74 + (elo - 1650) / 22), 66, 86);

  const attack = identity?.rating.attack ?? clamp(metric(random, eloRatingAnchor - 5, eloRatingAnchor + 5), 65, 88);
  const defense = identity?.rating.defense ?? clamp(metric(random, eloRatingAnchor - 5, eloRatingAnchor + 5), 65, 88);
  const form = identity?.rating.form ?? clamp(metric(random, eloRatingAnchor - 6, eloRatingAnchor + 6), 64, 88);
  const fitness = identity?.rating.fitness ?? clamp(metric(random, 72, 86), 68, 88);
  const possession = identity?.rating.possession ?? clamp(metric(random, 66, 84), 60, 88);
  const press = identity?.rating.press ?? clamp(metric(random, 70, 86), 64, 88);

  const recent = recentForm(random, form);
  const xgFor = rounded(1.05 + (attack - 68) * 0.044 + random() * 0.16, 2);
  const xgAgainst = rounded(clamp(1.75 - (defense - 68) * 0.036 + random() * 0.14, 0.58, 1.85), 2);
  const players = buildPlayers(seedName, random, attack, defense, form);
  const unavailable = players.filter((player) => player.status === "injured" || player.status === "suspended").length;
  const doubts = players.filter((player) => player.status === "doubt").length;
  const injurySafety = clamp(92 - unavailable * 12 - doubts * 6, 52, 94);
  const recentPoints = formPoints(recent);

  return {
    name,
    elo,
    attack,
    defense,
    form,
    fitness,
    possession,
    press,
    injurySafety,
    xgFor,
    xgAgainst,
    recent,
    recentPoints,
    recentGoalsFor: clamp(Math.round(xgFor * 5 + random() * 1.5), 3, 15),
    recentGoalsAgainst: clamp(Math.round(xgAgainst * 5 + random() * 1.5), 2, 12),
    formation: formations[metric(random, 0, formations.length - 1)],
    buildStyle: buildStyles[metric(random, 0, buildStyles.length - 1)],
    defensiveBlock: defensiveBlocks[metric(random, 0, defensiveBlocks.length - 1)],
    setPieceProfile: setPieceProfiles[metric(random, 0, setPieceProfiles.length - 1)],
    restDays: metric(random, 3, 7),
    travelLoad: (["low", "medium", "high"] as const)[metric(random, 0, 2)],
    unavailable,
    doubts,
    players,
    coach: {
      name: `${shortTeamName(seedName)} Scenario Coach`,
      flexibility: metric(random, 66, 88),
      substitution: metric(random, 64, 87),
      gameState: metric(random, 65, 89)
    }
  } satisfies MockTeamIntelligence;
}

/**
 * Permutation-symmetric H2H generator: swapping Team A and Team B strictly mirrors
 * (teamAWins <-> teamBWins) and (goalsTeamA <-> goalsTeamB).
 */
function buildHeadToHead(teamAKey: string, teamBKey: string) {
  const ordered = teamAKey <= teamBKey;
  const firstKey = ordered ? teamAKey : teamBKey;
  const secondKey = ordered ? teamBKey : teamAKey;
  const random = createRandom(hashText(`h2h-v2|${firstKey}|${secondKey}`));
  const firstWins = metric(random, 1, 3);
  const draws = metric(random, 0, Math.min(2, 5 - firstWins));
  const secondWins = 5 - firstWins - draws;
  const drawGoalsEach = draws * metric(random, 0, 1);
  const goalsFirst = firstWins * 2 + drawGoalsEach + secondWins * metric(random, 0, 1);
  const goalsSecond = secondWins * 2 + drawGoalsEach + firstWins * metric(random, 0, 1);
  return {
    meetings: 5,
    teamAWins: ordered ? firstWins : secondWins,
    draws,
    teamBWins: ordered ? secondWins : firstWins,
    goalsTeamA: ordered ? goalsFirst : goalsSecond,
    goalsTeamB: ordered ? goalsSecond : goalsFirst
  };
}

function travelPenalty(load: MockTeamIntelligence["travelLoad"]) {
  return load === "high" ? 1 : load === "medium" ? 0.4 : 0;
}

function coachComposite(team: MockTeamIntelligence) {
  return (team.coach.flexibility + team.coach.substitution + team.coach.gameState) / 3;
}

function aerialEdge(attacker: MockTeamIntelligence, defender: MockTeamIntelligence) {
  const strikerHeight = attacker.players.find((player) => player.shirtNumber === 9)?.heightCm ?? 185;
  const centreBackHeight = defender.players.find((player) => player.shirtNumber === 4)?.heightCm ?? 188;
  return clamp((strikerHeight - centreBackHeight) / 10, -1, 1);
}

/**
 * Computes expected goals (lambdaA, lambdaB) using every displayed signal symmetrically
 * and derives W/D/L probabilities + Top-3 scores strictly from the Dixon-Coles goal matrix.
 */
function probability(
  teamA: MockTeamIntelligence,
  teamB: MockTeamIntelligence,
  h2h: MockMatchIntelligence["h2h"],
  homeTeam: MockHomeTeam,
  competition?: string
) {
  const format = detectCompetitionFormat(competition);
  const BASE_GOALS = format === "knockout" ? 1.28 : 1.36;

  // 1. Base expected goals from attack/xG vs opponent defense/xGA (symmetric)
  const rawAttackA = (teamA.xgFor * 0.55 + (0.9 + (teamA.attack - 68) * 0.042) * 0.45);
  const rawDefenseB = (teamB.xgAgainst * 0.55 + (1.72 - (teamB.defense - 68) * 0.034) * 0.45);
  const rawAttackB = (teamB.xgFor * 0.55 + (0.9 + (teamB.attack - 68) * 0.042) * 0.45);
  const rawDefenseA = (teamA.xgAgainst * 0.55 + (1.72 - (teamA.defense - 68) * 0.034) * 0.45);

  let lambdaA = (rawAttackA * rawDefenseB) / BASE_GOALS;
  let lambdaB = (rawAttackB * rawDefenseA) / BASE_GOALS;

  // 2. League-tier Elo strength differential (crucial for cross-league matchups)
  const eloDiff = teamA.elo - teamB.elo;
  const eloLogShift = clamp(eloDiff, -500, 500) / 760;

  // 3. Recent form & points (normalized to [-1, 1])
  const formLogShift = ((teamA.form - teamB.form) * 0.0045) + ((teamA.recentPoints - teamB.recentPoints) * 0.006);

  // 4. Availability (injurySafety + fitness) & fatigue (restDays + travelLoad)
  const availabilityShift = ((teamA.injurySafety - teamB.injurySafety) * 0.0038)
    + ((teamA.fitness - teamB.fitness) * 0.003);
  const fatigueShift = clamp(teamA.restDays - teamB.restDays, -4, 4) * 0.012
    - (travelPenalty(teamA.travelLoad) - travelPenalty(teamB.travelLoad)) * 0.025;

  // 5. Tactical matchup: high press disrupting opponent build-up + aerial set-piece threat + coach game management
  const pressAdvantageA = (teamA.press - teamB.possession) * 0.0022;
  const pressAdvantageB = (teamB.press - teamA.possession) * 0.0022;
  const tacticalShift = (pressAdvantageA - pressAdvantageB)
    + (aerialEdge(teamA, teamB) - aerialEdge(teamB, teamA)) * 0.018
    + (coachComposite(teamA) - coachComposite(teamB)) * 0.0025;

  // 6. Mild H2H Bayesian nudge (symmetric)
  const h2hGoalAvg = (h2h.goalsTeamA - h2h.goalsTeamB) / Math.max(1, h2h.meetings);
  const h2hShift = clamp(h2hGoalAvg, -2, 2) * 0.022;

  // Apply symmetric log-space strength shift
  const netShift = clamp(eloLogShift + formLogShift + availabilityShift + fatigueShift + tacticalShift + h2hShift, -1.1, 1.1);
  lambdaA *= Math.exp(netShift * 0.55);
  lambdaB *= Math.exp(-netShift * 0.55);

  // 7. Home-field advantage calibrated by competition format
  const hfaBoost = format === "friendly" ? 0.09 : format === "knockout" ? 0.13 : 0.16;
  const hfaAwayPenalty = hfaBoost * 0.45;
  if (homeTeam === "team_a") {
    lambdaA *= Math.exp(hfaBoost);
    lambdaB *= Math.exp(-hfaAwayPenalty);
  } else if (homeTeam === "team_b") {
    lambdaB *= Math.exp(hfaBoost);
    lambdaA *= Math.exp(-hfaAwayPenalty);
  }

  const rho = format === "knockout" ? -0.14 : format === "friendly" ? -0.09 : -0.13;
  const dc = dixonColesOutcome(lambdaA, lambdaB, { rho, decimals: 0 });
  const sortedProbs = [dc.probabilities.teamA, dc.probabilities.draw, dc.probabilities.teamB].sort((x, y) => y - x);
  const sharpness = sortedProbs[0] - sortedProbs[1];
  const confidence = clamp(Math.round(58 + sharpness * 0.48), 58, 82);

  return {
    teamA: dc.probabilities.teamA,
    draw: dc.probabilities.draw,
    teamB: dc.probabilities.teamB,
    score: dc.topScores.slice(0, 2).map((item) => item.score).join(" / "),
    confidence,
    expectedGoalsA: dc.lambdaA,
    expectedGoalsB: dc.lambdaB,
    over25: dc.over25,
    btts: dc.btts,
    topScores: dc.topScores,
    eloDiff
  };
}

function signalEdge(left: number, right: number): "team_a" | "team_b" | "balanced" {
  if (left >= right + 5) return "team_a";
  if (right >= left + 5) return "team_b";
  return "balanced";
}

export function buildMockMatchIntelligence(input: MockMatchInput): MockMatchIntelligence {
  const homeTeam = input.homeTeam ?? "neutral";
  const teamAName = input.teamA.trim() || "Team A";
  const teamBName = input.teamB.trim() || "Team B";
  const teamA = buildTeam(teamAName, input.competition);
  const teamB = buildTeam(teamBName, input.competition);
  const h2h = buildHeadToHead(canonicalMockTeamKey(teamA.name), canonicalMockTeamKey(teamB.name));
  const predicted = probability(teamA, teamB, h2h, homeTeam, input.competition);
  const availabilityA = teamA.injurySafety + teamA.fitness;
  const availabilityB = teamB.injurySafety + teamB.fitness;
  const aerialA = teamA.players.find((player) => player.shirtNumber === 9)?.heightCm ?? 0;
  const aerialB = teamB.players.find((player) => player.shirtNumber === 4)?.heightCm ?? 0;
  const scenario = getMockScenarioForTeams(teamA.name, teamB.name);

  return {
    mode: "mock",
    label: "完整演示情报",
    disclaimer: "以下指标为结构化演示数据，仅用于体验产品流程，不代表所选球队的真实近况。",
    competition: input.competition?.trim() || "演示赛事",
    venue: homeTeam === "team_a" ? `${teamA.name} 主场` : homeTeam === "team_b" ? `${teamB.name} 主场` : "中立场",
    teamA,
    teamB,
    probability: predicted,
    h2h,
    scenarioId: scenario?.id ?? null,
    keySignals: [
      {
        id: "form",
        label: "实力与近期走势",
        detail: `${teamA.name} Elo ${teamA.elo} / 近5场 ${teamA.recentPoints} 分 vs ${teamB.name} Elo ${teamB.elo} / 近5场 ${teamB.recentPoints} 分`,
        edge: signalEdge(teamA.elo / 15 + teamA.recentPoints, teamB.elo / 15 + teamB.recentPoints),
        importance: "high"
      },
      {
        id: "availability",
        label: "阵容可用性与体能",
        detail: `${teamA.name} ${teamA.unavailable} 缺阵 ${teamA.doubts} 待定（休 ${teamA.restDays} 天）；${teamB.name} ${teamB.unavailable} 缺阵 ${teamB.doubts} 待定（休 ${teamB.restDays} 天）`,
        edge: signalEdge(availabilityA + teamA.restDays * 2, availabilityB + teamB.restDays * 2),
        importance: "high"
      },
      {
        id: "pressing",
        label: "压迫与出球",
        detail: `${teamA.name} 压迫 ${teamA.press} / ${teamB.name} 控球 ${teamB.possession}；反向 ${teamB.press} / ${teamA.possession}`,
        edge: signalEdge(teamA.press - teamB.possession, teamB.press - teamA.possession),
        importance: "medium"
      },
      {
        id: "aerial",
        label: "高空与预期进球",
        detail: `预期进球 λ ${predicted.expectedGoalsA} vs ${predicted.expectedGoalsB}（大2.5球 ${predicted.over25}%）；中锋 ${aerialA}cm 对位中卫 ${aerialB}cm`,
        edge: signalEdge(predicted.expectedGoalsA * 20 + aerialA * 0.2, predicted.expectedGoalsB * 20 + aerialB * 0.2),
        importance: "medium"
      }
    ]
  };
}
