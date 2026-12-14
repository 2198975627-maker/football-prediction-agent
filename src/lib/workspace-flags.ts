import type { TeamProfile } from "./workspace-ui-types";

export const ENGLAND_FLAG = "\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}";
export const SCOTLAND_FLAG = "\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}";
export const WALES_FLAG = "\u{1F3F4}\u{E0067}\u{E0062}\u{E0077}\u{E006C}\u{E0073}\u{E007F}";

export const countryFlagAliases: Record<string, string> = {
  "英格兰": ENGLAND_FLAG,
  "england": ENGLAND_FLAG,
  "苏格兰": SCOTLAND_FLAG,
  "scotland": SCOTLAND_FLAG,
  "威尔士": WALES_FLAG,
  "wales": WALES_FLAG,
  "英国": "GB",
  "united kingdom": "GB",
  "great britain": "GB",
  "西班牙": "ES",
  "spain": "ES",
  "espana": "ES",
  "españa": "ES",
  "德国": "DE",
  "germany": "DE",
  "deutschland": "DE",
  "法国": "FR",
  "france": "FR",
  "阿根廷": "AR",
  "argentina": "AR",
  "巴西": "BR",
  "brazil": "BR",
  "日本": "JP",
  "japan": "JP",
  "中国": "CN",
  "china": "CN",
  "意大利": "IT",
  "italy": "IT",
  "葡萄牙": "PT",
  "portugal": "PT",
  "荷兰": "NL",
  "netherlands": "NL",
  "holland": "NL",
  "沙特阿拉伯": "SA",
  "沙特": "SA",
  "saudi arabia": "SA",
  "韩国": "KR",
  "south korea": "KR",
  "korea republic": "KR",
  "republic of korea": "KR",
  "美国": "US",
  "united states": "US",
  "usa": "US",
  "us": "US",
  "比利时": "BE",
  "belgium": "BE",
  "克罗地亚": "HR",
  "croatia": "HR",
  "乌拉圭": "UY",
  "uruguay": "UY",
  "哥伦比亚": "CO",
  "colombia": "CO",
  "墨西哥": "MX",
  "mexico": "MX",
  "摩洛哥": "MA",
  "morocco": "MA",
  "塞内加尔": "SN",
  "senegal": "SN",
  "澳大利亚": "AU",
  "australia": "AU",
  "伊朗": "IR",
  "iran": "IR",
  "土耳其": "TR",
  "turkey": "TR",
  "turkiye": "TR",
  "türkiye": "TR",
  "希腊": "GR",
  "greece": "GR",
  "瑞士": "CH",
  "switzerland": "CH",
  "奥地利": "AT",
  "austria": "AT",
  "丹麦": "DK",
  "denmark": "DK",
  "瑞典": "SE",
  "sweden": "SE",
  "挪威": "NO",
  "norway": "NO",
  "塞尔维亚": "RS",
  "serbia": "RS",
  "波兰": "PL",
  "poland": "PL",
  "智利": "CL",
  "chile": "CL",
  "秘鲁": "PE",
  "peru": "PE",
  "厄瓜多尔": "EC",
  "ecuador": "EC",
  "巴拉圭": "PY",
  "paraguay": "PY",
  "玻利维亚": "BO",
  "bolivia": "BO",
  "委内瑞拉": "VE",
  "venezuela": "VE",
  "卡塔尔": "QA",
  "qatar": "QA",
  "泰国": "TH",
  "thailand": "TH",
  "越南": "VN",
  "vietnam": "VN",
  "加拿大": "CA",
  "canada": "CA",
  "哥斯达黎加": "CR",
  "costa rica": "CR",
  "牙买加": "JM",
  "jamaica": "JM",
  "埃及": "EG",
  "egypt": "EG",
  "尼日利亚": "NG",
  "nigeria": "NG",
  "加纳": "GH",
  "ghana": "GH",
  "喀麦隆": "CM",
  "cameroon": "CM",
  "南非": "ZA",
  "south africa": "ZA",
  "突尼斯": "TN",
  "tunisia": "TN",
  "阿尔及利亚": "DZ",
  "algeria": "DZ",
  "俄罗斯": "RU",
  "russia": "RU",
  "乌克兰": "UA",
  "ukraine": "UA",
  "捷克": "CZ",
  "czech republic": "CZ",
  "czechia": "CZ",
  "斯洛伐克": "SK",
  "slovakia": "SK",
  "斯洛文尼亚": "SI",
  "slovenia": "SI",
  "罗马尼亚": "RO",
  "romania": "RO",
  "匈牙利": "HU",
  "hungary": "HU",
  "爱尔兰": "IE",
  "ireland": "IE",
  "冰岛": "IS",
  "iceland": "IS",
  "芬兰": "FI",
  "finland": "FI",
  "以色列": "IL",
  "israel": "IL",
  "印度": "IN",
  "india": "IN",
  "印度尼西亚": "ID",
  "indonesia": "ID",
  "马来西亚": "MY",
  "malaysia": "MY",
  "新加坡": "SG",
  "singapore": "SG",
  "阿联酋": "AE",
  "united arab emirates": "AE",
  "uae": "AE",
  "伊拉克": "IQ",
  "iraq": "IQ",
  "叙利亚": "SY",
  "syria": "SY",
  "约旦": "JO",
  "jordan": "JO",
  "黎巴嫩": "LB",
  "lebanon": "LB",
  "新西兰": "NZ",
  "new zealand": "NZ",
  "中国香港": "HK",
  "香港": "HK",
  "hong kong": "HK",
  "中国澳门": "MO",
  "澳门": "MO",
  "macau": "MO",
  "macao": "MO",
  "中华台北": "TW",
  "中国台北": "TW",
  "chinese taipei": "TW"
};

export const fifaCodeFlagAliases: Record<string, string> = {
  AFG: "AF",
  ALB: "AL",
  ALG: "DZ",
  AND: "AD",
  ANG: "AO",
  ARG: "AR",
  ARM: "AM",
  AUS: "AU",
  AUT: "AT",
  AZE: "AZ",
  BEL: "BE",
  BEN: "BJ",
  BOL: "BO",
  BIH: "BA",
  BRA: "BR",
  BUL: "BG",
  CAN: "CA",
  CHI: "CN",
  CHN: "CN",
  CHL: "CL",
  CMR: "CM",
  COL: "CO",
  CRC: "CR",
  CRO: "HR",
  CZE: "CZ",
  DEN: "DK",
  ECU: "EC",
  EGY: "EG",
  ENG: ENGLAND_FLAG,
  ESP: "ES",
  FIN: "FI",
  FRA: "FR",
  GER: "DE",
  GHA: "GH",
  GRE: "GR",
  HUN: "HU",
  IRL: "IE",
  IRN: "IR",
  IRQ: "IQ",
  ISL: "IS",
  ISR: "IL",
  ITA: "IT",
  JAM: "JM",
  JPN: "JP",
  KOR: "KR",
  MAR: "MA",
  MEX: "MX",
  NED: "NL",
  NGA: "NG",
  NOR: "NO",
  NZL: "NZ",
  PAR: "PY",
  PER: "PE",
  POL: "PL",
  POR: "PT",
  QAT: "QA",
  ROU: "RO",
  RSA: "ZA",
  RUS: "RU",
  SCO: SCOTLAND_FLAG,
  SEN: "SN",
  SRB: "RS",
  SUI: "CH",
  SVK: "SK",
  SVN: "SI",
  SWE: "SE",
  TUN: "TN",
  TUR: "TR",
  UAE: "AE",
  UKR: "UA",
  URU: "UY",
  USA: "US",
  VEN: "VE",
  WAL: WALES_FLAG
};

export function normalizeCountryName(country: string) {
  return country
    .trim()
    .toLowerCase()
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ");
}

export function flagEmojiFromCode(countryCode: string) {
  if (!/^[A-Z]{2}$/.test(countryCode)) return "";

  return Array.from(countryCode)
    .map((letter) => String.fromCodePoint(127397 + letter.charCodeAt(0)))
    .join("");
}

export function countryFlag(country: string) {
  const alias = countryFlagAliases[normalizeCountryName(country)];
  if (!alias) return "";
  return /^[A-Z]{2}$/.test(alias) ? flagEmojiFromCode(alias) : alias;
}

export function flagImageCodeFromAlias(alias: string) {
  if (/^[A-Z]{2}$/.test(alias)) return alias.toLowerCase();
  if (alias === ENGLAND_FLAG) return "gb-eng";
  if (alias === SCOTLAND_FLAG) return "gb-sct";
  if (alias === WALES_FLAG) return "gb-wls";
  return "";
}

export function countryFlagImageCode(country: string) {
  const alias = countryFlagAliases[normalizeCountryName(country)];
  return alias ? flagImageCodeFromAlias(alias) : "";
}

export function flagFromFifaCode(code: string) {
  const alias = fifaCodeFlagAliases[code.trim().toUpperCase()];
  if (!alias) return "";
  return /^[A-Z]{2}$/.test(alias) ? flagEmojiFromCode(alias) : alias;
}

export function flagImageCodeFromFifaCode(code: string) {
  const alias = fifaCodeFlagAliases[code.trim().toUpperCase()];
  return alias ? flagImageCodeFromAlias(alias) : "";
}

export function teamFlag(team: TeamProfile) {
  return countryFlag(team.country) || (team.kind === "national" ? countryFlag(team.name) || flagFromFifaCode(team.badge) : "");
}

export function teamFlagImageCode(team: TeamProfile) {
  return (
    countryFlagImageCode(team.country) ||
    (team.kind === "national" ? countryFlagImageCode(team.name) || flagImageCodeFromFifaCode(team.badge) : "")
  );
}

export function flagImageUrl(flagCode: string, width = 80) {
  return `/api/flag?code=${encodeURIComponent(flagCode)}&w=${width}`;
}

export function proxiedTeamBadgeUrl(url: string | undefined) {
  if (!url) return "";

  try {
    const parsed = new URL(url);
    if (
      [
        "r2.thesportsdb.com",
        "www.thesportsdb.com",
        "media.api-sports.io",
        "cdn.sportmonks.com",
        "crests.football-data.org",
        "upload.wikimedia.org",
        "i.imgur.com",
        "assets.dfb.de",
        "a.espncdn.com"
      ].includes(parsed.hostname)
    ) {
      return `/api/team-badge?url=${encodeURIComponent(url)}`;
    }
  } catch {
    return "";
  }

  return "";
}

