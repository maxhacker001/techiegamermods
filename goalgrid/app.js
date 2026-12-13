const API_BASE = window.location.hostname.endsWith(".vercel.app")
  ? window.location.origin
  : "https://techie-gamer-mods-api.techiegamermods.workers.dev";
const TIMEZONE = "Africa/Lagos";
const MAX_SELECTED = 3;

const $ = (selector) => document.querySelector(selector);
const state = {
  date: lagosDate(),
  fixtures: [],
  selected: [],
  analysis: null,
  quotaRemaining: null,
  lastFetched: null,
  loadingFixtures: false,
  loadingAnalysis: false
};

function lagosDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return value.year + "-" + value.month + "-" + value.day;
}

function formatTime(value) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Time TBC";
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit"
  }).format(parsed);
}

function formatDateTime(value) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value || "";
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: TIMEZONE, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"
  }).format(parsed);
}

async function request(path, options) {
  const response = await fetch(API_BASE + path, {
    ...options,
    headers: { "content-type": "application/json", ...(options && options.headers || {}) },
    cache: "no-store"
  });
  let payload;
  try { payload = await response.json(); }
  catch { throw new Error("The football service returned an unreadable response."); }
  if (!response.ok) throw new Error(payload.error || "The football service could not complete the request.");
  return payload;
}

function setMessage(message, type = "note") {
  const node = $("#message");
  if (!message) {
    node.textContent = "";
    node.className = "message hidden";
    return;
  }
  node.textContent = message;
  node.className = "message " + type;
}

function setConnection(text, status) {
  const node = $("#connection");
  node.textContent = "";
  const dot = document.createElement("span");
  dot.className = "connection-dot";
  node.append(dot, document.createTextNode(text));
  node.className = "connection " + (status || "");
}

function updateQuota(value) {
  state.quotaRemaining = Number.isFinite(value) ? value : null;
  $("#quota").textContent = state.quotaRemaining === null
    ? "Quota: unavailable"
    : state.quotaRemaining + " API calls left";
}

function renderFixtures() {
  const root = $("#fixtures");
  root.replaceChildren();
  if (!state.fixtures.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    const strong = document.createElement("strong");
    strong.textContent = "No upcoming fixtures found";
    const span = document.createElement("span");
    span.textContent = "Try another date or refresh the fixture list.";
    empty.append(strong, span);
    root.append(empty);
  } else {
    for (const fixture of state.fixtures) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "fixture" + (state.selected.includes(fixture.id) ? " selected" : "");
      row.setAttribute("aria-pressed", String(state.selected.includes(fixture.id)));

      const check = document.createElement("span");
      check.className = "check";
      check.textContent = state.selected.includes(fixture.id) ? "✓" : "";

      const info = document.createElement("span");
      info.className = "fixture-info";
      const home = document.createElement("b");
      home.textContent = fixture.home;
      const away = document.createElement("span");
      away.textContent = fixture.away;
      const league = document.createElement("small");
      league.textContent = fixture.league + (fixture.country ? " · " + fixture.country : "");
      info.append(home, away, league);

      const time = document.createElement("span");
      time.className = "fixture-time";
      time.textContent = formatTime(fixture.date);
      row.append(check, info, time);
      row.addEventListener("click", () => toggleFixture(fixture.id));
      root.append(row);
    }
  }
  $("#selected-count").textContent = state.selected.length + " of " + MAX_SELECTED + " matches selected";
  $("#build").disabled = state.selected.length === 0 || state.loadingAnalysis || state.loadingFixtures;
}

function toggleFixture(id) {
  if (state.selected.includes(id)) {
    state.selected = state.selected.filter((item) => item !== id);
  } else {
    if (state.selected.length >= MAX_SELECTED) {
      setMessage("Select up to three matches to help keep API requests within the free plan limits.", "note");
      return;
    }
    state.selected.push(id);
  }
  $("#results").classList.add("hidden");
  setMessage("");
  renderFixtures();
}

async function refreshFixtures() {
  if (state.loadingFixtures || state.loadingAnalysis) return;
  state.date = $("#date").value || lagosDate();
  state.loadingFixtures = true;
  state.analysis = null;
  $("#results").classList.add("hidden");
  $("#refresh").disabled = true;
  $("#refresh").textContent = "Loading…";
  $("#fixtures").innerHTML = '<div class="empty"><div class="loader"></div><strong>Loading scheduled fixtures…</strong><span>Connecting securely to API-Football.</span></div>';
  setMessage("");
  setConnection("Checking provider", "");

  try {
    const health = await request("/api/goalgrid/health");
    if (!health.configured) {
      setConnection("API key not configured", "bad");
      throw new Error("The API-Football key has not been added to the existing Cloudflare Worker yet.");
    }
    setConnection("Provider connected", "good");
    const data = await request("/api/goalgrid/fixtures?date=" + encodeURIComponent(state.date));
    state.fixtures = Array.isArray(data.fixtures) ? data.fixtures : [];
    state.selected = state.fixtures.slice(0, MAX_SELECTED).map((item) => item.id);
    state.lastFetched = data.fetchedAt || new Date().toISOString();
    updateQuota(data.quotaRemaining);
    if (!state.fixtures.length) setMessage("No scheduled fixtures were returned for this date. Choose another date.", "note");
  } catch (error) {
    state.fixtures = [];
    state.selected = [];
    setConnection("Data connection unavailable", "bad");
    setMessage(error.message || "Could not load football data. Please try again.", "error");
  } finally {
    state.loadingFixtures = false;
    $("#refresh").disabled = false;
    $("#refresh").textContent = "↻ Refresh fixtures";
    renderFixtures();
    $("#freshness").textContent = state.lastFetched
      ? "Fixture data fetched " + formatDateTime(state.lastFetched) + " · Africa/Lagos time"
      : "";
  }
}

function renderResults(data) {
  state.analysis = data;
  $("#results").classList.remove("hidden");
  $("#overview").textContent = data.overview || "The shortlist is based on recent results for both teams.";
  $("#result-meta").textContent = data.matchesChecked + " matches and " + data.teamsChecked + " team histories checked.";
  const grid = $("#pick-grid");
  grid.replaceChildren();

  if (!data.picks || !data.picks.length) {
    const empty = document.createElement("div");
    empty.className = "no-picks";
    const title = document.createElement("b");
    title.textContent = "No selections passed the evidence rules";
    empty.append(title, document.createTextNode("Skipping is better than forcing a pick. Try another fixture or date."));
    grid.append(empty);
  } else {
    data.picks.forEach((pick, index) => {
      const card = document.createElement("article");
      card.className = "pick";
      const head = document.createElement("div");
      head.className = "pick-head";
      const number = document.createElement("span");
      number.className = "pick-no";
      number.textContent = "PICK " + String(index + 1).padStart(2, "0");
      const signal = document.createElement("span");
      signal.className = "signal " + String(pick.signal || "Moderate").toLowerCase();
      signal.textContent = pick.signal + " signal";
      head.append(number, signal);

      const match = document.createElement("div");
      match.className = "pick-match";
      match.textContent = pick.match;
      const league = document.createElement("div");
      league.className = "pick-league";
      league.textContent = pick.league + " · " + formatTime(pick.kickoff);

      const market = document.createElement("span");
      market.className = "market";
      market.textContent = pick.market;
      const selection = document.createElement("div");
      selection.className = "selection";
      selection.textContent = pick.selection;
      const evidence = document.createElement("div");
      evidence.className = "evidence";
      const label = document.createElement("b");
      label.textContent = "WHY IT MADE THE LIST";
      const text = document.createElement("span");
      text.textContent = pick.evidence;
      evidence.append(label, text);
      card.append(head, match, league, market, selection, evidence);
      grid.append(card);
    });
  }

  const cautions = $("#cautions");
  cautions.replaceChildren();
  for (const caution of data.cautions || []) {
    const item = document.createElement("li");
    item.textContent = caution;
    cautions.append(item);
  }
  $("#analysis-time").textContent = "Analysis generated " + formatDateTime(data.fetchedAt) + " · " + (data.method || "Recent-results pattern screening");
}

async function buildShortlist() {
  if (!state.selected.length || state.loadingAnalysis) return;
  state.loadingAnalysis = true;
  $("#build").disabled = true;
  $("#build").textContent = "Analysing recent form…";
  $("#results").classList.add("hidden");
  setMessage("");
  try {
    const data = await request("/api/goalgrid/analyze", {
      method: "POST",
      body: JSON.stringify({ date: state.date, fixtureIds: state.selected })
    });
    updateQuota(data.quotaRemaining);
    renderResults(data);
    if (!data.picks || !data.picks.length) {
      setMessage("No market met the evidence thresholds for those fixtures. The engine has avoided forcing selections.", "note");
    }
  } catch (error) {
    setMessage(error.message || "Analysis failed. Refresh fixtures and retry.", "error");
  } finally {
    state.loadingAnalysis = false;
    $("#build").textContent = "Build my shortlist →";
    renderFixtures();
  }
}

async function copyShortlist() {
  if (!state.analysis || !state.analysis.picks || !state.analysis.picks.length) return;
  const text = state.analysis.picks.map((pick, index) =>
    (index + 1) + ". " + pick.match + " — " + pick.selection + " (" + pick.market + ")\n" + pick.evidence
  ).join("\n\n");
  try {
    await navigator.clipboard.writeText(text);
    $("#copy").textContent = "Copied";
    setTimeout(() => { $("#copy").textContent = "Copy shortlist"; }, 1600);
  } catch {
    setMessage("Copy is not available in this browser. You can still read the shortlist here.", "note");
  }
}

$("#date").value = state.date;
$("#date").addEventListener("change", () => {
  state.selected = [];
  void refreshFixtures();
});
$("#refresh").addEventListener("click", () => void refreshFixtures());
$("#build").addEventListener("click", () => void buildShortlist());
$("#copy").addEventListener("click", () => {
  if (state.analysis) void copyShortlist();
});
void refreshFixtures();

