(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const root = $("#app");
  const state = {
    apps: [],
    guides: [],
    liveConnected: false,
    currentRoute: "",
    search: "",
    quickFilter: "",
    sort: "latest",
    detailTab: "description",
    activeDownload: null,
    countdown: null
  };

  const categories = [
    { name: "Action", icon: "gamepad", terms: ["action", "fps", "shooter", "battle royale"] },
    { name: "RPG", icon: "shield", terms: ["rpg", "role-playing", "adventure"] },
    { name: "Tools", icon: "tool", terms: ["tools", "utility", "communication", "file manager"] },
    { name: "Video Players", icon: "file", terms: ["video", "video players", "video editing"] },
    { name: "Photo Editors", icon: "image", terms: ["photo", "photo editing", "photo & video"] },
    { name: "Music & Audio", icon: "message", terms: ["music", "audio"] },
    { name: "Productivity", icon: "grid", terms: ["productivity", "office", "productivity tools"] }
  ];

  const esc = value => String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

  const plain = value => String(value == null ? "" : value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const norm = value => plain(value).toLowerCase();
  const icon = (name, extraClass = "") => '<svg class="icon ' + esc(extraClass) + '" aria-hidden="true"><use href="#i-' + esc(name) + '"></use></svg>';
  const initials = name => String(name || "TG").replace(/\b(MOD|PREMIUM)\b/ig, "").trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase() || "TG";

  function safeExternalUrl(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    try {
      const url = new URL(raw, location.href);
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch (_) {
      return "";
    }
  }

  function bytesLabel(value) {
    if (window.TGMApi && window.TGMApi.formatBytes) return window.TGMApi.formatBytes(value);
    const n = Number(value || 0);
    if (!n) return "";
    const units = ["B", "KB", "MB", "GB", "TB"];
    const power = Math.min(Math.floor(Math.log(n) / Math.log(1024)), units.length - 1);
    return (n / Math.pow(1024, power)).toFixed(power ? 1 : 0) + " " + units[power];
  }

  function formatDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" }).format(date);
  }

  function formatSize(item) {
    if (item.sizeText) return item.sizeText;
    if (item.size_bytes) return bytesLabel(item.size_bytes);
    return item.legacySize || "";
  }

  function safeImage(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw)) return safeExternalUrl(raw);
    const clean = raw.replace(/^\.\//, "").replace(/^\/+/, "");
    if (clean.startsWith("images/") || clean.startsWith("data/")) return clean;
    const base = window.TGMApi && window.TGMApi.base ? window.TGMApi.base : "";
    if (clean.startsWith("media/")) return base + "/" + clean;
    return base ? base + "/" + clean : clean;
  }

  function mediaUrl(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw)) return safeExternalUrl(raw);
    const clean = raw.replace(/^\/+/, "");
    const base = window.TGMApi && window.TGMApi.base ? window.TGMApi.base : "";
    if (clean.startsWith("media/") && base) return base + "/" + clean;
    return clean;
  }

  function normalizeLive(row) {
    const modText = row.latest_mod_info || "";
    return {
      slug: row.slug || row.id,
      name: row.name || row.slug || "Untitled listing",
      publisher: row.publisher || "",
      genre: row.genre || row.category_name || "",
      category: row.category_slug || "apps",
      packageName: row.package_name || "",
      officialUrl: row.play_store_url || "",
      icon: safeImage(row.icon_url) || (window.TGMApi && window.TGMApi.imageForApp ? window.TGMApi.imageForApp(row) : ""),
      version: row.latest_version || "",
      sizeText: row.latest_size_bytes ? bytesLabel(row.latest_size_bytes) : "",
      size_bytes: Number(row.latest_size_bytes || 0),
      updatedAt: row.updated_at || "",
      downloads: Number(row.download_count || 0),
      rating: Number.isFinite(Number(row.rating)) && Number(row.rating) > 0 ? Number(row.rating) : null,
      featureTag: plain(modText).split(/[,;\n]/).map(s => s.trim()).filter(Boolean)[0] || "Release details",
      featureTags: String(modText).split(/[\n,;]+/).map(s => s.trim()).filter(Boolean),
      description: row.description_html || "",
      raw: row,
      catalogOnly: false
    };
  }

  async function loadCatalog() {
    const [appRows, gameRows, guides] = await Promise.all([
      fetch("data/apps.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : []).catch(() => []),
      fetch("data/games.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : []).catch(() => []),
      fetch("data/tutorials.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : []).catch(() => [])
    ]);

    const archive = (Array.isArray(appRows) ? appRows : []).concat(Array.isArray(gameRows) ? gameRows : []).map(item => ({
      ...item,
      catalogOnly: true,
      version: item.legacyVersion || "",
      sizeText: item.legacySize || "",
      downloads: 0,
      rating: null,
      updatedAt: "",
      featureTags: Array.isArray(item.featureTags) ? item.featureTags : []
    }));

    let live = [];
    if (window.TGMApi && window.TGMApi.listApps) {
      try {
        const response = await window.TGMApi.listApps({ limit: 100 }, { timeoutMs: 9000 });
        live = Array.isArray(response.apps) ? response.apps.map(normalizeLive) : [];
        state.liveConnected = true;
      } catch (error) {
        console.warn("Live catalogue request failed; using archived catalogue entries.", error);
      }
    }

    const seen = new Set(live.map(item => item.slug));
    const extraArchive = archive.filter(item => !seen.has(item.slug));
    state.apps = live.concat(extraArchive);
    state.guides = Array.isArray(guides) ? guides : [];
    root.setAttribute("aria-busy", "false");
  }

  function isLegacy(item) {
    return Boolean(item && item.catalogOnly);
  }

  function liveNotice() {
    const legacyCount = state.apps.filter(isLegacy).length;
    if (!legacyCount) return "";
    return '<div class="notice">' + icon("shield") +
      '<div><strong>Archived catalogue entries are labelled.</strong> These listings preserve older site information. Download controls appear only when a current release file has been published by the backend; older links are not reused.</div></div>';
  }

  function itemIcon(item, large = false) {
    const image = safeImage(item.icon);
    const cls = large ? "detail-icon" : "app-icon";
    if (!image) return '<div class="' + cls + '"><span>' + esc(initials(item.name)) + "</span></div>";
    return '<div class="' + cls + '"><span class="icon-fallback-text">' + esc(initials(item.name)) + '</span><img src="' + esc(image) + '" alt="" loading="lazy" decoding="async" onerror="this.remove()"></div>';
  }

  function featureLabel(item) {
    if (item.featureTag) return item.featureTag;
    if (item.featureTags && item.featureTags.length) return item.featureTags[0];
    return "Release information";
  }

  function cardMeta(item) {
    const meta = [];
    if (item.version) meta.push('<span>v' + esc(item.version) + "</span>");
    const size = formatSize(item);
    if (size) meta.push("<span>" + esc(size) + "</span>");
    if (item.rating) meta.push('<span class="rating">' + icon("star") + esc(item.rating.toFixed(1)) + "</span>");
    if (item.downloads > 0) meta.push("<span>" + esc(new Intl.NumberFormat().format(item.downloads)) + " downloads</span>");
    return meta.join("");
  }

  function renderCard(item) {
    const label = isLegacy(item) ? '<span class="legacy-label">Archived listing · no verified release attached</span>' : "";
    const badge = isLegacy(item) ? "ARCHIVE" : "MOD";
    return '<article class="app-card">' +
      '<a class="card-inline-link" href="#/app/' + encodeURIComponent(item.slug) + '" aria-label="Open ' + esc(item.name) + '"></a>' +
      '<div class="card-main"><div class="app-icon-wrap">' + itemIcon(item) +
      '<span class="mod-corner">' + badge + "</span></div>" +
      '<div class="app-card-copy"><h3 class="app-card-title">' + esc(item.name) + '</h3>' +
      '<div class="app-card-subtitle">' + esc(item.publisher || item.genre || (item.category === "games" ? "Game listing" : "App listing")) + "</div></div></div>" +
      '<span class="app-card-tag">' + esc(featureLabel(item)) + "</span>" +
      '<div class="card-meta">' + cardMeta(item) + "</div>" + label + "</article>";
  }

  function sectionHeading(title, subtitle, href, linkLabel) {
    return '<div class="section-heading"><div><h2>' + esc(title) + "</h2><p>" + esc(subtitle) + "</p></div>" +
      (href ? '<a class="section-link" href="' + href + '">' + esc(linkLabel || "View all") + icon("arrow") + "</a>" : "") +
      "</div>";
  }

  function dateSort(a, b) {
    return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
  }

  function byCategory(category) {
    return state.apps.filter(item => item.category === category);
  }

  function renderHome() {
    const apps = byCategory("apps");
    const games = byCategory("games");
    const trending = state.apps.slice().sort((a, b) => {
      if (b.downloads !== a.downloads) return b.downloads - a.downloads;
      return dateSort(a, b);
    }).slice(0, 8);
    const latestGames = games.slice().sort(dateSort).slice(0, 8);
    const latestApps = apps.slice().sort(dateSort).slice(0, 8);
    const guides = state.guides.slice(0, 3);
    return '<div class="page-shell">' +
      '<section class="hero-strip"><div class="hero-copy"><div class="hero-kicker">Android app and game catalogue</div>' +
      '<h1>Find the Android release you need.</h1>' +
      '<p>Browse app listings, game releases and practical installation guides. Each download is linked to its published release record.</p></div>' +
      '<form class="hero-search" id="hero-search-form"><svg class="icon" aria-hidden="true"><use href="#i-search"></use></svg>' +
      '<input id="hero-search" type="search" placeholder="Search apps, games, categories or mod features" autocomplete="off">' +
      '<button type="submit">Search</button></form></section>' +
      '<div class="quick-filters" aria-label="Quick filters">' +
      ['Trending', "Editor\'s Choice", "No Root", "Premium Unlocked", "Unlimited Money"].map(label =>
        '<button class="filter-chip" type="button" data-quick-filter="' + esc(label) + '">' + esc(label) + "</button>"
      ).join("") + "</div>" +
      liveNotice() +
      '<section class="catalog-section">' + sectionHeading("Trending Mods", "Popular published listings, followed by recently added archive entries.", "#/search", "Browse all") +
      '<div class="horizontal-cards">' + (trending.length ? trending.map(renderCard).join("") : emptyInline("No listings are available yet.")) + "</div></section>" +
      '<section class="catalog-section">' + sectionHeading("Latest Updated Games", "Recently updated records when release dates are available.", "#/games", "View all games") +
      '<div class="card-grid">' + (latestGames.length ? latestGames.slice(0, 4).map(renderCard).join("") : emptyInline("No game records are available yet.")) + "</div></section>" +
      '<section class="catalog-section">' + sectionHeading("Latest Updated Apps", "App listings with version information supplied by the catalogue.", "#/apps", "View all apps") +
      '<div class="card-grid">' + (latestApps.length ? latestApps.slice(0, 4).map(renderCard).join("") : emptyInline("No app records are available yet.")) + "</div></section>" +
      '<section class="catalog-section">' + sectionHeading("Browse by Category", "Jump directly to a category or type of app.", "", "") +
      '<div class="category-grid">' + categories.map(categoryTile).join("") + "</div></section>" +
      '<section class="catalog-section">' + sectionHeading("Modding Guides & Tutorials", "Clear, practical notes for checking and installing Android packages.", "#/tutorials", "All guides") +
      '<div class="guide-grid">' + (guides.length ? guides.map(guideCard).join("") : emptyInline("No guides have been published yet.")) + "</div></section>" +
      "</div>";
  }

  function emptyInline(message) {
    return '<div class="empty-state"><p>' + esc(message) + "</p></div>";
  }

  function categoryTile(item) {
    const count = state.apps.filter(app => item.terms.some(term => (norm(app.genre) + " " + norm(app.name)).includes(term))).length;
    return '<button type="button" class="category-tile" data-category-term="' + esc(item.name) + '">' +
      '<span class="category-icon">' + icon(item.icon) + "</span><span><strong>" + esc(item.name) + '</strong><span>' + count + " listings</span></span></button>";
  }

  function guideCard(guide) {
    return '<a class="guide-card" href="#/tutorial/' + encodeURIComponent(guide.slug) + '">' +
      '<span class="guide-label">' + esc(guide.category || "Guide") + "</span>" +
      "<h3>" + esc(guide.title) + "</h3><p>" + esc(guide.excerpt) + "</p>" +
      '<div class="guide-meta"><span>' + icon("clock") + esc(guide.readingMinutes) + " min read</span><span>" +
      esc(guide.difficulty) + "</span></div></a>";
  }

  function renderDirectory(category, title, subtitle) {
    const list = category ? byCategory(category) : state.apps;
    const sorted = sortItems(list);
    const hasPopularity = list.some(item => Number(item.downloads) > 0);
    const hasRatings = list.some(item => Number(item.rating) > 0);
    const heading = title || (category === "games" ? "Game Mods" : category === "apps" ? "App Mods" : "Catalogue");
    const countLabel = sorted.length + (sorted.length === 1 ? " listing" : " listings");
    return '<div class="page-shell"><div class="page-heading"><div class="breadcrumbs"><a href="#/">Home</a><span>/</span><span>' + esc(heading) + "</span></div>" +
      "<h1>" + esc(heading) + "</h1><p>" + esc(subtitle || "Browse the catalogue and open a listing to see its release information.") + "</p></div>" +
      (state.quickFilter ? '<div class="notice">' + icon("filter") + "<div>Filter: <strong>" + esc(state.quickFilter) + '</strong> <button class="button button-secondary" type="button" data-clear-filter style="min-height:26px;padding:0 8px;margin-left:6px">Clear</button></div></div>' : "") +
      '<div class="listing-toolbar"><span class="listing-count">' + esc(countLabel) + "</span>" +
      '<label class="sort-control">Sort by <select id="sort-listings"><option value="latest"' + (state.sort === "latest" ? " selected" : "") + '>Latest updated</option><option value="popular"' + (state.sort === "popular" ? " selected" : "") + (!hasPopularity ? " disabled" : "") + '>Most popular' + (!hasPopularity ? " (data unavailable)" : "") + '</option><option value="rated"' + (state.sort === "rated" ? " selected" : "") + (!hasRatings ? " disabled" : "") + '>Highest rated' + (!hasRatings ? " (data unavailable)" : "") + '</option></select></label></div>' +
      '<div class="card-grid">' + (sorted.length ? sorted.map(renderCard).join("") : emptyInline("No listings match this selection.")) + "</div></div>";
  }

  function sortItems(items) {
    const copy = items.slice();
    if (state.sort === "popular" && copy.some(item => Number(item.downloads) > 0)) {
      return copy.sort((a, b) => (b.downloads || 0) - (a.downloads || 0) || a.name.localeCompare(b.name));
    }
    if (state.sort === "rated" && copy.some(item => Number(item.rating) > 0)) {
      return copy.sort((a, b) => (b.rating || 0) - (a.rating || 0) || a.name.localeCompare(b.name));
    }
    return copy.sort(dateSort);
  }

  function quickFilterItems() {
    const filter = norm(state.quickFilter);
    if (!filter) return state.apps.slice();
    if (filter === "trending") return state.apps.slice().sort((a, b) => (b.downloads || 0) - (a.downloads || 0) || dateSort(a, b));
    if (filter === "editor's choice") return state.apps.filter(item => item.editorChoice === true);
    const descriptions = item => norm([(item.featureTags || []).join(" "), item.featureTag, item.description].join(" "));
    if (filter === "no root") return state.apps.filter(item => /no root/.test(descriptions(item)));
    if (filter === "premium unlocked") return state.apps.filter(item => /premium|pro unlocked|paid features/.test(descriptions(item)));
    if (filter === "unlimited money") return state.apps.filter(item => /unlimited (money|coins|gems|diamonds|cash)|money|coins|gems|diamonds/.test(descriptions(item)));
    return state.apps;
  }

  function searchMatches(item, query) {
    const hay = norm([item.name, item.publisher, item.genre, item.category, item.featureTag, (item.featureTags || []).join(" "), item.description].join(" "));
    const terms = norm(query).split(/\s+/).filter(Boolean);
    return terms.every(term => hay.includes(term));
  }

  function renderSearch() {
    const hasPopularity = state.apps.some(item => Number(item.downloads) > 0);
    const hasRatings = state.apps.some(item => Number(item.rating) > 0);
    return '<div class="page-shell"><div class="page-heading"><div class="breadcrumbs"><a href="#/">Home</a><span>/</span><span>Search</span></div><h1>Search the catalogue</h1><p>Search by app name, publisher, category or listed mod feature.</p></div>' +
      '<label class="hero-search" for="page-search"><svg class="icon" aria-hidden="true"><use href="#i-search"></use></svg><input id="page-search" type="search" placeholder="Try CapCut, Action, Pro unlocked…" value="' + esc(state.search) + '" autocomplete="off"></label>' +
      '<div class="listing-toolbar"><span class="listing-count" id="search-count"></span><label class="sort-control">Sort by <select id="sort-listings"><option value="latest">Latest updated</option><option value="popular"' + (!hasPopularity ? " disabled" : "") + '>Most popular' + (!hasPopularity ? " (data unavailable)" : "") + '</option><option value="rated"' + (!hasRatings ? " disabled" : "") + '>Highest rated' + (!hasRatings ? " (data unavailable)" : "") + '</option></select></label></div>' +
      '<div class="card-grid" id="search-results"></div></div>';
  }

  function updateSearchResults() {
    const container = $("#search-results");
    if (!container) return;
    const query = state.search;
    let candidates = quickFilterItems();
    if (query) candidates = candidates.filter(item => searchMatches(item, query));
    const sorted = sortItems(candidates);
    const count = $("#search-count");
    if (count) count.textContent = candidates.length + (candidates.length === 1 ? " result" : " results");
    container.innerHTML = sorted.length ? sorted.map(renderCard).join("") : emptyInline("No matching listings. Try a shorter name or a different feature.");
    const sort = $("#sort-listings");
    if (sort) sort.value = state.sort;
  }

  function safeDescriptionHtml(source) {
    const holder = document.createElement("div");
    holder.innerHTML = String(source || "");
    const allowed = new Set(["P", "BR", "STRONG", "B", "EM", "I", "UL", "OL", "LI", "H3", "H4", "A"]);
    const walk = node => {
      Array.from(node.childNodes).forEach(child => {
        if (child.nodeType === Node.ELEMENT_NODE) {
          if (!allowed.has(child.tagName)) {
            child.replaceWith(document.createTextNode(child.textContent || ""));
            return;
          }
          Array.from(child.attributes).forEach(attribute => child.removeAttribute(attribute.name));
          if (child.tagName === "A") {
            const original = child.getAttribute("href") || "";
            const href = safeExternalUrl(original);
            if (href) {
              child.setAttribute("href", href);
              child.setAttribute("target", "_blank");
              child.setAttribute("rel", "noopener noreferrer");
            } else {
              child.replaceWith(document.createTextNode(child.textContent || ""));
              return;
            }
          }
          walk(child);
        } else if (child.nodeType === Node.COMMENT_NODE) {
          child.remove();
        }
      });
    };
    walk(holder);
    return holder.innerHTML;
  }

  function renderDescription(item) {
    if (item.description) return safeDescriptionHtml(item.description);
    const lines = String(item.description || "").split(/\n+/).map(plain).filter(Boolean);
    if (lines.length) return lines.map(line => "<p>" + esc(line) + "</p>").join("");
    return "<p>Detailed description has not been supplied for this listing.</p>";
  }

  function versionFeatures(version, fallback) {
    const raw = version && version.mod_info ? version.mod_info : "";
    const values = String(raw || "").split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
    if (values.length) return values;
    return Array.isArray(fallback) ? fallback : [];
  }

  function fileForVersion(files, versionId) {
    const candidates = (files || []).filter(file =>
      file.version_id === versionId && ["apk", "xapk", "apks"].includes(String(file.file_type || "").toLowerCase())
    );
    return candidates.find(file => String(file.file_type).toLowerCase() === "apk") ||
      candidates.find(file => String(file.file_type).toLowerCase() === "xapk") ||
      candidates.find(file => String(file.file_type).toLowerCase() === "apks") || null;
  }

  function versionSize(version, files) {
    const file = fileForVersion(files, version.id);
    if (file && file.bytes) return bytesLabel(file.bytes);
    if (version.size_bytes) return bytesLabel(version.size_bytes);
    return "";
  }

  function detailMeta(app, version, files) {
    const latestFile = version ? fileForVersion(files, version.id) : null;
    const size = latestFile && latestFile.bytes ? bytesLabel(latestFile.bytes) : version && version.size_bytes ? bytesLabel(version.size_bytes) : app.legacySize || "";
    const versionName = version ? version.version_name : app.version || app.legacyVersion || "";
    const items = [
      ["Latest version", versionName ? "v" + versionName : ""],
      ["Last updated", formatDate(app.updated_at || app.updatedAt)],
      ["File size", size],
      ["Package", app.package_name || app.packageName || ""]
    ].filter(pair => pair[1]);
    return '<div class="detail-meta">' + items.map(pair => '<div class="detail-meta-item"><span>' + esc(pair[0]) + '</span><strong>' + esc(pair[1]) + "</strong></div>").join("") + "</div>";
  }

  function renderScreenshots(shots, fallback) {
    const items = (shots || []).map(shot => ({ url: mediaUrl(shot.media_url || shot.url), alt: shot.alt_text || "App screenshot" })).filter(x => x.url);
    if (!items.length && Array.isArray(fallback)) fallback.forEach(url => items.push({ url: mediaUrl(url), alt: "App preview" }));
    if (!items.length) return "";
    return '<section class="catalog-section"><div class="section-heading"><div><h2>Screenshots</h2><p>Images attached to this listing.</p></div></div><div class="screenshots">' +
      items.map(shot => '<figure class="screenshot"><img src="' + esc(shot.url) + '" alt="' + esc(shot.alt) + '" loading="lazy" decoding="async"><figcaption>' + esc(shot.alt) + "</figcaption></figure>").join("") +
      "</div></section>";
  }

  function renderIntegrity(version, files) {
    const file = version ? fileForVersion(files, version.id) : null;
    const items = [];
    if (file && file.scan_status) {
      items.push(["Release record", String(file.scan_status).toLowerCase() === "clean" ? "Clean storage status" : String(file.scan_status)]);
    }
    if (version && version.architecture) items.push(["Architecture", version.architecture]);
    if (version && version.android_min) items.push(["Minimum Android", version.android_min]);
    if (version && version.min_sdk) items.push(["Minimum SDK", version.min_sdk]);
    if (file && file.sha256) items.push(["SHA-256", file.sha256]);
    if (!items.length) return "";
    return '<div class="integrity-panel">' + items.map(pair => '<div class="integrity-item">' + icon("shield") + '<span><strong>' + esc(pair[0]) + ':</strong> ' + (pair[0] === "SHA-256" ? '<code>' + esc(pair[1]) + "</code>" : esc(pair[1])) + "</span></div>").join("") + "</div>";
  }

  function renderVersionRows(versions, files) {
    if (!versions.length) return '<p class="detail-prose">No published version history is attached to this listing.</p>';
    return '<div class="version-table-wrap"><table class="version-table"><thead><tr><th>Version</th><th>Released</th><th>Size</th><th>File</th></tr></thead><tbody>' +
      versions.map(version => {
        const file = fileForVersion(files, version.id);
        const size = versionSize(version, files);
        const fileLabel = file ? String(file.file_type || "file").toUpperCase() : "file";
        const action = file ? '<button class="button button-secondary" type="button" data-download="' + esc(file.id) + '">Download ' + esc(fileLabel) + '</button>' : '<span>Not published</span>';
        return "<tr><td>v" + esc(version.version_name) + "</td><td>" + esc(formatDate(version.updated_at || version.created_at) || "—") + "</td><td>" + esc(size || "—") + "</td><td>" + action + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  function renderTabsContent(tab, app, versions, files, detail) {
    const latest = versions[0] || null;
    if (tab === "changelog") {
      const text = latest && latest.changelog ? latest.changelog : "";
      return '<h2>What’s new</h2><div class="detail-prose">' + (text ? safeDescriptionHtml(text.replace(/\n/g, "<br>")) : "<p>No changelog has been supplied for the current release.</p>") + "</div>";
    }
    if (tab === "versions") return "<h2>Previous versions</h2>" + renderVersionRows(versions, files);
    if (tab === "install") {
      return '<h2>How to install</h2><p class="detail-prose">Choose the steps that match the package format provided with the release.</p><ol class="install-steps">' +
        "<li><span><strong>Check compatibility.</strong> Confirm the minimum Android version and device architecture against your phone.</span></li>" +
        "<li><span><strong>Download the complete package.</strong> APK is a single package; XAPK and split packages can contain several components.</span></li>" +
        "<li><span><strong>Review the source and file details.</strong> Compare the filename, package identity and checksum when available.</span></li>" +
        "<li><span><strong>Install with Android’s package installer.</strong> For XAPK or split packages, use a reputable installer that supports that package format.</span></li>" +
        "<li><span><strong>Keep a backup.</strong> Back up important app data before replacing an existing installation.</span></li>" +
        "</ol>";
    }
    return "<h2>Description</h2><div class=\"detail-prose\">" + renderDescription(app) + "</div>";
  }

  function renderVideoTutorials(tutorials) {
    const items = (tutorials || []).filter(item => item && item.title);
    if (!items.length) return "";
    return '<section class="catalog-section"><div class="section-heading"><div><h2>Video tutorials</h2><p>Guides published through the Techie Gamer Mods Admin CMS.</p></div></div><div class="guide-grid">' +
      items.map(item => {
        const video = safeExternalUrl(item.video_url);
        const body = plain(item.body || "");
        return '<article class="guide-card"><span class="guide-label">Admin tutorial</span><h3>' + esc(item.title) + '</h3>' +
          (body ? '<p>' + esc(body.slice(0, 180)) + (body.length > 180 ? "…" : "") + '</p>' : '<p>Video tutorial and installation notes for this listing.</p>') +
          (video ? '<a class="section-link" href="' + esc(video) + '" target="_blank" rel="noopener noreferrer">Watch video ' + icon("external") + '</a>' : '<span class="legacy-label">Video link not supplied</span>') +
          '</article>';
      }).join("") +
      "</div></section>";
  }

  function renderAppDetail(app, detail) {
    const versions = detail && Array.isArray(detail.versions) ? detail.versions : [];
    const files = detail && Array.isArray(detail.files) ? detail.files : [];
    const latest = versions[0] || null;
    const latestFile = latest ? fileForVersion(files, latest.id) : null;
    const features = versionFeatures(latest, app.featureTags || []);
    const notice = isLegacy(app) ? '<div class="notice">' + icon("shield") + '<div><strong>Archived listing.</strong> The version and size shown here are retained from the previous catalogue and have not been verified as a current release. This page will show a download button only after a release file is published in Admin.</div></div>' : "";
    const titleVersion = latest ? "v" + latest.version_name : app.version ? "v" + app.version : "";
    const action = latestFile
      ? '<button class="button button-primary button-wide" type="button" data-download="' + esc(latestFile.id) + '">' + icon("download") + "Download " + esc(String(latestFile.file_type || "APK").toUpperCase()) + " (" + esc(bytesLabel(latestFile.bytes)) + ")</button>"
      : '<button class="button button-secondary button-wide" type="button" disabled> No published APK file </button>';
    const official = safeExternalUrl(app.play_store_url || app.officialUrl);
    state.downloadFiles = new Map();
    files.forEach(file => state.downloadFiles.set(file.id, { file, app }));
    const details = '<div class="page-shell app-detail">' +
      '<div class="breadcrumbs"><a href="#/">Home</a><span>/</span><a href="#/' + (app.category_slug || app.category) + '">' + esc(app.category_name || (app.category === "games" ? "Games" : "Apps")) + '</a><span>/</span><span>' + esc(app.name) + "</span></div>" +
      notice +
      '<section class="detail-top">' + itemIcon({ ...app, icon: app.icon_url || app.icon }, true) +
      '<div class="detail-copy"><h1>' + esc(app.name) + "</h1><p class=\"developer\">" + esc(app.publisher || "Publisher not supplied") + (app.genre ? " · " + esc(app.genre) : "") + "</p>" +
      '<div class="detail-tags"><span>' + esc(app.package_name || app.packageName || app.slug || "") + "</span>" + (titleVersion ? "<span>" + esc(titleVersion) + "</span>" : "") + (app.category_name ? "<span>" + esc(app.category_name) + "</span>" : "") + "</div></div>" +
      '<div class="detail-actions">' + action + (official ? '<a class="button button-secondary" href="' + esc(official) + '" target="_blank" rel="noopener noreferrer">' + icon("external") + "Official store listing</a>" : "") + "</div></section>" +
      detailMeta(app, latest, files) +
      '<section class="mod-info-panel"><h2>MOD information <span class="feature-source">' + (isLegacy(app) ? "Archived listing claims" : "As supplied in release details") + "</span></h2>" +
      (features.length ? '<ul class="feature-list">' + features.map(feature => "<li>" + esc(feature) + "</li>").join("") + "</ul>" : "<p>No MOD feature list has been supplied for this release.</p>") +
      "</section>" +
      renderIntegrity(latest, files) +
      renderScreenshots(detail && detail.screenshots, app.screenshots) +
      '<div class="detail-tabs" role="tablist" aria-label="App information">' +
      [["description", "Description"], ["changelog", "What’s New"], ["versions", "Previous Versions"], ["install", "How to Install"]].map(entry =>
        '<button type="button" class="detail-tab' + (state.detailTab === entry[0] ? " active" : "") + '" role="tab" aria-selected="' + (state.detailTab === entry[0] ? "true" : "false") + '" data-detail-tab="' + entry[0] + '">' + entry[1] + "</button>"
      ).join("") + "</div>" +
      '<section class="detail-tab-panel" id="detail-tab-panel">' + renderTabsContent(state.detailTab, app, versions, files, detail) + "</section>" +
      renderVideoTutorials(detail && detail.tutorials) +
      (detail && Array.isArray(detail.related_apps) && detail.related_apps.length ? '<section class="catalog-section"><div class="section-heading"><div><h2>Related listings</h2><p>Other entries in the same app or game category.</p></div></div><div class="related-grid">' +
        detail.related_apps.map(row => renderCard(normalizeLive(row))).join("") + "</div></section>" : "") +
      "</div>";
    state.lastDetail = detail;
    root.innerHTML = details;
    root.setAttribute("aria-busy", "false");
  }

  async function openApp(slug) {
    root.innerHTML = '<div class="page-shell"><div class="initial-loading"><span class="loading-mark"></span><p>Loading release details…</p></div></div>';
    root.setAttribute("aria-busy", "true");
    const app = state.apps.find(item => item.slug === slug);
    if (!app) {
      root.innerHTML = '<div class="page-shell">' + emptyInline("This listing could not be found. Return to the catalogue and choose another app or game.") + "</div>";
      root.setAttribute("aria-busy", "false");
      return;
    }
    let detail = null;
    if (!isLegacy(app) && window.TGMApi && window.TGMApi.getApp) {
      try {
        detail = await window.TGMApi.getApp(slug, { timeoutMs: 9000 });
        if (detail && detail.app) {
          app.raw = detail.app;
          app.package_name = detail.app.package_name;
          app.play_store_url = detail.app.play_store_url;
          app.icon_url = detail.app.icon_url;
          app.updated_at = detail.app.updated_at;
          app.description = detail.app.description_html;
          app.category_name = detail.app.category_name;
          app.category_slug = detail.app.category_slug;
          app.publisher = detail.app.publisher || app.publisher;
          app.genre = detail.app.genre || app.genre;
        }
      } catch (error) {
        console.warn("Could not load app detail from the API.", error);
      }
    }
    const merged = { ...app, ...(detail && detail.app ? detail.app : {}) };
    renderAppDetail(merged, detail);
    document.title = (merged.name || "App details") + " | Techie Gamer Mods";
    setActiveNav(merged.category_slug || merged.category || "home");
  }

  function renderUpdates() {
    const updates = state.apps.filter(item => item.updatedAt).slice().sort(dateSort);
    return '<div class="page-shell"><div class="page-heading"><div class="breadcrumbs"><a href="#/">Home</a><span>/</span><span>Updates</span></div><h1>Latest updates</h1><p>Release updates are ordered using the dates returned by the catalogue service.</p></div>' +
      (updates.length ? '<div class="card-grid">' + updates.map(renderCard).join("") + "</div>" : '<div class="empty-state">' + icon("clock") + "<h2>No dated release updates</h2><p>Published release dates will appear here when supplied by the Admin catalogue. Archived entries are not given invented dates.</p></div>") +
      "</div>";
  }

  function renderGuides() {
    const liveTutorials = state.apps.filter(item => item.category === "tutorials");
    const liveCards = liveTutorials.map(item =>
      '<a class="guide-card" href="#/app/' + encodeURIComponent(item.slug) + '">' +
      '<span class="guide-label">Admin tutorial listing</span><h3>' + esc(item.name) + '</h3>' +
      '<p>' + esc(plain(item.description || "Open this tutorial to view the video and notes published in Admin.").slice(0, 180)) + '</p>' +
      '<div class="guide-meta"><span>' + esc(item.publisher || "Techie Gamer Mods") + '</span></div></a>'
    ).join("");
    const cards = state.guides.map(guideCard).join("") + liveCards;
    return '<div class="page-shell"><div class="page-heading"><div class="breadcrumbs"><a href="#/">Home</a><span>/</span><span>Tutorials</span></div><h1>Modding guides & tutorials</h1><p>Practical Android package, compatibility and installation guidance, including tutorials published through Admin.</p></div>' +
      (cards ? '<div class="guide-grid">' + cards + "</div>" : emptyInline("No guides or Admin tutorials have been published yet.")) + "</div>";
  }

  function renderGuide(slug) {
    const guide = state.guides.find(item => item.slug === slug);
    if (!guide) return '<div class="page-shell">' + emptyInline("This guide is not available.") + "</div>";
    return '<div class="page-shell"><article class="guide-detail"><div class="breadcrumbs"><a href="#/">Home</a><span>/</span><a href="#/tutorials">Guides</a><span>/</span><span>' + esc(guide.title) + "</span></div>" +
      '<span class="guide-label">' + esc(guide.category || "Guide") + "</span><h1>" + esc(guide.title) + "</h1><p class=\"lead\">" + esc(guide.excerpt) + "</p>" +
      '<div class="guide-meta"><span>' + icon("clock") + esc(guide.readingMinutes) + " min read</span><span>" + esc(guide.difficulty) + "</span></div>" +
      '<div class="guide-body">' + (guide.sections || []).map(section => "<h2>" + esc(section.heading) + "</h2><p>" + esc(section.body) + "</p>").join("") + "</div></article></div>";
  }

  function renderContactPage(kind) {
    const isRequest = kind === "request";
    const heading = isRequest ? "Request a mod" : "Report a broken link";
    const description = isRequest
      ? "Send the app or game name, Android version, and the official store link so the request can be checked."
      : "Include the listing name, version, and the exact download button or page that failed.";
    const links = window.TGM_CONTACT_LINKS || {};
    const href = safeExternalUrl(isRequest ? links.telegramChannel : links.whatsappCommunity) || "https://t.me/techiegamer10";
    const label = isRequest ? "Send a request on Telegram" : "Report through WhatsApp";
    return '<div class="page-shell"><div class="guide-detail"><div class="breadcrumbs"><a href="#/">Home</a><span>/</span><span>' + esc(heading) + "</span></div><h1>" + esc(heading) + "</h1><p class=\"lead\">" + esc(description) + "</p><p class=\"detail-prose\">No request is automatically accepted or published. The catalogue is updated after each entry has been checked.</p>" +
      '<a class="button button-primary" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + icon("message") + esc(label) + "</a></div></div>";
  }

  function renderInstall() {
    return '<div class="page-shell"><div class="guide-detail"><div class="breadcrumbs"><a href="#/">Home</a><span>/</span><span>Installation help</span></div><h1>Android installation help</h1><p class="lead">Check the package format, device compatibility and source before installing any sideloaded app.</p><div class="guide-body"><h2>APK</h2><p>Open a single APK with Android&#39;s package installer. Allow installation from the source app only when you understand why the permission is needed.</p><h2>XAPK or split packages</h2><p>Use a reputable package installer that supports bundled or split APKs. Install all required splits together and do not select files from untrusted mirrors.</p><h2>Installation conflicts</h2><p>A package signature mismatch can prevent an update over an existing app. Back up important data before removing an existing app, and do not bypass Android security warnings without understanding the risk.</p></div></div></div>';
  }

  function parseRoute() {
    const raw = (location.hash || "#/").replace(/^#\/?/, "");
    const parts = raw.split("/").filter(Boolean).map(decodeURIComponent);
    if (!parts.length) return { name: "home" };
    return { name: parts[0], slug: parts[1] || "" };
  }

  function setActiveNav(routeName) {
    const name = routeName === "apps" || routeName === "games" || routeName === "tutorials" || routeName === "updates" ? routeName : routeName === "tutorial" ? "tutorials" : routeName === "search" ? "home" : "home";
    $$(".desktop-nav a").forEach(link => link.classList.toggle("active", link.dataset.nav === name));
    $$("[data-mobile-nav]").forEach(link => link.classList.toggle("active", link.dataset.mobileNav === name));
  }

  async function renderRoute() {
    const route = parseRoute();
    state.currentRoute = route.name;
    state.quickFilter = route.name === "search" ? state.quickFilter : "";
    setActiveNav(route.name);
    const searchInput = $("#header-search");
    if (searchInput && route.name !== "search" && !state.search) searchInput.value = "";
    if ((route.name === "app" || route.name === "download") && route.slug) {
      state.detailTab = "description";
      await openApp(route.slug);
      return;
    }
    if ((route.name === "tutorial" || (route.name === "tutorials" && route.slug)) && route.slug) {
      root.innerHTML = renderGuide(route.slug);
    } else if (route.name === "apps") {
      root.innerHTML = renderDirectory("apps", "App Mods", "Android apps and utility releases. Open a listing to check the current version and published files.");
    } else if (route.name === "games") {
      root.innerHTML = renderDirectory("games", "Game Mods", "Android games and game-related catalogue entries. Check the release record before downloading.");
    } else if (route.name === "tutorials") {
      root.innerHTML = renderGuides();
    } else if (route.name === "updates") {
      root.innerHTML = renderUpdates();
    } else if (route.name === "search") {
      root.innerHTML = renderSearch();
      updateSearchResults();
    } else if (route.name === "request" || route.name === "report") {
      root.innerHTML = renderContactPage(route.name);
    } else if (route.name === "install") {
      root.innerHTML = renderInstall();
    } else {
      root.innerHTML = renderHome();
    }
    root.setAttribute("aria-busy", "false");
    const pageTitles = {
      home: "Techie Gamer Mods — Android Apps, Games & Guides",
      apps: "App Mods | Techie Gamer Mods",
      games: "Game Mods | Techie Gamer Mods",
      tutorials: "Modding Guides & Tutorials | Techie Gamer Mods",
      updates: "Latest Updates | Techie Gamer Mods",
      search: "Search the Catalogue | Techie Gamer Mods",
      request: "Request a Mod | Techie Gamer Mods",
      report: "Report a Broken Link | Techie Gamer Mods",
      install: "Android Installation Help | Techie Gamer Mods"
    };
    if (route.name === "tutorial" && route.slug) {
      const guide = state.guides.find(item => item.slug === route.slug);
      document.title = (guide ? guide.title : "Tutorial") + " | Techie Gamer Mods";
    } else {
      document.title = pageTitles[route.name] || "Techie Gamer Mods";
    }
    if (route.name !== "search") window.scrollTo({ top: 0, behavior: "instant" });
  }

  function goSearch(query = "") {
    state.search = String(query || "");
    if (location.hash !== "#/search") location.hash = "#/search";
    else {
      const pageInput = $("#page-search");
      if (pageInput && pageInput.value !== state.search) pageInput.value = state.search;
      updateSearchResults();
    }
  }

  function toast(message) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("visible");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove("visible"), 2600);
  }

  function openDownload(record) {
    if (!record || !record.file || !record.file.id) return;
    const file = record.file;
    const app = record.app || {};
    const base = window.TGMApi && window.TGMApi.base ? window.TGMApi.base : "";
    const direct = safeExternalUrl(base + "/download/" + encodeURIComponent(file.id));
    if (!direct) {
      toast("This release does not have a valid download URL.");
      return;
    }
    state.activeDownload = { file, app, url: direct, primaryUrl: direct, server: "Primary Server" };
    $("#download-dialog-app").textContent = app.name || "Selected release";
    $("#download-filename").textContent = file.original_name || "Release file";
    $("#download-filesize").textContent = bytesLabel(file.bytes) || "Size not supplied";
    $("#countdown-title").textContent = "Ready when you are";
    $("#countdown-caption").textContent = "A short preparation check runs before the file opens.";
    $("#countdown-number").textContent = "3";
    $("#start-download").disabled = false;
    $("#start-download").innerHTML = icon("download") + " Start download";
    const mirror = file.fast_mirror_url || file.mirror_url || "";
    const mirrorUrl = safeExternalUrl(mirror);
    state.activeDownload.mirrorUrl = mirrorUrl;
    $("#fast-mirror-row").hidden = !mirrorUrl;
    $("#mirror-note").textContent = mirrorUrl ? "A secondary mirror is configured for this release." : "No secondary mirror is configured for this release.";
    $("#use-primary-server").textContent = "Selected";
    $("#use-fast-mirror").textContent = "Use fast mirror";
    $("#download-dialog").hidden = false;
    document.body.style.overflow = "hidden";
    $("#dialog-close")?.focus();
    $("#start-download").focus();
  }

  function closeDownload() {
    if (state.countdown) clearInterval(state.countdown);
    state.countdown = null;
    $("#download-dialog").hidden = true;
    document.body.style.overflow = "";
    state.activeDownload = null;
  }

  function startCountdown() {
    const current = state.activeDownload;
    if (!current || !current.url) return;
    if (state.countdown) clearInterval(state.countdown);
    let remaining = 3;
    $("#start-download").disabled = true;
    $("#countdown-title").textContent = "Preparing release";
    $("#countdown-caption").textContent = "Opening the published file when preparation completes.";
    $("#countdown-number").textContent = String(remaining);
    state.countdown = setInterval(() => {
      remaining -= 1;
      $("#countdown-number").textContent = String(Math.max(remaining, 0));
      if (remaining <= 0) {
        clearInterval(state.countdown);
        state.countdown = null;
        $("#countdown-title").textContent = "Opening download";
        $("#countdown-caption").textContent = "Your browser is opening the release file.";
        location.href = current.url;
        setTimeout(closeDownload, 800);
      }
    }, 1000);
  }

  function getDownloadRecord(id) {
    if (!state.downloadFiles) return null;
    return state.downloadFiles.get(id) || null;
  }

  function handleClick(event) {
    const downloadButton = event.target.closest("[data-download]");
    if (downloadButton) {
      event.preventDefault();
      const record = getDownloadRecord(downloadButton.dataset.download);
      if (record) openDownload(record);
      return;
    }
    const tab = event.target.closest("[data-detail-tab]");
    if (tab) {
      const detail = state.apps.find(item => item.slug === parseRoute().slug);
      if (!detail) return;
      state.detailTab = tab.dataset.detailTab;
      const panel = $("#detail-tab-panel");
      const liveDetail = state.lastDetail || null;
      const versions = liveDetail && liveDetail.versions ? liveDetail.versions : [];
      const files = liveDetail && liveDetail.files ? liveDetail.files : [];
      const mapped = { ...detail, ...(liveDetail && liveDetail.app ? liveDetail.app : {}) };
      $$(".detail-tab").forEach(button => {
        const active = button === tab;
        button.classList.toggle("active", active);
        button.setAttribute("aria-selected", String(active));
      });
      if (panel) panel.innerHTML = renderTabsContent(state.detailTab, mapped, versions, files, liveDetail);
      return;
    }
    const categoryButton = event.target.closest("[data-category-term]");
    if (categoryButton) {
      const selected = categoryButton.dataset.categoryTerm || "";
      state.search = selected;
      goSearch(selected);
      return;
    }
    const quickButton = event.target.closest("[data-quick-filter]");
    if (quickButton) {
      state.quickFilter = quickButton.dataset.quickFilter;
      state.search = "";
      goSearch("");
      return;
    }
    if (event.target.closest("[data-clear-filter]")) {
      state.quickFilter = "";
      goSearch(state.search);
      return;
    }
    if (event.target.closest("[data-close-download]")) {
      closeDownload();
      return;
    }
    if (event.target.closest("#use-primary-server")) {
      if (state.activeDownload) state.activeDownload.url = state.activeDownload.primaryUrl;
      if (state.activeDownload) state.activeDownload.server = "Primary Server";
      $("#use-primary-server").textContent = "Selected";
      $("#use-fast-mirror").textContent = "Use fast mirror";
      $("#countdown-caption").textContent = "Primary Server selected. A short preparation check runs before the file opens.";
      return;
    }
    if (event.target.closest("#use-fast-mirror")) {
      if (state.activeDownload && state.activeDownload.mirrorUrl) {
        state.activeDownload.url = state.activeDownload.mirrorUrl;
        state.activeDownload.server = "Fast Mirror";
        $("#use-primary-server").textContent = "Use primary";
        $("#use-fast-mirror").textContent = "Selected";
        $("#countdown-caption").textContent = "Fast Mirror selected. A short preparation check runs before the file opens.";
      }
      return;
    }
    if (event.target.closest("#start-download")) {
      startCountdown();
      return;
    }
    if (event.target.closest("#theme-toggle") || event.target.closest("#mobile-theme-toggle")) {
      toggleTheme();
      return;
    }
    if (event.target.closest("#mobile-menu")) {
      const panel = $("#mobile-menu-panel");
      panel.hidden = !panel.hidden;
      $("#mobile-menu").classList.toggle("active", !panel.hidden);
      return;
    }
    if (event.target.closest("#mobile-search")) {
      state.search = "";
      goSearch("");
      setTimeout(() => $("#page-search")?.focus(), 0);
      return;
    }
    if (!event.target.closest("#mobile-menu-panel") && !event.target.closest("#mobile-menu")) {
      $("#mobile-menu-panel").hidden = true;
      $("#mobile-menu").classList.remove("active");
    }
  }

  function toggleTheme() {
    const rootElement = document.documentElement;
    const dark = rootElement.dataset.theme !== "dark";
    rootElement.dataset.theme = dark ? "dark" : "light";
    try { localStorage.setItem("tgm-theme", dark ? "dark" : "light"); } catch (_) {}
    const label = dark ? "Switch to light theme" : "Switch to dark theme";
    const button = $("#theme-toggle");
    if (button) button.setAttribute("aria-label", label);
  }

  function initializeTheme() {
    let chosen = "light";
    try {
      const saved = localStorage.getItem("tgm-theme");
      if (saved === "dark" || saved === "light") chosen = saved;
    } catch (_) {}
    document.documentElement.dataset.theme = chosen;
    const button = $("#theme-toggle");
    if (button) button.setAttribute("aria-label", chosen === "dark" ? "Switch to light theme" : "Switch to dark theme");
  }

  function handleSearchInput(value) {
    state.search = value;
    if (parseRoute().name !== "search") {
      location.hash = "#/search";
      return;
    }
    updateSearchResults();
  }

  function installEvents() {
    document.addEventListener("click", handleClick);
    window.addEventListener("hashchange", () => {
      $("#mobile-menu-panel").hidden = true;
      renderRoute();
    });
    const headerSearch = $("#header-search");
    if (headerSearch) headerSearch.addEventListener("input", event => handleSearchInput(event.target.value));
    root.addEventListener("input", event => {
      if (event.target.id === "page-search") {
        state.search = event.target.value;
        updateSearchResults();
      }
      if (event.target.id === "hero-search") {
        state.search = event.target.value;
      }
    });
    root.addEventListener("submit", event => {
      if (event.target.id === "hero-search-form") {
        event.preventDefault();
        const query = $("#hero-search")?.value || "";
        goSearch(query);
        setTimeout(() => {
          const pageInput = $("#page-search");
          if (pageInput) pageInput.focus();
        }, 0);
      }
    });
    root.addEventListener("change", event => {
      if (event.target.id === "sort-listings") {
        state.sort = event.target.value;
        if (parseRoute().name === "search") updateSearchResults();
        else renderRoute();
      }
    });
    $("#download-dialog").addEventListener("keydown", event => {
      if (event.key === "Escape") closeDownload();
    });
    document.addEventListener("keydown", event => {
      const target = event.target;
      const typing = target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (headerSearch) headerSearch.focus();
      } else if (event.key === "/" && !typing) {
        event.preventDefault();
        if (headerSearch) headerSearch.focus();
      } else if (event.key === "Escape") {
        closeDownload();
        $("#mobile-menu-panel").hidden = true;
      }
    });
  }

  async function init() {
    initializeTheme();
    installEvents();
    await loadCatalog();
    renderRoute();
    const headerSearch = $("#header-search");
    if (headerSearch) headerSearch.value = state.search;
    const contacts = window.TGM_CONTACT_LINKS || {};
    $$("[data-contact]").forEach(link => {
      const key = link.dataset.contact;
      if (contacts[key] && safeExternalUrl(contacts[key])) link.href = contacts[key];
    });
  }

  init().catch(error => {
    console.error("Techie Gamer Mods storefront failed to start.", error);
    root.setAttribute("aria-busy", "false");
    root.innerHTML = '<div class="page-shell"><div class="empty-state"><h2>Catalogue could not be loaded</h2><p>Refresh the page or try again when the network is available.</p></div></div>';
  });
})();