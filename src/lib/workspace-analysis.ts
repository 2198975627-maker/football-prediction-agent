import type { PredictionResponse } from "./schemas";
import type { MockTeamIntelligence } from "./mock-match-intelligence";
import type {
  CoachProfile,
  EventPlayerProfile,
  FormState,
  MatchupInsight,
  PlayerStatus,
  ProbabilitySummary,
  TacticalChain,
  TeamProfile
} from "./workspace-ui-types";

export function extractNumber(report: string, label: string) {
  const match = report.match(new RegExp(`${label}[^0-9]*(\\d+)%`));
  return match ? Number(match[1]) : null;
}

export function extractSummary(result: PredictionResponse | null, form: FormState): ProbabilitySummary {
  if (!result) {
    return { teamA: 0, draw: 0, teamB: 0, score: "待生成" };
  }

  if (result.prediction) {
    return {
      teamA: result.prediction.probabilities.teamA,
      draw: result.prediction.probabilities.draw,
      teamB: result.prediction.probabilities.teamB,
      score: result.prediction.likelyScores.join(" / ") || "待生成"
    };
  }

  const teamA = extractNumber(result.report, `${form.teamA} 胜率`) ?? 0;
  const draw = extractNumber(result.report, "平局概率") ?? 0;
  const teamB = extractNumber(result.report, `${form.teamB} 胜率`) ?? Math.max(0, 100 - teamA - draw);
  const score = result.report.match(/倾向比分：([^\n]+)/)?.[1]?.trim() ?? "待生成";

  return { teamA, draw, teamB, score };
}

export function statusLabel(status: PlayerStatus["status"]) {
  const labels = {
    ready: "可出场",
    doubt: "待评估",
    injured: "伤缺",
    suspended: "停赛"
  };
  return labels[status];
}

export function normalizePlayerStatus(value: unknown): PlayerStatus["status"] | null {
  const text = String(value ?? "").trim().toLowerCase();
  const map: Record<string, PlayerStatus["status"]> = {
    ready: "ready",
    "可出场": "ready",
    "健康": "ready",
    doubt: "doubt",
    doubtful: "doubt",
    "待评估": "doubt",
    "出场成疑": "doubt",
    injured: "injured",
    injury: "injured",
    "伤缺": "injured",
    "受伤": "injured",
    suspended: "suspended",
    "停赛": "suspended"
  };

  return map[text] ?? null;
}

export function boundedNumber(value: unknown, fallback: number, min = 0, max = 100) {
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue)) return fallback;
  return Math.min(max, Math.max(min, Math.round(numberValue)));
}

export function optionalBoundedNumber(value: unknown, min: number, max: number) {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue)) return null;
  return Math.min(max, Math.max(min, Math.round(numberValue)));
}

export function splitCsvLine(line: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"' && quoted && next === '"') {
      current += '"';
      index += 1;
      continue;
    }

    if (char === '"') {
      quoted = !quoted;
      continue;
    }

    if (char === "," && !quoted) {
      cells.push(current.trim());
      current = "";
      continue;
    }

    current += char;
  }

  cells.push(current.trim());
  return cells;
}

export function normalizeImportedPlayer(row: Record<string, unknown>, index: number): PlayerStatus {
  const status = normalizePlayerStatus(row.status ?? row["状态"]) ?? "ready";
  const name = String(row.name ?? row["姓名"] ?? "").trim();
  const role = String(row.role ?? row["位置"] ?? "").trim();

  if (!name) {
    throw new Error(`第 ${index + 1} 行缺少 name/姓名。`);
  }

  if (!role) {
    throw new Error(`第 ${index + 1} 行缺少 role/位置。`);
  }

  return {
    name,
    nameZh: String(row.nameZh ?? row.chineseName ?? row["中文名"] ?? "").trim(),
    role,
    status,
    form: boundedNumber(row.form ?? row["状态分"], 70),
    goals: boundedNumber(row.goals ?? row["进球"], 0, 0, 99),
    assists: boundedNumber(row.assists ?? row["助攻"], 0, 0, 99),
    defense: boundedNumber(row.defense ?? row["防守"], 60),
    minutes: boundedNumber(row.minutes ?? row["预计出场"], 75),
    age: optionalBoundedNumber(row.age ?? row["年龄"], 14, 60),
    shirtNumber: optionalBoundedNumber(row.shirtNumber ?? row.number ?? row["号码"], 0, 99),
    heightCm: optionalBoundedNumber(row.heightCm ?? row.height ?? row["身高"], 140, 230),
    metricsStatus: "user-imported",
    rosterStatus: "user-imported",
    note: String(row.note ?? row["备注"] ?? "导入数据，等待真实来源验证。").trim()
  };
}

export function parsePlayerImport(raw: string): PlayerStatus[] {
  const text = raw.trim();

  if (!text) {
    throw new Error("请先粘贴 CSV/JSON 数据，或上传文件。");
  }

  if (text.startsWith("[") || text.startsWith("{")) {
    const parsed = JSON.parse(text) as unknown;
    const rows = Array.isArray(parsed)
      ? parsed
      : typeof parsed === "object" && parsed !== null && Array.isArray((parsed as { players?: unknown }).players)
        ? (parsed as { players: unknown[] }).players
        : null;

    if (!rows) {
      throw new Error("JSON 需要是球员数组，或包含 players 数组。");
    }

    return rows.map((row, index) => normalizeImportedPlayer(row as Record<string, unknown>, index));
  }

  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length < 2) {
    throw new Error("CSV 至少需要表头和一行球员数据。");
  }

  const headers = splitCsvLine(lines[0]).map((header) => header.trim());
  return lines.slice(1).map((line, index) => {
    const values = splitCsvLine(line);
    const row = Object.fromEntries(headers.map((header, headerIndex) => [header, values[headerIndex] ?? ""]));
    return normalizeImportedPlayer(row, index);
  });
}


export function mockRecentLabel(value: MockTeamIntelligence["recent"][number]) {
  if (value === "W") return "胜";
  if (value === "D") return "平";
  return "负";
}

export function applyMockTeamIntelligence(base: TeamProfile, intelligence: MockTeamIntelligence): TeamProfile {
  return {
    ...base,
    metricsStatus: "mock",
    rosterStatus: "placeholder",
    source: "Mock scenario engine",
    attack: intelligence.attack,
    defense: intelligence.defense,
    form: intelligence.form,
    fitness: intelligence.fitness,
    possession: intelligence.possession,
    press: intelligence.press,
    injurySafety: intelligence.injurySafety,
    xgFor: intelligence.xgFor,
    xgAgainst: intelligence.xgAgainst,
    recent: intelligence.recent.map(mockRecentLabel),
    players: intelligence.players.map((player) => ({
      ...player,
      metricsStatus: "mock",
      rosterStatus: "placeholder"
    })),
    coach: {
      name: intelligence.coach.name,
      source: "Mock scenario",
      metricsStatus: "mock",
      flexibility: intelligence.coach.flexibility,
      substitution: intelligence.coach.substitution,
      gameState: intelligence.coach.gameState
    }
  };
}

export function eventImpactScore(player: EventPlayerProfile) {
  return (
    player.xg * 12 +
    player.goals * 8 +
    player.shotsOnTarget * 4 +
    player.shots * 2 +
    player.tacklesWon * 3 +
    player.blocks * 2.5 +
    player.interceptions * 2.5 +
    player.dribblesCompleted * 2 +
    player.saves * 3 -
    player.dribbledPast * 1.5
  );
}

export function formatEventNumber(value: number | undefined, digits = 2) {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : "0.00";
}

export function preferredFootLabel(value: EventPlayerProfile["preferredFoot"]) {
  if (value === "left") return "左脚";
  if (value === "right") return "右脚";
  if (value === "both") return "双脚";
  return "未知";
}

export function clampMetric(value: number, min = 0, max = 100) {
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function isPlayerMetricsVerified(player: PlayerStatus) {
  return player.metricsStatus === "verified" || player.metricsStatus === "user-imported";
}

export function isPlayerMetricsAvailable(player: PlayerStatus, allowMock = false) {
  return isPlayerMetricsVerified(player) || allowMock && player.metricsStatus === "mock";
}

export function verifiedPlayerHeight(player: PlayerStatus) {
  return typeof player.heightCm === "number" && Number.isFinite(player.heightCm)
    ? player.heightCm
    : null;
}


export function pickPlayer(team: TeamProfile, roleHints: string[], fallbackIndex: number) {
  const player = team.players.find((item) => {
    const role = item.role.toLowerCase();
    return roleHints.some((hint) => role.includes(hint));
  });
  return player ?? team.players[fallbackIndex % team.players.length] ?? team.players[0];
}

export function buildMatchupInsights(teamA: TeamProfile, teamB: TeamProfile): MatchupInsight[] {
  const aForward = pickPlayer(teamA, ["forward", "winger", "striker", "前锋"], 0);
  const bForward = pickPlayer(teamB, ["forward", "winger", "striker", "前锋"], 0);
  const aDefender = pickPlayer(teamA, ["defender", "back", "中后卫", "后卫"], 3);
  const bDefender = pickPlayer(teamB, ["defender", "back", "中后卫", "后卫"], 3);
  const aMid = pickPlayer(teamA, ["mid", "中场"], 1);
  const bMid = pickPlayer(teamB, ["mid", "中场"], 1);

  const rows = [
    {
      id: "a-attack",
      title: `${teamA.name} 前场冲击`,
      attacker: aForward,
      defender: bDefender
    },
    {
      id: "b-attack",
      title: `${teamB.name} 前场冲击`,
      attacker: bForward,
      defender: aDefender
    },
    {
      id: "midfield",
      title: "中场压制对位",
      attacker: aMid,
      defender: bMid
    }
  ];

  return rows.map((row) => {
    const attackValue = clampMetric(row.attacker.form * 0.56 + row.attacker.goals * 2.4 + row.attacker.assists * 2.1);
    const defenseValue = clampMetric(row.defender.defense * 0.72 + row.defender.minutes * 0.18);
    const attackerHeight = verifiedPlayerHeight(row.attacker);
    const defenderHeight = verifiedPlayerHeight(row.defender);
    const aerialEdge = attackerHeight !== null && defenderHeight !== null
      ? attackerHeight - defenderHeight
      : null;
    const edge = attackValue - defenseValue;
    const duelNote =
      edge > 8
        ? "进攻端有制造一对一压力的空间。"
        : edge < -8
          ? "防守端对抗和封堵占优。"
          : "对位接近，临场状态会放大影响。";

    return {
      ...row,
      attackValue,
      defenseValue,
      aerialEdge,
      note: aerialEdge === null
        ? `${duelNote} 身高数据缺失，未判断高空优势。`
        : duelNote
    };
  });
}


export function buildTacticalChains(teamA: TeamProfile, teamB: TeamProfile): TacticalChain[] {
  const aForwardHeight = verifiedPlayerHeight(pickPlayer(teamA, ["forward", "striker", "前锋"], 0));
  const bDefenderHeight = verifiedPlayerHeight(pickPlayer(teamB, ["defender", "back", "后卫"], 3));
  const aerialHeightReady = aForwardHeight !== null && bDefenderHeight !== null;
  const aAerial = clampMetric(teamA.attack * 0.62 + teamA.press * 0.18 + (aForwardHeight ? (aForwardHeight - 170) * 0.7 : 0));
  const bAerialDef = clampMetric(teamB.defense * 0.7 + (bDefenderHeight ? (bDefenderHeight - 170) * 0.75 : 0));
  const bPress = clampMetric(teamB.press * 0.62 + teamB.form * 0.2);
  const aBuild = clampMetric(teamA.possession * 0.54 + teamA.fitness * 0.16);
  const aTransition = clampMetric(teamA.fitness * 0.4 + teamA.attack * 0.35);
  const bLineRecovery = clampMetric(teamB.defense * 0.4 + teamB.fitness * 0.32);

  return [
    {
      id: "aerial",
      trigger: "传中/吊顶战术",
      attackLabel: `${teamA.name} 高空冲击`,
      defenseLabel: `${teamB.name} 防空`,
      attackValue: aAerial,
      defenseValue: bAerialDef,
      verdict: !aerialHeightReady
        ? "双方身高数据不完整，暂不判断高空克制。"
        : aAerial > bAerialDef
          ? "传中点可能形成错位。"
          : "防空端能缓冲高球压力。"
    },
    {
      id: "press",
      trigger: "高位压迫",
      attackLabel: `${teamB.name} 压迫`,
      defenseLabel: `${teamA.name} 后场出球`,
      attackValue: bPress,
      defenseValue: aBuild,
      verdict: bPress > aBuild ? "后场出球会被重点考验。" : "控球出球能化解部分压迫。"
    },
    {
      id: "transition",
      trigger: "身后反击",
      attackLabel: `${teamA.name} 冲刺转换`,
      defenseLabel: `${teamB.name} 回追`,
      attackValue: aTransition,
      defenseValue: bLineRecovery,
      verdict: aTransition > bLineRecovery ? "防线身后空间需要重点保护。" : "回追和站位能降低反击威胁。"
    }
  ];
}

export function buildCoachProfiles(teamA: TeamProfile, teamB: TeamProfile, allowMock = false): CoachProfile[] {
  return [teamA, teamB].flatMap((team) => {
    const coach = team.coach;
    if (
      (coach?.metricsStatus !== "verified" && (!allowMock || coach?.metricsStatus !== "mock"))
      || typeof coach.flexibility !== "number"
      || typeof coach.substitution !== "number"
      || typeof coach.gameState !== "number"
    ) {
      return [];
    }
    return [{
      teamName: team.name,
      flexibility: coach.flexibility,
      substitution: coach.substitution,
      gameState: coach.gameState,
      risk:
        coach.gameState >= 78
          ? "调整空间较大"
          : coach.gameState >= 64
            ? "调整能力中等"
            : "临场变化偏保守"
    }];
  });
}

