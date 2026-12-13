#!/usr/bin/env node
/**
 * Walk-forward (strictly chronological, zero data leakage) backtest for the
 * Dixon-Coles + Rolling Elo prediction engine.
 *
 * Usage:
 *   npm run eval:model
 *   node scripts/evaluate-prediction-model.mjs --source=openligadb --league=bl1 --season=2024
 *   node scripts/evaluate-prediction-model.mjs --source=football-data --competition=PL --season=2024
 *   node scripts/evaluate-prediction-model.mjs --file=./my-matches.json --tune
 */
import { readFile } from "node:fs/promises";
import { computeEvaluationMetrics, dixonColesOutcome } from "../src/lib/dixon-coles.ts";

function parseArgs(argv) {
  const args = {
    source: "openligadb",
    league: "bl1",
    competition: "PL",
    season: null,
    file: null,
    warmup: 36,
    tune: false
  };
  for (const raw of argv) {
    if (raw === "--tune") args.tune = true;
    else if (raw.startsWith("--source=")) args.source = raw.slice(9).trim().toLowerCase();
    else if (raw.startsWith("--league=")) args.league = raw.slice(9).trim().toLowerCase();
    else if (raw.startsWith("--competition=")) args.competition = raw.slice(14).trim().toUpperCase();
    else if (raw.startsWith("--season=")) args.season = Number(raw.slice(9).trim()) || null;
    else if (raw.startsWith("--file=")) args.file = raw.slice(7).trim();
    else if (raw.startsWith("--warmup=")) args.warmup = Math.max(9, Number(raw.slice(9).trim()) || 36);
  }
  return args;
}

async function fetchJson(url, headers = {}) {
  const response = await fetch(url, {
    headers: { Accept: "application/json", ...headers },
    signal: AbortSignal.timeout(15_000)
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from ${url}`);
  }
  return response.json();
}

async function loadOpenLigaDbMatches(league, requestedSeason) {
  const currentYear = new Date().getUTCFullYear();
  const candidates = requestedSeason
    ? [requestedSeason]
    : [currentYear, currentYear - 1, currentYear - 2];

  let lastError = null;
  for (const season of candidates) {
    try {
      const url = `https://api.openligadb.de/getmatchdata/${encodeURIComponent(league)}/${season}`;
      const rows = await fetchJson(url);
      if (!Array.isArray(rows)) continue;

      const finished = [];
      for (const match of rows) {
        if (!match?.matchIsFinished) continue;
        const results = Array.isArray(match.matchResults) ? match.matchResults : [];
        const finalResult = results.find((r) => r?.resultTypeID === 2) ?? results.at(-1);
        if (!finalResult) continue;
        const homeGoals = Number(finalResult.pointsTeam1);
        const awayGoals = Number(finalResult.pointsTeam2);
        if (!Number.isFinite(homeGoals) || !Number.isFinite(awayGoals)) continue;
        finished.push({
          date: String(match.matchDateTimeUTC || match.matchDateTime || ""),
          homeTeam: String(match.team1?.teamName || "").trim(),
          awayTeam: String(match.team2?.teamName || "").trim(),
          homeGoals,
          awayGoals
        });
      }

      if (finished.length >= 60 || requestedSeason) {
        return {
          label: `OpenLigaDB ${league.toUpperCase()} ${season}/${String(season + 1).slice(-2)}`,
          matches: finished
        };
      }
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error("无法从 OpenLigaDB 获取足够的已完赛数据。");
}

async function loadFootballDataMatches(competition, requestedSeason) {
  const apiKey = process.env.FOOTBALL_DATA_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("缺少 FOOTBALL_DATA_API_KEY 环境变量（可先在 .env.local 配置或改用 --source=openligadb）。");
  }
  const currentYear = new Date().getUTCFullYear();
  const season = requestedSeason ?? (new Date().getUTCMonth() >= 7 ? currentYear : currentYear - 1);
  const url = `https://api.football-data.org/v4/competitions/${encodeURIComponent(competition)}/matches?season=${season}&status=FINISHED`;
  const payload = await fetchJson(url, { "X-Auth-Token": apiKey });
  const rows = Array.isArray(payload?.matches) ? payload.matches : [];
  const finished = rows
    .filter((m) => Number.isFinite(m?.score?.fullTime?.home) && Number.isFinite(m?.score?.fullTime?.away))
    .map((m) => ({
      date: String(m.utcDate || ""),
      homeTeam: String(m.homeTeam?.name || "").trim(),
      awayTeam: String(m.awayTeam?.name || "").trim(),
      homeGoals: Number(m.score.fullTime.home),
      awayGoals: Number(m.score.fullTime.away)
    }));
  return {
    label: `football-data.org ${competition} ${season}/${String(season + 1).slice(-2)}`,
    matches: finished
  };
}

async function loadLocalFileMatches(filePath) {
  const raw = await readFile(filePath, "utf8");
  const parsed = JSON.parse(raw);
  const rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.matches) ? parsed.matches : [];
  const finished = rows
    .filter((m) => m && m.homeTeam && m.awayTeam && Number.isFinite(Number(m.homeGoals)) && Number.isFinite(Number(m.awayGoals)))
    .map((m) => ({
      date: String(m.date || m.startsAt || ""),
      homeTeam: String(m.homeTeam).trim(),
      awayTeam: String(m.awayTeam).trim(),
      homeGoals: Number(m.homeGoals),
      awayGoals: Number(m.awayGoals)
    }));
  return { label: `Local JSON (${filePath})`, matches: finished };
}

function outcomeOf(homeGoals, awayGoals) {
  if (homeGoals > awayGoals) return "team_a";
  if (awayGoals > homeGoals) return "team_b";
  return "draw";
}

function runWalkForward(matches, params = {}) {
  const {
    warmup = 36,
    homeAdvantage = 0.16,
    rho = -0.13,
    decayHalfLifeDays = 35,
    priorWeight = 4.5,
    eloWeight = 1 / 850,
    eloK = 22
  } = params;

  const sorted = [...matches].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const history = new Map();
  const elos = new Map();
  let leagueGoalsTotal = 0;
  let leagueMatchesCount = 0;

  const uniformSamples = [];
  const homeBiasSamples = [];
  const modelSamples = [];

  const getElo = (team) => elos.get(team) ?? 1500;
  const getHistory = (team) => history.get(team) ?? [];

  function weightedRates(team, matchMs, expectedVenue, leagueAvg) {
    const list = getHistory(team);
    let wSum = 0;
    let gfSum = 0;
    let gaSum = 0;
    const teamElo = getElo(team);
    for (let i = list.length - 1; i >= Math.max(0, list.length - 16); i -= 1) {
      const item = list[i];
      const daysAgo = Number.isFinite(matchMs) && Number.isFinite(item.ms)
        ? Math.max(1, (matchMs - item.ms) / 86_400_000)
        : (list.length - i) * 7;
      const timeW = Math.exp((-Math.LN2 * daysAgo) / decayHalfLifeDays);
      const venueW = item.venue === expectedVenue ? 1.3 : 0.85;
      const oppGap = Math.max(-300, Math.min(300, item.opponentElo - teamElo));
      const adjFor = item.goalsFor * Math.exp(oppGap / 950);
      const adjAgainst = item.goalsAgainst * Math.exp(-oppGap / 950);
      const w = timeW * venueW;
      wSum += w;
      gfSum += adjFor * w;
      gaSum += adjAgainst * w;
    }
    const attack = (gfSum + priorWeight * leagueAvg) / (wSum + priorWeight);
    const defense = (gaSum + priorWeight * leagueAvg) / (wSum + priorWeight);
    return { attack, defense };
  }

  for (let idx = 0; idx < sorted.length; idx += 1) {
    const match = sorted[idx];
    const matchMs = Date.parse(match.date);
    const leagueAvg = leagueMatchesCount >= 10
      ? leagueGoalsTotal / (leagueMatchesCount * 2)
      : 1.38;

    const homeElo = getElo(match.homeTeam);
    const awayElo = getElo(match.awayTeam);
    const eloDiff = Math.max(-450, Math.min(450, homeElo - awayElo));

    if (idx >= warmup) {
      const homeRates = weightedRates(match.homeTeam, matchMs, "home", leagueAvg);
      const awayRates = weightedRates(match.awayTeam, matchMs, "away", leagueAvg);

      let lambdaHome = ((homeRates.attack * awayRates.defense) / leagueAvg) * Math.exp(homeAdvantage);
      let lambdaAway = ((awayRates.attack * homeRates.defense) / leagueAvg) * Math.exp(-homeAdvantage * 0.45);

      lambdaHome *= Math.exp(eloDiff * eloWeight * 0.55);
      lambdaAway *= Math.exp(-eloDiff * eloWeight * 0.55);

      const dc = dixonColesOutcome(lambdaHome, lambdaAway, { rho, decimals: 1 });
      const actual = outcomeOf(match.homeGoals, match.awayGoals);
      const actualTotalGoals = match.homeGoals + match.awayGoals;

      uniformSamples.push({
        probabilities: { teamA: 33.4, draw: 33.3, teamB: 33.3 },
        outcome: actual
      });
      homeBiasSamples.push({
        probabilities: { teamA: 45.0, draw: 27.0, teamB: 28.0 },
        outcome: actual
      });
      modelSamples.push({
        probabilities: dc.probabilities,
        outcome: actual,
        actualTotalGoals,
        predictedOver25: dc.over25
      });
    }

    // Online state update STRICTLY AFTER scoring (zero leakage)
    const homeList = history.get(match.homeTeam) ?? [];
    homeList.push({
      ms: matchMs,
      venue: "home",
      goalsFor: match.homeGoals,
      goalsAgainst: match.awayGoals,
      opponentElo: awayElo
    });
    history.set(match.homeTeam, homeList);

    const awayList = history.get(match.awayTeam) ?? [];
    awayList.push({
      ms: matchMs,
      venue: "away",
      goalsFor: match.awayGoals,
      goalsAgainst: match.homeGoals,
      opponentElo: homeElo
    });
    history.set(match.awayTeam, awayList);

    const expectedHome = 1 / (1 + 10 ** ((awayElo - (homeElo + 55)) / 400));
    const scoreHome = match.homeGoals > match.awayGoals ? 1 : match.homeGoals === match.awayGoals ? 0.5 : 0;
    const goalDiffBoost = 1 + Math.min(0.6, Math.max(0, Math.abs(match.homeGoals - match.awayGoals) - 1) * 0.25);
    const deltaElo = eloK * goalDiffBoost * (scoreHome - expectedHome);
    elos.set(match.homeTeam, homeElo + deltaElo);
    elos.set(match.awayTeam, awayElo - deltaElo);

    leagueGoalsTotal += match.homeGoals + match.awayGoals;
    leagueMatchesCount += 1;
  }

  return {
    totalMatches: sorted.length,
    evaluatedMatches: modelSamples.length,
    uniform: computeEvaluationMetrics(uniformSamples),
    homeBias: computeEvaluationMetrics(homeBiasSamples),
    model: computeEvaluationMetrics(modelSamples)
  };
}

function formatTableRow(name, m) {
  const over25 = m.over25Accuracy === null ? "  —  " : `${m.over25Accuracy.toFixed(1)}%`;
  return `${name.padEnd(26)} | ${m.rps.toFixed(4)} | ${m.brierScore.toFixed(4)} | ${m.logLoss.toFixed(4)} | ${m.accuracy.toFixed(1).padStart(5)}% | ${over25.padStart(6)}`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dataset = args.file
    ? await loadLocalFileMatches(args.file)
    : args.source === "football-data"
      ? await loadFootballDataMatches(args.competition, args.season)
      : await loadOpenLigaDbMatches(args.league, args.season);

  if (dataset.matches.length <= args.warmup + 5) {
    throw new Error(`样本量不足（仅 ${dataset.matches.length} 场完赛，warmup=${args.warmup}）。`);
  }

  const dates = dataset.matches.map((m) => m.date.slice(0, 10)).filter(Boolean).sort();
  const report = runWalkForward(dataset.matches, { warmup: args.warmup });

  console.log(`\n=== 足球胜负模型离线回测（严格时间滚动，无未来数据泄漏）===`);
  console.log(`数据集：${dataset.label}`);
  console.log(`时间跨度：${dates[0] ?? "?"} ~ ${dates.at(-1) ?? "?"}`);
  console.log(`总完赛场次：${report.totalMatches} 场（前 ${args.warmup} 场预热，正式评测 ${report.evaluatedMatches} 场）\n`);

  console.log("模型                       |  RPS ↓ | Brier↓ | LogL ↓ | 胜平负 | 大2.5球");
  console.log("---------------------------+--------+--------+--------+--------+-------");
  console.log(formatTableRow("Uniform (33/33/33)", report.uniform));
  console.log(formatTableRow("Home-Bias (45/27/28)", report.homeBias));
  console.log(formatTableRow("Dixon-Coles + Rolling Elo", report.model));

  const rpsGainVsUniform = ((report.uniform.rps - report.model.rps) / report.uniform.rps) * 100;
  const rpsGainVsHome = ((report.homeBias.rps - report.model.rps) / report.homeBias.rps) * 100;
  console.log(`\n相对均匀基准 RPS 改进：${rpsGainVsUniform >= 0 ? "+" : ""}${rpsGainVsUniform.toFixed(2)}%`);
  console.log(`相对主场先验 RPS 改进：${rpsGainVsHome >= 0 ? "+" : ""}${rpsGainVsHome.toFixed(2)}%`);

  console.log("\n概率校准分桶（预测概率越接近实际发生率越准）：");
  console.log("预测区间  | 样本数 | 预测均值 | 实际发生率 | 偏差");
  console.log("----------+--------+----------+------------+------");
  for (const bucket of report.model.calibrationBuckets) {
    const diff = bucket.actualRate - bucket.avgPredicted;
    const sign = diff >= 0 ? "+" : "";
    console.log(
      `${bucket.label.padEnd(9)} | ${String(bucket.count).padStart(6)} | ${bucket.avgPredicted.toFixed(1).padStart(7)}% | ${bucket.actualRate.toFixed(1).padStart(9)}% | ${sign}${diff.toFixed(1)}%`
    );
  }

  if (args.tune) {
    console.log("\n=== 参数网格寻优（按 RPS 最小）===");
    let best = null;
    for (const homeAdvantage of [0.14, 0.18, 0.22, 0.26]) {
      for (const rho of [-0.14, -0.11, -0.07]) {
        for (const decayHalfLifeDays of [18, 28, 42]) {
          const trial = runWalkForward(dataset.matches, {
            warmup: args.warmup,
            homeAdvantage,
            rho,
            decayHalfLifeDays
          });
          if (!best || trial.model.rps < best.rps) {
            best = { homeAdvantage, rho, decayHalfLifeDays, ...trial.model };
          }
        }
      }
    }
    if (best) {
      console.log(
        `最佳组合：homeAdvantage=${best.homeAdvantage}, rho=${best.rho}, decayHalfLifeDays=${best.decayHalfLifeDays}`
      );
      console.log(
        `寻优结果：RPS=${best.rps.toFixed(4)} | Brier=${best.brierScore.toFixed(4)} | LogLoss=${best.logLoss.toFixed(4)} | 命中率=${best.accuracy.toFixed(1)}%`
      );
    }
  }
}

main().catch((error) => {
  console.error("回测执行失败：", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
