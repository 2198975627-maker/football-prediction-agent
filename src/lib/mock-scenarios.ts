import type { FixtureSchedule, ScheduledFixture } from "./fixture-types";

export type MockTeamProfile = {
  id: string;
  canonicalName: string;
  nameZh: string;
  kind: "club" | "national";
  league: string;
  country: string;
  elo: number;
  aliases: string[];
  rating: {
    attack: number;
    defense: number;
    form: number;
    fitness: number;
    possession: number;
    press: number;
  };
};

export type MockDemoScenario = {
  id: string;
  competition: string;
  country: string;
  round: string;
  venue: string;
  teamA: string;
  teamB: string;
};

export const LEAGUE_TIER_ELO: Array<{ match: RegExp; elo: number; label: string }> = [
  { match: /英超|premier league|epl/i, elo: 1765, label: "英超" },
  { match: /欧冠|champions league|ucl/i, elo: 1810, label: "欧冠" },
  { match: /欧联|europa league|uel/i, elo: 1715, label: "欧联" },
  { match: /西甲|la liga|laliga/i, elo: 1730, label: "西甲" },
  { match: /意甲|serie a/i, elo: 1715, label: "意甲" },
  { match: /德甲|bundesliga/i, elo: 1710, label: "德甲" },
  { match: /法甲|ligue 1/i, elo: 1675, label: "法甲" },
  { match: /葡超|primeira liga|liga portugal/i, elo: 1625, label: "葡超" },
  { match: /荷甲|eredivisie/i, elo: 1610, label: "荷甲" },
  { match: /英冠|championship/i, elo: 1585, label: "英冠" },
  { match: /沙特|saudi/i, elo: 1540, label: "沙特联" },
  { match: /美职|mls|major league soccer/i, elo: 1525, label: "美职联" },
  { match: /中超|chinese super league|csl/i, elo: 1435, label: "中超" },
  { match: /世界杯|欧洲杯|美洲杯|亚洲杯|国家队|world cup|euro|international|nations league/i, elo: 1720, label: "国家队" }
];

export function inferLeagueBaselineElo(leagueOrCompetition?: string | null): number {
  const text = (leagueOrCompetition ?? "").trim();
  if (!text) return 1640;
  for (const tier of LEAGUE_TIER_ELO) {
    if (tier.match.test(text)) return tier.elo;
  }
  return 1640;
}

const teams: MockTeamProfile[] = [
  // 英超 / Premier League
  { id: "mci", canonicalName: "Manchester City", nameZh: "曼城", kind: "club", league: "英超", country: "英格兰", elo: 1965, aliases: ["Man City", "Man. City", "曼城"], rating: { attack: 90, defense: 86, form: 84, fitness: 82, possession: 91, press: 88 } },
  { id: "liv", canonicalName: "Liverpool", nameZh: "利物浦", kind: "club", league: "英超", country: "英格兰", elo: 1960, aliases: ["Liverpool FC", "利物浦"], rating: { attack: 89, defense: 85, form: 87, fitness: 85, possession: 84, press: 91 } },
  { id: "ars", canonicalName: "Arsenal", nameZh: "阿森纳", kind: "club", league: "英超", country: "英格兰", elo: 1945, aliases: ["Arsenal FC", "枪手", "阿森纳"], rating: { attack: 87, defense: 89, form: 86, fitness: 84, possession: 86, press: 88 } },
  { id: "che", canonicalName: "Chelsea", nameZh: "切尔西", kind: "club", league: "英超", country: "英格兰", elo: 1855, aliases: ["Chelsea FC", "蓝军", "切尔西"], rating: { attack: 84, defense: 81, form: 82, fitness: 83, possession: 84, press: 83 } },
  { id: "avl", canonicalName: "Aston Villa", nameZh: "阿斯顿维拉", kind: "club", league: "英超", country: "英格兰", elo: 1840, aliases: ["Villa", "阿斯顿维拉", "维拉"], rating: { attack: 83, defense: 81, form: 82, fitness: 82, possession: 79, press: 81 } },
  { id: "new", canonicalName: "Newcastle United", nameZh: "纽卡斯尔联", kind: "club", league: "英超", country: "英格兰", elo: 1845, aliases: ["Newcastle", "纽卡斯尔", "纽卡斯尔联", "纽卡"], rating: { attack: 83, defense: 82, form: 82, fitness: 83, possession: 78, press: 86 } },
  { id: "tot", canonicalName: "Tottenham Hotspur", nameZh: "热刺", kind: "club", league: "英超", country: "英格兰", elo: 1815, aliases: ["Tottenham", "Spurs", "托特纳姆热刺", "热刺"], rating: { attack: 84, defense: 77, form: 78, fitness: 80, possession: 82, press: 85 } },
  { id: "mun", canonicalName: "Manchester United", nameZh: "曼联", kind: "club", league: "英超", country: "英格兰", elo: 1805, aliases: ["Man United", "Man Utd", "曼彻斯特联", "曼联"], rating: { attack: 80, defense: 79, form: 77, fitness: 80, possession: 78, press: 79 } },
  { id: "bha", canonicalName: "Brighton & Hove Albion", nameZh: "布莱顿", kind: "club", league: "英超", country: "英格兰", elo: 1795, aliases: ["Brighton", "Brighton and Hove Albion", "布莱顿"], rating: { attack: 80, defense: 78, form: 80, fitness: 82, possession: 82, press: 83 } },
  { id: "nfo", canonicalName: "Nottingham Forest", nameZh: "诺丁汉森林", kind: "club", league: "英超", country: "英格兰", elo: 1790, aliases: ["Forest", "诺丁汉森林"], rating: { attack: 79, defense: 82, form: 81, fitness: 82, possession: 70, press: 77 } },
  { id: "ful", canonicalName: "Fulham", nameZh: "富勒姆", kind: "club", league: "英超", country: "英格兰", elo: 1775, aliases: ["Fulham FC", "富勒姆"], rating: { attack: 78, defense: 78, form: 78, fitness: 81, possession: 77, press: 79 } },
  { id: "bre", canonicalName: "Brentford", nameZh: "布伦特福德", kind: "club", league: "英超", country: "英格兰", elo: 1770, aliases: ["Brentford FC", "布伦特福德"], rating: { attack: 80, defense: 76, form: 78, fitness: 82, possession: 73, press: 81 } },
  { id: "bou", canonicalName: "Bournemouth", nameZh: "伯恩茅斯", kind: "club", league: "英超", country: "英格兰", elo: 1785, aliases: ["AFC Bournemouth", "伯恩茅斯"], rating: { attack: 80, defense: 78, form: 80, fitness: 83, possession: 75, press: 86 } },
  { id: "cry", canonicalName: "Crystal Palace", nameZh: "水晶宫", kind: "club", league: "英超", country: "英格兰", elo: 1765, aliases: ["Palace", "水晶宫"], rating: { attack: 77, defense: 79, form: 78, fitness: 81, possession: 73, press: 80 } },
  { id: "eve", canonicalName: "Everton", nameZh: "埃弗顿", kind: "club", league: "英超", country: "英格兰", elo: 1745, aliases: ["Everton FC", "埃弗顿"], rating: { attack: 74, defense: 80, form: 76, fitness: 81, possession: 69, press: 76 } },
  { id: "whu", canonicalName: "West Ham United", nameZh: "西汉姆联", kind: "club", league: "英超", country: "英格兰", elo: 1745, aliases: ["West Ham", "西汉姆", "西汉姆联"], rating: { attack: 77, defense: 76, form: 75, fitness: 80, possession: 74, press: 75 } },

  // 西甲 / La Liga
  { id: "rma", canonicalName: "Real Madrid", nameZh: "皇家马德里", kind: "club", league: "西甲", country: "西班牙", elo: 1970, aliases: ["Real Madrid CF", "皇马", "皇家马德里"], rating: { attack: 92, defense: 86, form: 89, fitness: 84, possession: 87, press: 82 } },
  { id: "bar", canonicalName: "Barcelona", nameZh: "巴塞罗那", kind: "club", league: "西甲", country: "西班牙", elo: 1945, aliases: ["FC Barcelona", "巴萨", "巴塞罗那"], rating: { attack: 90, defense: 83, form: 87, fitness: 83, possession: 91, press: 88 } },
  { id: "atm", canonicalName: "Atletico Madrid", nameZh: "马德里竞技", kind: "club", league: "西甲", country: "西班牙", elo: 1895, aliases: ["Atlético Madrid", "Atletico de Madrid", "马竞", "马德里竞技"], rating: { attack: 85, defense: 88, form: 85, fitness: 85, possession: 79, press: 84 } },
  { id: "ath", canonicalName: "Athletic Bilbao", nameZh: "毕尔巴鄂竞技", kind: "club", league: "西甲", country: "西班牙", elo: 1825, aliases: ["Athletic Club", "毕尔巴鄂", "毕尔巴鄂竞技"], rating: { attack: 81, defense: 83, form: 82, fitness: 84, possession: 78, press: 85 } },
  { id: "vil", canonicalName: "Villarreal", nameZh: "比利亚雷亚尔", kind: "club", league: "西甲", country: "西班牙", elo: 1805, aliases: ["Villarreal CF", "比利亚雷亚尔", "黄潜"], rating: { attack: 82, defense: 78, form: 80, fitness: 81, possession: 80, press: 79 } },
  { id: "rso", canonicalName: "Real Sociedad", nameZh: "皇家社会", kind: "club", league: "西甲", country: "西班牙", elo: 1795, aliases: ["Sociedad", "皇家社会"], rating: { attack: 79, defense: 82, form: 78, fitness: 82, possession: 82, press: 83 } },
  { id: "bet", canonicalName: "Real Betis", nameZh: "皇家贝蒂斯", kind: "club", league: "西甲", country: "西班牙", elo: 1785, aliases: ["Betis", "贝蒂斯", "皇家贝蒂斯"], rating: { attack: 79, defense: 79, form: 79, fitness: 81, possession: 80, press: 79 } },
  { id: "sev", canonicalName: "Sevilla", nameZh: "塞维利亚", kind: "club", league: "西甲", country: "西班牙", elo: 1745, aliases: ["Sevilla FC", "塞维利亚"], rating: { attack: 76, defense: 77, form: 75, fitness: 80, possession: 77, press: 78 } },

  // 意甲 / Serie A
  { id: "int", canonicalName: "Inter Milan", nameZh: "国际米兰", kind: "club", league: "意甲", country: "意大利", elo: 1935, aliases: ["Internazionale", "FC Internazionale Milano", "Inter", "国际米兰", "国米"], rating: { attack: 87, defense: 89, form: 87, fitness: 84, possession: 82, press: 83 } },
  { id: "nap", canonicalName: "Napoli", nameZh: "那不勒斯", kind: "club", league: "意甲", country: "意大利", elo: 1870, aliases: ["SSC Napoli", "那不勒斯"], rating: { attack: 84, defense: 86, form: 84, fitness: 84, possession: 82, press: 82 } },
  { id: "ata", canonicalName: "Atalanta", nameZh: "亚特兰大", kind: "club", league: "意甲", country: "意大利", elo: 1875, aliases: ["Atalanta BC", "亚特兰大"], rating: { attack: 86, defense: 82, form: 85, fitness: 85, possession: 80, press: 88 } },
  { id: "juv", canonicalName: "Juventus", nameZh: "尤文图斯", kind: "club", league: "意甲", country: "意大利", elo: 1850, aliases: ["Juventus FC", "尤文图斯", "尤文"], rating: { attack: 82, defense: 87, form: 81, fitness: 84, possession: 79, press: 80 } },
  { id: "acm", canonicalName: "AC Milan", nameZh: "AC米兰", kind: "club", league: "意甲", country: "意大利", elo: 1840, aliases: ["Milan", "AC米兰", "米兰"], rating: { attack: 83, defense: 81, form: 80, fitness: 82, possession: 81, press: 82 } },
  { id: "rom", canonicalName: "AS Roma", nameZh: "罗马", kind: "club", league: "意甲", country: "意大利", elo: 1805, aliases: ["Roma", "罗马"], rating: { attack: 80, defense: 81, form: 79, fitness: 81, possession: 79, press: 79 } },
  { id: "laz", canonicalName: "Lazio", nameZh: "拉齐奥", kind: "club", league: "意甲", country: "意大利", elo: 1810, aliases: ["SS Lazio", "拉齐奥"], rating: { attack: 81, defense: 80, form: 80, fitness: 82, possession: 79, press: 82 } },
  { id: "fio", canonicalName: "Fiorentina", nameZh: "佛罗伦萨", kind: "club", league: "意甲", country: "意大利", elo: 1790, aliases: ["ACF Fiorentina", "佛罗伦萨"], rating: { attack: 79, defense: 80, form: 79, fitness: 81, possession: 80, press: 81 } },
  { id: "bol", canonicalName: "Bologna", nameZh: "博洛尼亚", kind: "club", league: "意甲", country: "意大利", elo: 1785, aliases: ["Bologna FC", "博洛尼亚"], rating: { attack: 78, defense: 81, form: 80, fitness: 82, possession: 81, press: 83 } },

  // 德甲 / Bundesliga
  { id: "bay", canonicalName: "Bayern Munich", nameZh: "拜仁慕尼黑", kind: "club", league: "德甲", country: "德国", elo: 1945, aliases: ["FC Bayern München", "FC Bayern Munich", "Bayern München", "Bayern", "拜仁", "拜仁慕尼黑"], rating: { attack: 91, defense: 84, form: 88, fitness: 86, possession: 88, press: 90 } },
  { id: "lev", canonicalName: "Bayer Leverkusen", nameZh: "勒沃库森", kind: "club", league: "德甲", country: "德国", elo: 1900, aliases: ["Bayer 04 Leverkusen", "Leverkusen", "勒沃库森", "药厂"], rating: { attack: 87, defense: 85, form: 86, fitness: 85, possession: 86, press: 87 } },
  { id: "bvb", canonicalName: "Borussia Dortmund", nameZh: "多特蒙德", kind: "club", league: "德甲", country: "德国", elo: 1845, aliases: ["Dortmund", "BVB", "多特蒙德", "多特"], rating: { attack: 85, defense: 80, form: 82, fitness: 84, possession: 81, press: 85 } },
  { id: "rbl", canonicalName: "RB Leipzig", nameZh: "RB莱比锡", kind: "club", league: "德甲", country: "德国", elo: 1840, aliases: ["Leipzig", "莱比锡", "RB莱比锡"], rating: { attack: 84, defense: 82, form: 81, fitness: 84, possession: 80, press: 87 } },
  { id: "sge", canonicalName: "Eintracht Frankfurt", nameZh: "法兰克福", kind: "club", league: "德甲", country: "德国", elo: 1810, aliases: ["Frankfurt", "法兰克福"], rating: { attack: 82, defense: 79, form: 81, fitness: 83, possession: 77, press: 83 } },
  { id: "vfb", canonicalName: "VfB Stuttgart", nameZh: "斯图加特", kind: "club", league: "德甲", country: "德国", elo: 1805, aliases: ["Stuttgart", "斯图加特"], rating: { attack: 82, defense: 79, form: 80, fitness: 83, possession: 82, press: 84 } },
  { id: "scf", canonicalName: "SC Freiburg", nameZh: "弗赖堡", kind: "club", league: "德甲", country: "德国", elo: 1765, aliases: ["Freiburg", "弗赖堡"], rating: { attack: 77, defense: 79, form: 78, fitness: 82, possession: 75, press: 80 } },
  { id: "bmg", canonicalName: "Borussia Mönchengladbach", nameZh: "门兴格拉德巴赫", kind: "club", league: "德甲", country: "德国", elo: 1735, aliases: ["Borussia Monchengladbach", "Gladbach", "门兴", "门兴格拉德巴赫"], rating: { attack: 77, defense: 75, form: 75, fitness: 80, possession: 76, press: 77 } },
  { id: "tsg", canonicalName: "TSG Hoffenheim", nameZh: "霍芬海姆", kind: "club", league: "德甲", country: "德国", elo: 1720, aliases: ["Hoffenheim", "TSG 1899 Hoffenheim", "霍芬海姆"], rating: { attack: 76, defense: 74, form: 74, fitness: 80, possession: 75, press: 78 } },
  { id: "fcu", canonicalName: "1. FC Union Berlin", nameZh: "柏林联合", kind: "club", league: "德甲", country: "德国", elo: 1725, aliases: ["Union Berlin", "柏林联合"], rating: { attack: 74, defense: 79, form: 75, fitness: 82, possession: 69, press: 78 } },

  // 法甲 / Ligue 1
  { id: "psg", canonicalName: "Paris Saint-Germain", nameZh: "巴黎圣日耳曼", kind: "club", league: "法甲", country: "法国", elo: 1935, aliases: ["PSG", "Paris SG", "巴黎圣日耳曼", "巴黎"], rating: { attack: 91, defense: 85, form: 89, fitness: 86, possession: 89, press: 88 } },
  { id: "asm", canonicalName: "AS Monaco", nameZh: "摩纳哥", kind: "club", league: "法甲", country: "法国", elo: 1805, aliases: ["Monaco", "摩纳哥"], rating: { attack: 82, defense: 79, form: 81, fitness: 83, possession: 80, press: 84 } },
  { id: "om", canonicalName: "Marseille", nameZh: "马赛", kind: "club", league: "法甲", country: "法国", elo: 1795, aliases: ["Olympique Marseille", "Olympique de Marseille", "马赛"], rating: { attack: 81, defense: 79, form: 80, fitness: 82, possession: 79, press: 83 } },
  { id: "los", canonicalName: "Lille", nameZh: "里尔", kind: "club", league: "法甲", country: "法国", elo: 1795, aliases: ["LOSC Lille", "LOSC", "里尔"], rating: { attack: 80, defense: 81, form: 80, fitness: 82, possession: 80, press: 82 } },
  { id: "ol", canonicalName: "Olympique Lyonnais", nameZh: "里昂", kind: "club", league: "法甲", country: "法国", elo: 1775, aliases: ["Lyon", "里昂"], rating: { attack: 80, defense: 77, form: 78, fitness: 81, possession: 79, press: 79 } },

  // 葡超 / 荷甲
  { id: "scp", canonicalName: "Sporting CP", nameZh: "葡萄牙体育", kind: "club", league: "葡超", country: "葡萄牙", elo: 1835, aliases: ["Sporting Lisbon", "葡萄牙体育", "里斯本竞技"], rating: { attack: 85, defense: 82, form: 85, fitness: 84, possession: 83, press: 85 } },
  { id: "ben", canonicalName: "Benfica", nameZh: "本菲卡", kind: "club", league: "葡超", country: "葡萄牙", elo: 1820, aliases: ["SL Benfica", "本菲卡"], rating: { attack: 83, defense: 82, form: 82, fitness: 83, possession: 83, press: 84 } },
  { id: "por", canonicalName: "FC Porto", nameZh: "波尔图", kind: "club", league: "葡超", country: "葡萄牙", elo: 1805, aliases: ["Porto", "波尔图"], rating: { attack: 81, defense: 83, form: 80, fitness: 83, possession: 80, press: 83 } },
  { id: "psv", canonicalName: "PSV Eindhoven", nameZh: "埃因霍温", kind: "club", league: "荷甲", country: "荷兰", elo: 1815, aliases: ["PSV", "埃因霍温"], rating: { attack: 84, defense: 80, form: 83, fitness: 83, possession: 83, press: 84 } },
  { id: "fey", canonicalName: "Feyenoord", nameZh: "费耶诺德", kind: "club", league: "荷甲", country: "荷兰", elo: 1785, aliases: ["费耶诺德"], rating: { attack: 81, defense: 80, form: 80, fitness: 83, possession: 80, press: 84 } },
  { id: "aja", canonicalName: "Ajax", nameZh: "阿贾克斯", kind: "club", league: "荷甲", country: "荷兰", elo: 1775, aliases: ["AFC Ajax", "阿贾克斯"], rating: { attack: 80, defense: 78, form: 79, fitness: 82, possession: 84, press: 82 } },

  // 中超 / 沙特联 / 美职联（区分联赛 Elo 基准）
  { id: "shp", canonicalName: "Shanghai Port", nameZh: "上海海港", kind: "club", league: "中超", country: "中国", elo: 1515, aliases: ["Shanghai SIPG", "上海海港", "上海上港"], rating: { attack: 81, defense: 76, form: 84, fitness: 81, possession: 80, press: 78 } },
  { id: "shs", canonicalName: "Shanghai Shenhua", nameZh: "上海申花", kind: "club", league: "中超", country: "中国", elo: 1505, aliases: ["申花", "上海申花"], rating: { attack: 79, defense: 79, form: 83, fitness: 82, possession: 77, press: 80 } },
  { id: "sdt", canonicalName: "Shandong Taishan", nameZh: "山东泰山", kind: "club", league: "中超", country: "中国", elo: 1490, aliases: ["山东泰山", "山东鲁能"], rating: { attack: 79, defense: 77, form: 80, fitness: 82, possession: 76, press: 79 } },
  { id: "bjg", canonicalName: "Beijing Guoan", nameZh: "北京国安", kind: "club", league: "中超", country: "中国", elo: 1485, aliases: ["国安", "北京国安"], rating: { attack: 79, defense: 75, form: 79, fitness: 80, possession: 78, press: 77 } },
  { id: "cdr", canonicalName: "Chengdu Rongcheng", nameZh: "成都蓉城", kind: "club", league: "中超", country: "中国", elo: 1490, aliases: ["蓉城", "成都蓉城"], rating: { attack: 79, defense: 77, form: 81, fitness: 82, possession: 76, press: 80 } },
  { id: "hil", canonicalName: "Al Hilal", nameZh: "利雅得新月", kind: "club", league: "沙特联", country: "沙特阿拉伯", elo: 1690, aliases: ["Al-Hilal", "利雅得新月"], rating: { attack: 85, defense: 81, form: 87, fitness: 84, possession: 84, press: 82 } },
  { id: "nas", canonicalName: "Al Nassr", nameZh: "利雅得胜利", kind: "club", league: "沙特联", country: "沙特阿拉伯", elo: 1650, aliases: ["Al-Nassr", "利雅得胜利"], rating: { attack: 84, defense: 76, form: 82, fitness: 81, possession: 82, press: 78 } },
  { id: "itt", canonicalName: "Al Ittihad", nameZh: "吉达联合", kind: "club", league: "沙特联", country: "沙特阿拉伯", elo: 1645, aliases: ["Al-Ittihad", "吉达联合"], rating: { attack: 83, defense: 78, form: 83, fitness: 82, possession: 80, press: 79 } },
  { id: "mia", canonicalName: "Inter Miami", nameZh: "迈阿密国际", kind: "club", league: "美职联", country: "美国", elo: 1605, aliases: ["Inter Miami CF", "迈阿密国际"], rating: { attack: 82, defense: 73, form: 80, fitness: 78, possession: 79, press: 72 } },
  { id: "laf", canonicalName: "Los Angeles FC", nameZh: "洛杉矶FC", kind: "club", league: "美职联", country: "美国", elo: 1595, aliases: ["LAFC", "洛杉矶FC"], rating: { attack: 80, defense: 77, form: 81, fitness: 83, possession: 76, press: 82 } },

  // 国家队 / National Teams
  { id: "arg", canonicalName: "Argentina", nameZh: "阿根廷", kind: "national", league: "国家队", country: "阿根廷", elo: 2050, aliases: ["Argentina National Team", "阿根廷", "阿根廷国家队"], rating: { attack: 89, defense: 88, form: 89, fitness: 84, possession: 86, press: 83 } },
  { id: "esp", canonicalName: "Spain", nameZh: "西班牙", kind: "national", league: "国家队", country: "西班牙", elo: 2045, aliases: ["Spain National Team", "西班牙", "西班牙国家队"], rating: { attack: 89, defense: 87, form: 90, fitness: 86, possession: 91, press: 88 } },
  { id: "fra", canonicalName: "France", nameZh: "法国", kind: "national", league: "国家队", country: "法国", elo: 2025, aliases: ["France National Team", "法国", "法国国家队"], rating: { attack: 90, defense: 87, form: 86, fitness: 86, possession: 83, press: 85 } },
  { id: "eng", canonicalName: "England", nameZh: "英格兰", kind: "national", league: "国家队", country: "英格兰", elo: 1995, aliases: ["England National Team", "英格兰", "英格兰国家队"], rating: { attack: 87, defense: 86, form: 85, fitness: 85, possession: 84, press: 83 } },
  { id: "ger", canonicalName: "Germany", nameZh: "德国", kind: "national", league: "国家队", country: "德国", elo: 1985, aliases: ["Germany National Team", "德国", "德国国家队"], rating: { attack: 87, defense: 85, form: 86, fitness: 85, possession: 86, press: 86 } },
  { id: "bra", canonicalName: "Brazil", nameZh: "巴西", kind: "national", league: "国家队", country: "巴西", elo: 1965, aliases: ["Brazil National Team", "巴西", "巴西国家队"], rating: { attack: 88, defense: 83, form: 82, fitness: 84, possession: 85, press: 82 } },
  { id: "prt", canonicalName: "Portugal", nameZh: "葡萄牙", kind: "national", league: "国家队", country: "葡萄牙", elo: 1975, aliases: ["Portugal National Team", "葡萄牙", "葡萄牙国家队"], rating: { attack: 87, defense: 85, form: 85, fitness: 84, possession: 86, press: 83 } },
  { id: "ned", canonicalName: "Netherlands", nameZh: "荷兰", kind: "national", league: "国家队", country: "荷兰", elo: 1955, aliases: ["Holland", "Netherlands National Team", "荷兰", "荷兰国家队"], rating: { attack: 85, defense: 86, form: 84, fitness: 85, possession: 84, press: 83 } },
  { id: "ita", canonicalName: "Italy", nameZh: "意大利", kind: "national", league: "国家队", country: "意大利", elo: 1925, aliases: ["Italy National Team", "意大利", "意大利国家队"], rating: { attack: 82, defense: 86, form: 82, fitness: 83, possession: 82, press: 82 } },
  { id: "bel", canonicalName: "Belgium", nameZh: "比利时", kind: "national", league: "国家队", country: "比利时", elo: 1890, aliases: ["Belgium National Team", "比利时", "比利时国家队"], rating: { attack: 83, defense: 81, form: 79, fitness: 82, possession: 81, press: 80 } },
  { id: "cro", canonicalName: "Croatia", nameZh: "克罗地亚", kind: "national", league: "国家队", country: "克罗地亚", elo: 1905, aliases: ["Croatia National Team", "克罗地亚"], rating: { attack: 81, defense: 84, form: 82, fitness: 82, possession: 84, press: 80 } },
  { id: "uru", canonicalName: "Uruguay", nameZh: "乌拉圭", kind: "national", league: "国家队", country: "乌拉圭", elo: 1925, aliases: ["Uruguay National Team", "乌拉圭"], rating: { attack: 84, defense: 84, form: 84, fitness: 85, possession: 79, press: 87 } },
  { id: "col", canonicalName: "Colombia", nameZh: "哥伦比亚", kind: "national", league: "国家队", country: "哥伦比亚", elo: 1930, aliases: ["Colombia National Team", "哥伦比亚"], rating: { attack: 84, defense: 83, form: 85, fitness: 84, possession: 81, press: 84 } },
  { id: "jpn", canonicalName: "Japan", nameZh: "日本", kind: "national", league: "国家队", country: "日本", elo: 1875, aliases: ["Japan National Team", "日本", "日本国家队"], rating: { attack: 83, defense: 81, form: 86, fitness: 86, possession: 83, press: 86 } },
  { id: "kor", canonicalName: "South Korea", nameZh: "韩国", kind: "national", league: "国家队", country: "韩国", elo: 1815, aliases: ["Korea Republic", "South Korea National Team", "韩国", "韩国国家队"], rating: { attack: 80, defense: 79, form: 81, fitness: 84, possession: 79, press: 82 } },
  { id: "mar", canonicalName: "Morocco", nameZh: "摩洛哥", kind: "national", league: "国家队", country: "摩洛哥", elo: 1875, aliases: ["Morocco National Team", "摩洛哥"], rating: { attack: 81, defense: 85, form: 84, fitness: 84, possession: 79, press: 83 } },
  { id: "chn", canonicalName: "China", nameZh: "中国", kind: "national", league: "国家队", country: "中国", elo: 1510, aliases: ["China PR", "China National Team", "国足", "中国", "中国国家队"], rating: { attack: 69, defense: 70, form: 70, fitness: 76, possession: 66, press: 72 } }
];

export const mockDemoScenarios: MockDemoScenario[] = [
  { id: "premier-league", competition: "英超 / Premier League", country: "英格兰", round: "演示第 1 轮", venue: "Etihad Stadium", teamA: "Manchester City", teamB: "Liverpool" },
  { id: "la-liga", competition: "西甲 / La Liga", country: "西班牙", round: "演示第 2 轮", venue: "Santiago Bernabeu", teamA: "Real Madrid", teamB: "Barcelona" },
  { id: "serie-a", competition: "意甲 / Serie A", country: "意大利", round: "演示第 3 轮", venue: "San Siro", teamA: "Inter Milan", teamB: "Juventus" },
  { id: "bundesliga", competition: "德甲 / Bundesliga", country: "德国", round: "演示第 4 轮", venue: "Allianz Arena", teamA: "Bayern Munich", teamB: "Borussia Dortmund" },
  { id: "ligue-1", competition: "法甲 / Ligue 1", country: "法国", round: "演示第 5 轮", venue: "Parc des Princes", teamA: "Paris Saint-Germain", teamB: "Marseille" },
  { id: "csl", competition: "中超 / Chinese Super League", country: "中国", round: "演示第 6 轮", venue: "Pudong Football Stadium", teamA: "Shanghai Port", teamB: "Shandong Taishan" },
  { id: "saudi-pro", competition: "沙特联 / Saudi Pro League", country: "沙特阿拉伯", round: "演示第 7 轮", venue: "Kingdom Arena", teamA: "Al Hilal", teamB: "Al Nassr" },
  { id: "mls", competition: "美职联 / Major League Soccer", country: "美国", round: "演示第 8 轮", venue: "Chase Stadium", teamA: "Inter Miami", teamB: "Los Angeles FC" },
  { id: "national", competition: "国家队友谊赛 / International Friendly", country: "国际", round: "演示国家队比赛", venue: "Neutral Demo Stadium", teamA: "Argentina", teamB: "France" }
];

function normalized(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\u3400-\u9fff]+/g, "");
}

const teamIndex = new Map<string, MockTeamProfile>();
for (const team of teams) {
  for (const alias of [team.canonicalName, team.nameZh, ...team.aliases]) teamIndex.set(normalized(alias), team);
}

export function resolveMockTeam(name: string) {
  return teamIndex.get(normalized(name)) ?? null;
}

export function canonicalMockTeamKey(name: string) {
  return resolveMockTeam(name)?.id ?? normalized(name);
}

export function getMockScenarioForTeams(teamA: string, teamB: string) {
  const a = canonicalMockTeamKey(teamA);
  const b = canonicalMockTeamKey(teamB);
  return mockDemoScenarios.find((scenario) => {
    const sides = [canonicalMockTeamKey(scenario.teamA), canonicalMockTeamKey(scenario.teamB)];
    return sides.includes(a) && sides.includes(b);
  }) ?? null;
}

function teamNumber(id: string) {
  return [...id].reduce((total, char) => total * 31 + char.charCodeAt(0), 17) >>> 0;
}

function kickoffFor(baseDate: string, offset: number) {
  const date = new Date(`${baseDate}T11:35:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  if (date.getTime() < Date.now() + 30 * 60_000) date.setTime(Date.now() + (offset + 1) * 60 * 60_000);
  return date.toISOString();
}

function scenarioFixture(scenario: MockDemoScenario, index: number, baseDate: string, days: number): ScheduledFixture {
  const teamA = resolveMockTeam(scenario.teamA)!;
  const teamB = resolveMockTeam(scenario.teamB)!;
  return {
    id: String(900_000 + index),
    provider: "mock-offline",
    startsAt: kickoffFor(baseDate, days === 1 ? 0 : index + 1),
    status: "DEMO",
    competition: scenario.competition,
    country: scenario.country,
    round: scenario.round,
    venue: scenario.venue,
    dataMode: "mock",
    home: { id: teamNumber(teamA.id), name: teamA.canonicalName, shortCode: teamA.id.toUpperCase(), badgeUrl: "" },
    away: { id: teamNumber(teamB.id), name: teamB.canonicalName, shortCode: teamB.id.toUpperCase(), badgeUrl: "" }
  };
}

export function buildOfflineFixtureSchedule(date: string, days: number, fallbackReason: string): FixtureSchedule {
  return {
    ok: true,
    date,
    timezone: "Asia/Shanghai",
    fetchedAt: new Date().toISOString(),
    cached: false,
    dataMode: "mock",
    fallbackReason,
    providers: ["mock-offline"],
    attemptedProviders: ["mock-offline"],
    providerErrors: [],
    fixtures: mockDemoScenarios.slice(0, Math.max(1, Math.min(days, mockDemoScenarios.length))).map((scenario, index) => scenarioFixture(scenario, index, date, days))
  };
}
