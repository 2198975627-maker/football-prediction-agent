import test from "node:test";
import assert from "node:assert/strict";
import {
  ESPN_LEAGUES,
  normalizeEspnFinishedMatches,
  normalizeEspnFixtures
} from "../src/lib/providers/espn-fixtures.ts";
import { normalizeFootballDataUkFixtures } from "../src/lib/providers/football-data-uk-fixtures.ts";
import { parseRssItems } from "../src/lib/free-match-news.ts";

test("ESPN scoreboard normalizer parses upcoming fixtures and filters completed matches", () => {
  const eplSpec = ESPN_LEAGUES.find((l) => l.slug === "eng.1");
  assert.ok(eplSpec);

  const samplePayload = {
    events: [
      {
        id: "704512",
        date: "2026-12-20T16:30Z",
        season: { slug: "regular-season" },
        competitions: [
          {
            date: "2026-12-20T16:30Z",
            venue: { fullName: "Emirates Stadium" },
            status: { type: { state: "pre", completed: false, shortDetail: "Dec 20" } },
            competitors: [
              { homeAway: "home", team: { id: "359", displayName: "Arsenal", abbreviation: "ARS", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/359.png" } },
              { homeAway: "away", team: { id: "382", displayName: "Manchester City", abbreviation: "MCI", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/382.png" } }
            ]
          }
        ]
      },
      {
        id: "704501",
        date: "2026-12-13T15:00Z",
        competitions: [
          {
            date: "2026-12-13T15:00Z",
            status: { type: { state: "post", completed: true } },
            competitors: [
              { homeAway: "home", score: "4", team: { id: "359", displayName: "Arsenal" } },
              { homeAway: "away", score: "1", team: { id: "349", displayName: "AFC Bournemouth" } }
            ]
          }
        ]
      }
    ]
  };

  const upcoming = normalizeEspnFixtures(samplePayload, eplSpec);
  assert.equal(upcoming.length, 1);
  assert.equal(upcoming[0].provider, "espn");
  assert.equal(upcoming[0].home.name, "Arsenal");
  assert.equal(upcoming[0].away.name, "Manchester City");
  assert.equal(upcoming[0].venue, "Emirates Stadium");

  const finished = normalizeEspnFinishedMatches(samplePayload, eplSpec);
  assert.equal(finished.length, 1);
  assert.equal(finished[0].homeTeam, "Arsenal");
  assert.equal(finished[0].awayTeam, "AFC Bournemouth");
  assert.equal(finished[0].homeGoals, 4);
  assert.equal(finished[0].awayGoals, 1);
});

test("RSS parser extracts safe HTTPS links and strips HTML/CDATA cleanly", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0"><channel>
    <item>
      <title><![CDATA[Arsenal injury boost as Saka returns to training ahead of Man City clash]]></title>
      <link>https://www.bbc.co.uk/sport/football/articles/test-1</link>
      <description><![CDATA[<p>Bukayo Saka is back in <b>full training</b>.</p>]]></description>
      <pubDate>Sun, 13 Dec 2026 18:00:00 GMT</pubDate>
    </item>
    <item>
      <title>Unsafe javascript link must be ignored</title>
      <link>javascript:alert(1)</link>
      <description>Ignored</description>
    </item>
  </channel></rss>`;

  const items = parseRssItems(xml, "BBC Sport");
  assert.equal(items.length, 1);
  assert.equal(items[0].source, "BBC Sport");
  assert.match(items[0].title, /Arsenal injury boost/);
  assert.equal(items[0].summary, "Bukayo Saka is back in full training.");
});

test("football-data.co.uk weekly fixtures CSV normalizer expands shorthand names and filters top leagues", () => {
  const csv = [
    "Div,Date,Time,HomeTeam,AwayTeam,Referee",
    "E0,14/12/2026,20:00,Man City,Nott'm Forest,M Oliver",
    "SP1,15/12/2026,19:00,Ath Madrid,Betis,",
    "B1,14/12/2026,18:00,Genk,Antwerp,"
  ].join("\n");

  const fixtures = normalizeFootballDataUkFixtures(csv);
  assert.equal(fixtures.length, 2);
  assert.equal(fixtures[0].provider, "football-data-uk");
  assert.equal(fixtures[0].home.name, "Manchester City");
  assert.equal(fixtures[0].away.name, "Nottingham Forest");
  assert.equal(fixtures[1].home.name, "Atletico Madrid");
  assert.equal(fixtures[1].away.name, "Real Betis");
});
