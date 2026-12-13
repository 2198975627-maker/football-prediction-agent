import type { WorkflowStep } from "./schemas";
import type { TeamKind, TeamProfile } from "./workspace-ui-types";

export const defaultWorkflow: WorkflowStep[] = [
  { id: "validate-input", name: "输入校验", status: "pending", detail: "等待比赛参数。" },
  { id: "billing-authorized", name: "计费安全门", status: "pending", detail: "等待费用模式和上限。" },
  { id: "team-resolution", name: "球队识别", status: "pending", detail: "等待标准球队 ID。" },
  { id: "football-data", name: "结构化数据", status: "pending", detail: "等待球队、球员和事件数据源。" },
  { id: "player-matchups", name: "球员对位", status: "pending", detail: "等待逐人攻防、门将和点球模型。" },
  { id: "tactical-coach", name: "战术教练", status: "pending", detail: "等待打法克制链和教练调整模型。" },
  { id: "public-research", name: "公开资料搜索", status: "pending", detail: "等待公开来源。" },
  { id: "source-verification", name: "来源验证", status: "pending", detail: "等待可信度标记。" },
  { id: "prediction", name: "综合预测", status: "pending", detail: "等待概率生成。" },
  { id: "settlement", name: "成本结算", status: "pending", detail: "等待成本记录。" }
];

export const workflowEnglish: Record<string, { name: string; detail: string }> = {
  "validate-input": { name: "Input Validation", detail: "Validate fixture parameters and timing." },
  "billing-authorized": { name: "Billing Gate", detail: "Confirm billing mode and spending limit." },
  "team-resolution": { name: "Team Resolution", detail: "Resolve canonical team and fixture IDs." },
  "football-data": { name: "Structured Data", detail: "Load verified team, player and event data." },
  "player-matchups": { name: "Player Matchups", detail: "Compare individual attack, defence, keeper and penalty evidence." },
  "tactical-coach": { name: "Tactics & Coaches", detail: "Assess tactical counters and coaching adjustments." },
  "public-research": { name: "Public Research", detail: "Collect attributable public information." },
  "source-verification": { name: "Source Verification", detail: "Check freshness, conflicts and source confidence." },
  prediction: { name: "Prediction", detail: "Generate evidence-grounded probabilities." },
  settlement: { name: "Cost Settlement", detail: "Record actual model and provider costs." }
};

export const teamCatalog: TeamProfile[] = [
  {
    id: "club-mci",
    name: "Manchester City",
    kind: "club",
    league: "英超",
    country: "英格兰",
    continent: "欧洲",
    tier: "顶级",
    badge: "MC",
    attack: 91,
    defense: 84,
    form: 86,
    fitness: 78,
    possession: 89,
    press: 82,
    injurySafety: 76,
    xgFor: 2.28,
    xgAgainst: 0.94,
    recent: ["胜", "胜", "平", "胜", "负"],
    players: []
  },
  {
    id: "club-rma",
    name: "Real Madrid",
    kind: "club",
    league: "西甲",
    country: "西班牙",
    continent: "欧洲",
    tier: "顶级",
    badge: "RM",
    attack: 88,
    defense: 82,
    form: 84,
    fitness: 81,
    possession: 83,
    press: 78,
    injurySafety: 72,
    xgFor: 2.12,
    xgAgainst: 1.01,
    recent: ["胜", "平", "胜", "胜", "平"],
    players: []
  },
  {
    id: "club-ars",
    name: "Arsenal",
    kind: "club",
    league: "英超",
    country: "英格兰",
    continent: "欧洲",
    tier: "顶级",
    badge: "ARS",
    attack: 84,
    defense: 86,
    form: 82,
    fitness: 80,
    possession: 82,
    press: 87,
    injurySafety: 75,
    xgFor: 1.95,
    xgAgainst: 0.89,
    recent: ["胜", "胜", "胜", "平", "负"],
    players: []
  },
  {
    id: "club-liv",
    name: "Liverpool",
    kind: "club",
    league: "英超",
    country: "英格兰",
    continent: "欧洲",
    tier: "顶级",
    badge: "LIV",
    attack: 86,
    defense: 79,
    form: 81,
    fitness: 74,
    possession: 79,
    press: 91,
    injurySafety: 70,
    xgFor: 2.03,
    xgAgainst: 1.12,
    recent: ["胜", "负", "胜", "平", "胜"],
    players: []
  },
  {
    id: "club-bay",
    name: "Bayern Munich",
    kind: "club",
    league: "德甲",
    country: "德国",
    continent: "欧洲",
    tier: "顶级",
    badge: "FCB",
    attack: 89,
    defense: 80,
    form: 83,
    fitness: 77,
    possession: 84,
    press: 85,
    injurySafety: 74,
    xgFor: 2.21,
    xgAgainst: 1.05,
    recent: ["胜", "胜", "胜", "负", "平"],
    players: []
  },
  {
    id: "club-psg",
    name: "Paris Saint-Germain",
    kind: "club",
    league: "法甲",
    country: "法国",
    continent: "欧洲",
    tier: "一线",
    badge: "PSG",
    attack: 85,
    defense: 77,
    form: 80,
    fitness: 82,
    possession: 81,
    press: 76,
    injurySafety: 79,
    xgFor: 1.97,
    xgAgainst: 1.16,
    recent: ["平", "胜", "胜", "胜", "负"],
    players: []
  },
  {
    id: "nat-arg",
    name: "Argentina",
    kind: "national",
    league: "国家队",
    country: "阿根廷",
    continent: "南美洲",
    tier: "顶级",
    badge: "ARG",
    attack: 86,
    defense: 83,
    form: 88,
    fitness: 79,
    possession: 80,
    press: 75,
    injurySafety: 77,
    xgFor: 1.88,
    xgAgainst: 0.91,
    recent: ["胜", "胜", "胜", "平", "胜"],
    players: []
  },
  {
    id: "nat-fra",
    name: "France",
    kind: "national",
    league: "国家队",
    country: "法国",
    continent: "欧洲",
    tier: "顶级",
    badge: "FRA",
    attack: 87,
    defense: 84,
    form: 85,
    fitness: 80,
    possession: 77,
    press: 78,
    injurySafety: 73,
    xgFor: 1.93,
    xgAgainst: 0.95,
    recent: ["胜", "平", "胜", "胜", "负"],
    players: []
  },
  {
    id: "nat-bra",
    name: "Brazil",
    kind: "national",
    league: "国家队",
    country: "巴西",
    continent: "南美洲",
    tier: "顶级",
    badge: "BRA",
    attack: 84,
    defense: 78,
    form: 76,
    fitness: 75,
    possession: 82,
    press: 73,
    injurySafety: 68,
    xgFor: 1.74,
    xgAgainst: 1.08,
    recent: ["平", "负", "胜", "胜", "平"],
    players: []
  },
  {
    id: "nat-eng",
    name: "England",
    kind: "national",
    league: "国家队",
    country: "英格兰",
    continent: "欧洲",
    tier: "顶级",
    badge: "ENG",
    attack: 83,
    defense: 82,
    form: 79,
    fitness: 82,
    possession: 78,
    press: 80,
    injurySafety: 74,
    xgFor: 1.82,
    xgAgainst: 0.98,
    recent: ["胜", "平", "负", "胜", "胜"],
    players: []
  },
  {
    id: "nat-jpn",
    name: "Japan",
    kind: "national",
    league: "国家队",
    country: "日本",
    continent: "亚洲",
    tier: "竞争级",
    badge: "JPN",
    attack: 76,
    defense: 75,
    form: 81,
    fitness: 85,
    possession: 74,
    press: 82,
    injurySafety: 80,
    xgFor: 1.48,
    xgAgainst: 1.02,
    recent: ["胜", "胜", "平", "胜", "胜"],
    players: []
  },
  {
    id: "nat-chn",
    name: "China",
    kind: "national",
    league: "国家队",
    country: "中国",
    continent: "亚洲",
    tier: "发展级",
    badge: "CHN",
    attack: 61,
    defense: 64,
    form: 58,
    fitness: 73,
    possession: 60,
    press: 62,
    injurySafety: 76,
    xgFor: 0.92,
    xgAgainst: 1.46,
    recent: ["负", "平", "胜", "负", "平"],
    players: []
  }
];

export type CatalogTeamSeed = {
  id: string;
  name: string;
  kind: TeamKind;
  league: string;
  country: string;
  continent: string;
  tier: string;
  badge: string;
};

export const expandedTeamSeeds: CatalogTeamSeed[] = [
  { id: "club-che", name: "Chelsea", kind: "club", league: "英超", country: "英格兰", continent: "欧洲", tier: "一线", badge: "CHE" },
  { id: "club-mun", name: "Manchester United", kind: "club", league: "英超", country: "英格兰", continent: "欧洲", tier: "一线", badge: "MU" },
  { id: "club-tot", name: "Tottenham Hotspur", kind: "club", league: "英超", country: "英格兰", continent: "欧洲", tier: "一线", badge: "TOT" },
  { id: "club-new", name: "Newcastle United", kind: "club", league: "英超", country: "英格兰", continent: "欧洲", tier: "竞争级", badge: "NEW" },
  { id: "club-avl", name: "Aston Villa", kind: "club", league: "英超", country: "英格兰", continent: "欧洲", tier: "竞争级", badge: "AVL" },
  { id: "club-bar", name: "Barcelona", kind: "club", league: "西甲", country: "西班牙", continent: "欧洲", tier: "顶级", badge: "BAR" },
  { id: "club-atm", name: "Atletico Madrid", kind: "club", league: "西甲", country: "西班牙", continent: "欧洲", tier: "一线", badge: "ATM" },
  { id: "club-sev", name: "Sevilla", kind: "club", league: "西甲", country: "西班牙", continent: "欧洲", tier: "竞争级", badge: "SEV" },
  { id: "club-rso", name: "Real Sociedad", kind: "club", league: "西甲", country: "西班牙", continent: "欧洲", tier: "竞争级", badge: "RSO" },
  { id: "club-vil", name: "Villarreal", kind: "club", league: "西甲", country: "西班牙", continent: "欧洲", tier: "竞争级", badge: "VIL" },
  { id: "club-int", name: "Inter Milan", kind: "club", league: "意甲", country: "意大利", continent: "欧洲", tier: "顶级", badge: "INT" },
  { id: "club-acm", name: "AC Milan", kind: "club", league: "意甲", country: "意大利", continent: "欧洲", tier: "一线", badge: "ACM" },
  { id: "club-juv", name: "Juventus", kind: "club", league: "意甲", country: "意大利", continent: "欧洲", tier: "一线", badge: "JUV" },
  { id: "club-nap", name: "Napoli", kind: "club", league: "意甲", country: "意大利", continent: "欧洲", tier: "一线", badge: "NAP" },
  { id: "club-rom", name: "AS Roma", kind: "club", league: "意甲", country: "意大利", continent: "欧洲", tier: "竞争级", badge: "ROM" },
  { id: "club-dor", name: "Borussia Dortmund", kind: "club", league: "德甲", country: "德国", continent: "欧洲", tier: "一线", badge: "BVB" },
  { id: "club-rbl", name: "RB Leipzig", kind: "club", league: "德甲", country: "德国", continent: "欧洲", tier: "一线", badge: "RBL" },
  { id: "club-lev", name: "Bayer Leverkusen", kind: "club", league: "德甲", country: "德国", continent: "欧洲", tier: "顶级", badge: "B04" },
  { id: "club-efr", name: "Eintracht Frankfurt", kind: "club", league: "德甲", country: "德国", continent: "欧洲", tier: "竞争级", badge: "SGE" },
  { id: "club-om", name: "Marseille", kind: "club", league: "法甲", country: "法国", continent: "欧洲", tier: "一线", badge: "OM" },
  { id: "club-mon", name: "Monaco", kind: "club", league: "法甲", country: "法国", continent: "欧洲", tier: "一线", badge: "ASM" },
  { id: "club-lyo", name: "Lyon", kind: "club", league: "法甲", country: "法国", continent: "欧洲", tier: "竞争级", badge: "LYO" },
  { id: "club-lil", name: "Lille", kind: "club", league: "法甲", country: "法国", continent: "欧洲", tier: "竞争级", badge: "LIL" },
  { id: "club-ben", name: "Benfica", kind: "club", league: "葡超", country: "葡萄牙", continent: "欧洲", tier: "一线", badge: "BEN" },
  { id: "club-por", name: "Porto", kind: "club", league: "葡超", country: "葡萄牙", continent: "欧洲", tier: "一线", badge: "POR" },
  { id: "club-scp", name: "Sporting CP", kind: "club", league: "葡超", country: "葡萄牙", continent: "欧洲", tier: "一线", badge: "SCP" },
  { id: "club-aja", name: "Ajax", kind: "club", league: "荷甲", country: "荷兰", continent: "欧洲", tier: "一线", badge: "AJA" },
  { id: "club-psv", name: "PSV Eindhoven", kind: "club", league: "荷甲", country: "荷兰", continent: "欧洲", tier: "一线", badge: "PSV" },
  { id: "club-fey", name: "Feyenoord", kind: "club", league: "荷甲", country: "荷兰", continent: "欧洲", tier: "一线", badge: "FEY" },
  { id: "club-hil", name: "Al Hilal", kind: "club", league: "沙特联", country: "沙特阿拉伯", continent: "亚洲", tier: "一线", badge: "HIL" },
  { id: "club-nas", name: "Al Nassr", kind: "club", league: "沙特联", country: "沙特阿拉伯", continent: "亚洲", tier: "一线", badge: "NAS" },
  { id: "club-shp", name: "Shanghai Port", kind: "club", league: "中超", country: "中国", continent: "亚洲", tier: "竞争级", badge: "SIPG" },
  { id: "club-sdt", name: "Shandong Taishan", kind: "club", league: "中超", country: "中国", continent: "亚洲", tier: "竞争级", badge: "SDT" },
  { id: "club-bjg", name: "Beijing Guoan", kind: "club", league: "中超", country: "中国", continent: "亚洲", tier: "竞争级", badge: "BJG" },
  { id: "club-shs", name: "Shanghai Shenhua", kind: "club", league: "中超", country: "中国", continent: "亚洲", tier: "竞争级", badge: "SHS" },
  { id: "club-vko", name: "Vissel Kobe", kind: "club", league: "J1 League", country: "日本", continent: "亚洲", tier: "竞争级", badge: "VK" },
  { id: "club-ura", name: "Urawa Red Diamonds", kind: "club", league: "J1 League", country: "日本", continent: "亚洲", tier: "竞争级", badge: "URD" },
  { id: "club-yfm", name: "Yokohama F. Marinos", kind: "club", league: "J1 League", country: "日本", continent: "亚洲", tier: "竞争级", badge: "YFM" },
  { id: "club-uls", name: "Ulsan HD", kind: "club", league: "K League 1", country: "韩国", continent: "亚洲", tier: "竞争级", badge: "ULS" },
  { id: "club-jbk", name: "Jeonbuk Hyundai Motors", kind: "club", league: "K League 1", country: "韩国", continent: "亚洲", tier: "竞争级", badge: "JEO" },
  { id: "club-mia", name: "Inter Miami", kind: "club", league: "MLS", country: "美国", continent: "北美洲", tier: "竞争级", badge: "MIA" },
  { id: "nat-esp", name: "Spain", kind: "national", league: "国家队", country: "西班牙", continent: "欧洲", tier: "顶级", badge: "ESP" },
  { id: "nat-ger", name: "Germany", kind: "national", league: "国家队", country: "德国", continent: "欧洲", tier: "顶级", badge: "GER" },
  { id: "nat-por", name: "Portugal", kind: "national", league: "国家队", country: "葡萄牙", continent: "欧洲", tier: "顶级", badge: "POR" },
  { id: "nat-ned", name: "Netherlands", kind: "national", league: "国家队", country: "荷兰", continent: "欧洲", tier: "顶级", badge: "NED" },
  { id: "nat-ita", name: "Italy", kind: "national", league: "国家队", country: "意大利", continent: "欧洲", tier: "一线", badge: "ITA" },
  { id: "nat-bel", name: "Belgium", kind: "national", league: "国家队", country: "比利时", continent: "欧洲", tier: "一线", badge: "BEL" },
  { id: "nat-cro", name: "Croatia", kind: "national", league: "国家队", country: "克罗地亚", continent: "欧洲", tier: "一线", badge: "CRO" },
  { id: "nat-uru", name: "Uruguay", kind: "national", league: "国家队", country: "乌拉圭", continent: "南美洲", tier: "一线", badge: "URU" },
  { id: "nat-col", name: "Colombia", kind: "national", league: "国家队", country: "哥伦比亚", continent: "南美洲", tier: "一线", badge: "COL" },
  { id: "nat-mex", name: "Mexico", kind: "national", league: "国家队", country: "墨西哥", continent: "北美洲", tier: "竞争级", badge: "MEX" },
  { id: "nat-usa", name: "United States", kind: "national", league: "国家队", country: "美国", continent: "北美洲", tier: "竞争级", badge: "USA" },
  { id: "nat-mar", name: "Morocco", kind: "national", league: "国家队", country: "摩洛哥", continent: "非洲", tier: "一线", badge: "MAR" },
  { id: "nat-sen", name: "Senegal", kind: "national", league: "国家队", country: "塞内加尔", continent: "非洲", tier: "竞争级", badge: "SEN" },
  { id: "nat-kor", name: "South Korea", kind: "national", league: "国家队", country: "韩国", continent: "亚洲", tier: "竞争级", badge: "KOR" },
  { id: "nat-aus", name: "Australia", kind: "national", league: "国家队", country: "澳大利亚", continent: "亚洲", tier: "竞争级", badge: "AUS" },
  { id: "nat-irn", name: "Iran", kind: "national", league: "国家队", country: "伊朗", continent: "亚洲", tier: "竞争级", badge: "IRN" }
];

export function createCatalogTeam(seedTeam: CatalogTeamSeed, index: number): TeamProfile {
  const seed = Array.from(seedTeam.name).reduce((total, char) => total + char.charCodeAt(0), index * 13);
  const tierBoost = seedTeam.tier === "顶级" ? 10 : seedTeam.tier === "一线" ? 6 : seedTeam.tier === "竞争级" ? 2 : 0;
  const base = seedTeam.kind === "national" ? 64 : 66;

  return {
    ...seedTeam,
    attack: Math.min(92, base + tierBoost + (seed % 13)),
    defense: Math.min(90, base + tierBoost + ((seed >> 2) % 12)),
    form: Math.min(88, 60 + tierBoost + ((seed >> 3) % 18)),
    fitness: Math.min(90, 62 + tierBoost + ((seed >> 4) % 18)),
    possession: Math.min(90, 60 + tierBoost + ((seed >> 5) % 19)),
    press: Math.min(90, 58 + tierBoost + ((seed >> 6) % 20)),
    injurySafety: Math.min(88, 62 + ((seed >> 7) % 20)),
    xgFor: Number((1.05 + tierBoost / 18 + (seed % 72) / 100).toFixed(2)),
    xgAgainst: Number((0.78 + ((seed >> 3) % 76) / 100).toFixed(2)),
    recent: Array.from({ length: 5 }, (_, recentIndex) => ["胜", "平", "负", "胜", "胜"][(seed + recentIndex) % 5]),
    players: []
  };
}

export const expandedTeamCatalog = expandedTeamSeeds.map(createCatalogTeam);
export const baseTeamCatalog = [...teamCatalog, ...expandedTeamCatalog];

export const sampleMatches = [
  { teamA: "Manchester City", teamB: "Real Madrid", competition: "俱乐部杯赛" },
  { teamA: "Argentina", teamB: "France", competition: "国家队赛事" },
  { teamA: "Arsenal", teamB: "Liverpool", competition: "英超" }
];

export const samplePlayerCsv = `name,role,status,form,goals,assists,defense,minutes,note
核心前锋,Forward,ready,88,10,4,42,86,近期进攻参与度高
组织中场,Midfielder,ready,82,2,8,64,84,传球和节奏控制稳定
防守中场,Midfielder,doubt,74,1,3,81,62,轻微疲劳，赛前待评估
中后卫,Defender,ready,79,1,1,88,91,防空和解围稳定
门将,Goalkeeper,ready,83,0,0,76,100,扑救状态良好`;

export function currency(cents: number) {
  return `¥${(cents / 100).toFixed(2)}`;
}

export function preciseCurrency(cents: number) {
  const yuan = cents / 100;
  return `¥${yuan.toFixed(yuan > 0 && yuan < 0.01 ? 4 : 2)}`;
}

export function unique(values: string[]) {
  return Array.from(new Set(values)).sort((a, b) => a.localeCompare(b, "zh-CN"));
}

