const API_BASE = "https://v3.football.api-sports.io";
const TIMEZONE = "Africa/Lagos";
const MAX_MATCHES = 3;
const RECENT_MATCHES = 5;

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function hasApiErrors(value) {
  if (!value) return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value).length > 0;
  return Boolean(value);
}

function apiErrorMessage(payload) {
  const errors = payload && payload.errors;
  if (typeof errors === "string" && errors.trim()) return errors.slice(0, 180);
  if (errors && typeof errors === "object") {
    const values = Object.values(errors).filter((item) => typeof item === "string" && item.trim());
    if (values.length) return values.join("; ").slice(0, 180);
  }
  if (payload && typeof payload.message === "string" && payload.message.trim()) {
    return payload.message.slice(0, 180);
  }
  return "The football data provider rejected the request.";
}

async function footballGet(path, params, apiKey, ttlSeconds) {
  const url = new URL(API_BASE + path);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }

  const cacheKey = new Request(url.toString(), { method: "GET" });
  const cache = typeof caches !== "undefined" ? caches.default : null;
  if (cache) {
    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
        const payload = await cached.json();
        const remainingHeader = cached.headers.get("x-quota-remaining");
        return {
          rows: Array.isArray(payload.response) ? payload.response : [],
          remaining: remainingHeader !== null ? Number(remainingHeader) : null,
          cached: true
        };
      }
    } catch (_) {
      // Cache failures fall through to the provider request.
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8500);
  try {
    const response = await fetch(url.toString(), {
      method: "GET",
      headers: { "x-apisports-key": apiKey },
      signal: controller.signal
    });
    const payload = await response.json();

    if (!response.ok || hasApiErrors(payload.errors)) {
      throw new Error(apiErrorMessage(payload));
    }

    const remainingHeader = response.headers.get("x-ratelimit-requests-remaining");
    const remaining = remainingHeader !== null && Number.isFinite(Number(remainingHeader))
      ? Number(remainingHeader)
      : null;

    if (cache) {
      try {
        const headers = new Headers({
          "content-type": "application/json; charset=utf-8",
          "cache-control": "public, max-age=" + ttlSeconds,
          "x-quota-remaining": remaining === null ? "" : String(remaining)
        });
        await cache.put(cacheKey, new Response(JSON.stringify(payload), { headers }));
      } catch (_) {
        // A failed cache write must not invalidate good provider data.
      }
    }

    return {
      rows: Array.isArray(payload.response) ? payload.response : [],
      remaining,
      cached: false
    };
  } finally {
    clearTimeout(timeout);
  }
}

function isUpcoming(fixture) {
  const status = fixture && fixture.fixture && fixture.fixture.status && fixture.fixture.status.short;
  return status === "NS" || status === "TBD";
}

function summarizeTeam(teamId, teamName, rows) {
  const finished = rows
    .filter((row) => {
      const status = row.fixture && row.fixture.status && row.fixture.status.short;
      return ["FT", "AET", "PEN"].includes(status || "") &&
        typeof (row.goals && row.goals.home) === "number" &&
        typeof (row.goals && row.goals.away) === "number";
    })
    .sort((a, b) => Date.parse(b.fixture && b.fixture.date || "") - Date.parse(a.fixture && a.fixture.date || ""))
    .slice(0, RECENT_MATCHES);

  if (finished.length < 3) return null;

  let scored = 0;
  let conceded = 0;
  let scoredIn = 0;
  let concededIn = 0;
  let wins = 0;
  let losses = 0;
  let unbeaten = 0;
  let over15 = 0;
  let under35 = 0;

  for (const row of finished) {
    const isHome = row.teams && row.teams.home && row.teams.home.id === teamId;
    const forGoals = isHome ? Number(row.goals.home) : Number(row.goals.away);
    const againstGoals = isHome ? Number(row.goals.away) : Number(row.goals.home);
    scored += forGoals;
    conceded += againstGoals;
    if (forGoals > 0) scoredIn += 1;
    if (againstGoals > 0) concededIn += 1;
    if (forGoals > againstGoals) wins += 1;
    if (forGoals < againstGoals) losses += 1;
    if (forGoals >= againstGoals) unbeaten += 1;
    const total = forGoals + againstGoals;
    if (total >= 2) over15 += 1;
    if (total <= 3) under35 += 1;
  }

  const played = finished.length;
  return {
    id: teamId,
    name: teamName,
    played,
    scored,
    conceded,
    scoredRate: scoredIn / played,
    concededRate: concededIn / played,
    winRate: wins / played,
    lossRate: losses / played,
    unbeatenRate: unbeaten / played,
    over15Rate: over15 / played,
    under35Rate: under35 / played,
    averageGoals: (scored + conceded) / played
  };
}

function buildCandidates(fixture, home, away) {
  const fixtureId = fixture.fixture && fixture.fixture.id || 0;
  const homeName = fixture.teams && fixture.teams.home && fixture.teams.home.name || home.name;
  const awayName = fixture.teams && fixture.teams.away && fixture.teams.away.name || away.name;
  const match = homeName + " vs " + awayName;
  const league = fixture.league && fixture.league.name || "Competition";
  const kickoff = fixture.fixture && fixture.fixture.date || "";
  const candidates = [];

  const add = (market, selection, strength, evidence) => {
    candidates.push({
      fixtureId,
      match,
      league,
      kickoff,
      market,
      selection,
      signal: strength >= 0.8 ? "Strong" : "Moderate",
      strength,
      evidence
    });
  };

  if (home.scoredRate >= 0.8 && away.concededRate >= 0.6) {
    add(
      "Team goals",
      homeName + " over 0.5 goals",
      Math.min(home.scoredRate, away.concededRate),
      homeName + " scored in " + Math.round(home.scoredRate * home.played) + "/" + home.played +
      " recent matches; " + awayName + " conceded in " +
      Math.round(away.concededRate * away.played) + "/" + away.played + "."
    );
  }

  if (away.scoredRate >= 0.8 && home.concededRate >= 0.6) {
    add(
      "Team goals",
      awayName + " over 0.5 goals",
      Math.min(away.scoredRate, home.concededRate),
      awayName + " scored in " + Math.round(away.scoredRate * away.played) + "/" + away.played +
      " recent matches; " + homeName + " conceded in " +
      Math.round(home.concededRate * home.played) + "/" + home.played + "."
    );
  }

  const bttsStrength = Math.min(home.scoredRate, home.concededRate, away.scoredRate, away.concededRate);
  if (bttsStrength >= 0.6) {
    add(
      "Both teams to score",
      "Yes",
      bttsStrength,
      homeName + " scored in " + Math.round(home.scoredRate * home.played) + "/" + home.played +
      " and conceded in " + Math.round(home.concededRate * home.played) + "/" + home.played +
      "; " + awayName + " scored in " + Math.round(away.scoredRate * away.played) + "/" + away.played +
      " and conceded in " + Math.round(away.concededRate * away.played) + "/" + away.played + "."
    );
  }

  const overStrength = Math.min(home.over15Rate, away.over15Rate);
  if (overStrength >= 0.6) {
    add(
      "Total goals",
      "Over 1.5 goals",
      overStrength,
      "At least 2 total goals occurred in " + Math.round(home.over15Rate * home.played) + "/" +
      home.played + " recent " + homeName + " matches and " +
      Math.round(away.over15Rate * away.played) + "/" + away.played + " recent " + awayName + " matches."
    );
  }

  const underStrength = Math.min(home.under35Rate, away.under35Rate);
  if (underStrength >= 0.8) {
    add(
      "Total goals",
      "Under 3.5 goals",
      underStrength,
      "Three or fewer goals occurred in " + Math.round(home.under35Rate * home.played) + "/" +
      home.played + " recent " + homeName + " matches and " +
      Math.round(away.under35Rate * away.played) + "/" + away.played + " recent " + awayName + " matches."
    );
  }

  if (home.unbeatenRate >= 0.8 && away.lossRate >= 0.4) {
    add(
      "Double chance",
      "1X — " + homeName + " win or draw",
      Math.min(home.unbeatenRate, away.lossRate),
      homeName + " avoided defeat in " + Math.round(home.unbeatenRate * home.played) + "/" +
      home.played + " recent matches; " + awayName + " lost " +
      Math.round(away.lossRate * away.played) + "/" + away.played + "."
    );
  } else if (away.unbeatenRate >= 0.8 && home.lossRate >= 0.4) {
    add(
      "Double chance",
      "X2 — " + awayName + " win or draw",
      Math.min(away.unbeatenRate, home.lossRate),
      awayName + " avoided defeat in " + Math.round(away.unbeatenRate * away.played) + "/" +
      away.played + " recent matches; " + homeName + " lost " +
      Math.round(home.lossRate * home.played) + "/" + home.played + "."
    );
  }

  return candidates.sort((a, b) => b.strength - a.strength).slice(0, 2);
}

async function mapLimit(items, limit, work) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      results[index] = await work(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

async function configuredKey(env) {
  return typeof env.API_FOOTBALL_KEY === "string" && env.API_FOOTBALL_KEY.trim()
    ? env.API_FOOTBALL_KEY.trim()
    : null;
}

export async function handleGoalGrid(request, env, json) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (path === "/api/goalgrid/health" && request.method === "GET") {
    return json({
      configured: Boolean(await configuredKey(env)),
      provider: "API-Football",
      timezone: TIMEZONE
    }, 200, env);
  }

  if (path === "/api/goalgrid/fixtures" && request.method === "GET") {
    const date = url.searchParams.get("date");
    if (!validDate(date)) {
      return json({ error: "Choose a valid date in YYYY-MM-DD format." }, 400, env);
    }

    const apiKey = await configuredKey(env);
    if (!apiKey) {
      return json({ error: "The API-Football key has not been configured in the Worker." }, 503, env);
    }

    try {
      const result = await footballGet("/fixtures", { date, timezone: TIMEZONE }, apiKey, 120);
      const fixtures = result.rows
        .filter(isUpcoming)
        .map((row) => ({
          id: row.fixture && row.fixture.id,
          date: row.fixture && row.fixture.date,
          status: row.fixture && row.fixture.status && row.fixture.status.short || "NS",
          home: row.teams && row.teams.home && row.teams.home.name || "Home team",
          away: row.teams && row.teams.away && row.teams.away.name || "Away team",
          league: row.league && row.league.name || "Competition",
          country: row.league && row.league.country || ""
        }))
        .filter((row) => Number.isInteger(row.id));

      return json({
        fixtures,
        date,
        timezone: TIMEZONE,
        quotaRemaining: result.remaining,
        source: "API-Football",
        cached: result.cached,
        fetchedAt: new Date().toISOString()
      }, 200, env);
    } catch (error) {
      return json({
        error: error instanceof Error ? error.message : "Could not load fixtures from API-Football.",
        retryable: true
      }, 502, env);
    }
  }

  if (path === "/api/goalgrid/analyze" && request.method === "POST") {
    const body = await request.json().catch(() => null);
    if (!body || !validDate(body.date)) {
      return json({ error: "Choose a valid date before analysis." }, 400, env);
    }
    const fixtureIds = Array.isArray(body.fixtureIds)
      ? body.fixtureIds.filter((id) => Number.isInteger(id) && id > 0).slice(0, MAX_MATCHES)
      : [];
    if (!fixtureIds.length) {
      return json({ error: "Select at least one upcoming match first." }, 400, env);
    }

    const apiKey = await configuredKey(env);
    if (!apiKey) {
      return json({ error: "The API-Football key has not been configured in the Worker." }, 503, env);
    }

    try {
      const fixtureResult = await footballGet(
        "/fixtures",
        { ids: fixtureIds.join("-"), timezone: TIMEZONE },
        apiKey,
        120
      );
      let quotaRemaining = fixtureResult.remaining;
      const fixtures = fixtureResult.rows.filter(isUpcoming);

      if (!fixtures.length) {
        return json({
          picks: [],
          overview: "The selected fixtures are no longer listed as upcoming by the data provider.",
          cautions: ["Refresh the fixture list and select another match."],
          matchesChecked: 0,
          teamsChecked: 0,
          quotaRemaining,
          fetchedAt: new Date().toISOString(),
          method: "Recent-results pattern screening"
        }, 200, env);
      }

      const teams = new Map();
      for (const fixture of fixtures) {
        const home = fixture.teams && fixture.teams.home;
        const away = fixture.teams && fixture.teams.away;
        if (home && Number.isInteger(home.id)) teams.set(home.id, home.name || "Home team");
        if (away && Number.isInteger(away.id)) teams.set(away.id, away.name || "Away team");
      }

      const teamResults = await mapLimit(Array.from(teams.entries()), 2, async ([teamId]) => {
        try {
          const result = await footballGet(
            "/fixtures",
            { team: teamId, last: RECENT_MATCHES, timezone: TIMEZONE },
            apiKey,
            21600
          );
          return { teamId, rows: result.rows, remaining: result.remaining, failed: false };
        } catch (_) {
          return { teamId, rows: [], remaining: null, failed: true };
        }
      });

      const rowsByTeam = new Map();
      let failedLookups = 0;
      for (const result of teamResults) {
        rowsByTeam.set(result.teamId, result.rows);
        if (result.failed) failedLookups += 1;
        if (result.remaining !== null) {
          quotaRemaining = quotaRemaining === null
            ? result.remaining
            : Math.min(quotaRemaining, result.remaining);
        }
      }

      const allCandidates = [];
      const insufficient = [];
      for (const fixture of fixtures) {
        const home = fixture.teams && fixture.teams.home;
        const away = fixture.teams && fixture.teams.away;
        if (!home || !away || !Number.isInteger(home.id) || !Number.isInteger(away.id)) continue;

        const homeStats = summarizeTeam(home.id, home.name || "Home team", rowsByTeam.get(home.id) || []);
        const awayStats = summarizeTeam(away.id, away.name || "Away team", rowsByTeam.get(away.id) || []);
        if (!homeStats || !awayStats) {
          insufficient.push((home.name || "Home team") + " vs " + (away.name || "Away team"));
          continue;
        }
        allCandidates.push(...buildCandidates(fixture, homeStats, awayStats));
      }

      allCandidates.sort((a, b) => b.strength - a.strength);
      const picks = [];
      const perFixture = new Map();
      for (const candidate of allCandidates) {
        const count = perFixture.get(candidate.fixtureId) || 0;
        if (count >= 2) continue;
        picks.push(candidate);
        perFixture.set(candidate.fixtureId, count + 1);
        if (picks.length >= 6) break;
      }

      const cautions = [
        "Recent form is a small sample and does not guarantee an outcome.",
        "Bookmaker odds, confirmed lineups, injuries and late team news are not included."
      ];
      if (insufficient.length) {
        cautions.push("Recent completed-match data was insufficient for: " + insufficient.join("; ") + ".");
      }
      if (failedLookups) {
        cautions.push("Some team-history requests failed; selections needing missing data were left out.");
      }

      return json({
        picks: picks.map(({ strength, ...pick }) => pick),
        overview: picks.length
          ? "The shortlist ranks markets by how often the supporting patterns appeared in each team's five most recent completed matches."
          : "No market passed the evidence thresholds for these selected fixtures. Skipping is better than forcing a pick.",
        cautions,
        matchesChecked: fixtures.length,
        teamsChecked: teams.size,
        quotaRemaining,
        fetchedAt: new Date().toISOString(),
        method: "Rule-based recent-form screening; each selection includes the supporting sample"
      }, 200, env);
    } catch (error) {
      return json({
        error: error instanceof Error ? error.message : "The analysis could not be completed.",
        retryable: true
      }, 502, env);
    }
  }

  return json({ error: "GoalGrid endpoint not found" }, 404, env);
}
