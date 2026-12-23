(() => {
  if (window.TGMHomeSections) return;

  const text = value => String(value || "").trim();
  const norm = value => text(value).toLowerCase();
  const escapeHtml = value => String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#039;"
  }[ch]));
  const category = app => text(app.category || app.category_slug || "apps");
  const displayName = app => text(app.name).replace(/\s+MOD(?: APK)?$/i, "").trim() || "Untitled";
  const dateValue = value => {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(undefined, { year:"numeric", month:"short", day:"numeric" });
  };
  const newest = list => list.slice().sort((a,b) =>
    String(b.updated || b.updated_at || "").localeCompare(String(a.updated || a.updated_at || "")) ||
    displayName(a).localeCompare(displayName(b))
  );

  const scoreForEssential = app => {
    const hay = [app.name,app.genre,app.description,app.slug].join(" ").toLowerCase();
    return ["tiktok","spotify","youtube","snap","photo","video","editor","music","browser","download","whatsapp","telegram","vpn","file","utility","social"]
      .reduce((score, term) => score + (hay.includes(term) ? 10 : 0), 0);
  };

  const imageFor = app => {
    const raw = text(app.image || app.icon || app.icon_url);
    return raw || (window.TGMApi && window.TGMApi.imageForApp ? window.TGMApi.imageForApp(app) : "images/logo.png");
  };

  const bindCardNavigation = root => {
    root.querySelectorAll(".tgm-app-row").forEach(row => {
      if (row.dataset.cardBound) return;
      row.dataset.cardBound = "1";
      row.addEventListener("click", event => {
        if (event.target.closest("a,button,input,select,textarea")) return;
        if (row.dataset.appHref) window.location.href = row.dataset.appHref;
      });
      row.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        if (event.target.closest("a,button,input,select,textarea")) return;
        event.preventDefault();
        if (row.dataset.appHref) window.location.href = row.dataset.appHref;
      });
    });
  };

  const rowCard = app => {
    const name = displayName(app);
    const slug = encodeURIComponent(app.slug || app.id || "");
    const kind = category(app);
    const categoryLabel = kind === "games" ? "Game" : kind === "tutorials" ? "Tutorial" : (text(app.genre) || "App");
    const rating = Number(app.rating);
    const meta = categoryLabel + (rating > 0 ? " · " + rating.toFixed(1) + " ★" : "");
    const image = imageFor(app);
    return '<article class="tgm-app-row" data-app-href="app.html?id=' + slug + '" role="link" tabindex="0" aria-label="View ' + escapeHtml(name) + '">' +
      '<a class="tgm-app-image-link" href="app.html?id=' + slug + '" aria-label="Open ' + escapeHtml(name) + '">' +
      '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(name) + '" loading="lazy" decoding="async" onerror="this.src=&#39;images/logo.png&#39;"></a>' +
      '<div class="tgm-app-copy"><h3 title="' + escapeHtml(name) + '">' + escapeHtml(name) + '</h3>' +
      '<div class="tgm-meta"><span>' + escapeHtml(meta) + '</span></div></div></article>';
  };

  const renderGrid = (id, apps, emptyText, limit) => {
    const target = document.getElementById(id);
    if (!target) return [];
    const list = Array.isArray(apps) ? apps.slice(0, limit || apps.length) : [];
    target.innerHTML = list.length
      ? list.map(rowCard).join("")
      : '<p class="tgm-empty-grid">' + escapeHtml(emptyText || "No releases are available yet.") + '</p>';
    bindCardNavigation(target);
    return list;
  };

  const collectionGroups = [
    { title:"Video & Photo Editing", test:app => /video|photo|image|editor|motion|camera/.test([app.name,app.genre,app.modTitle].join(" ").toLowerCase()) },
    { title:"Music & Social", test:app => /music|audio|social|communication|messenger|streaming/.test([app.name,app.genre].join(" ").toLowerCase()) },
    { title:"Tools & Utilities", test:app => /tool|utility|browser|file manager|downloader|productivity|vpn/.test([app.name,app.genre].join(" ").toLowerCase()) }
  ];

  const renderCollections = apps => {
    const grid = document.getElementById("collectionsGrid");
    const section = document.getElementById("collections-section");
    if (!grid || !section) return;
    const groups = collectionGroups.map(group => ({
      title:group.title,
      items:apps.filter(app => category(app) === "apps" && group.test(app))
    })).filter(group => group.items.length);
    if (!groups.length) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    grid.replaceChildren();
    groups.slice(0,3).forEach(group => {
      const card = document.createElement("a");
      card.className = "tgm-collection-card";
      card.href = "index.html#apps";
      card.setAttribute("aria-label", group.title + ", " + group.items.length + " listings");
      const stack = document.createElement("span");
      stack.className = "tgm-collection-stack";
      group.items.slice(0,3).forEach((app,index) => {
        const img = document.createElement("img");
        img.src = imageFor(app);
        img.alt = "";
        img.loading = "lazy";
        img.style.setProperty("--stack-index", String(index));
        img.onerror = () => { img.onerror = null; img.src = "images/logo.png"; };
        stack.appendChild(img);
      });
      const title = document.createElement("strong");
      title.textContent = group.title;
      const count = document.createElement("span");
      count.textContent = group.items.length + (group.items.length === 1 ? " listing" : " listings");
      card.append(stack,title,count);
      grid.appendChild(card);
    });
  };

  const loadGuides = async () => {
    try {
      const response = await fetch("data/tutorials.json", { cache:"no-cache" });
      if (!response.ok) return [];
      const data = await response.json();
      return Array.isArray(data) ? data : [];
    } catch (_) { return []; }
  };
  let guidePromise = null;

  const renderTutorialsUpdates = async apps => {
    const grid = document.getElementById("tutorialsUpdatesGrid");
    const section = document.getElementById("tutorials-updates-section");
    if (!grid || !section) return;
    guidePromise = guidePromise || loadGuides();
    const guides = await guidePromise;
    const guidesFeed = guides.slice(0,2).map(guide => ({
      type:"Tutorial",
      title:guide.title,
      excerpt:guide.excerpt,
      meta:guide.readingMinutes ? guide.readingMinutes + " min read" : (guide.category || "Guide"),
      href:"index.html#tutorials",
      date:""
    }));
    const updatesFeed = newest(apps.filter(app => app.updated || app.updated_at)).slice(0,3).map(app => ({
      type:"Release update",
      title:displayName(app) + (app.version ? " v" + app.version : ""),
      excerpt:text(app.modTitle || app.genre || "Release information"),
      meta:category(app) === "games" ? "Game" : "App",
      href:"app.html?id=" + encodeURIComponent(app.slug || app.id),
      date:app.updated || app.updated_at
    }));
    const feed = guidesFeed.concat(updatesFeed).slice(0,3);
    if (!feed.length) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    grid.replaceChildren();
    feed.forEach(item => {
      const link = document.createElement("a");
      link.className = "tgm-feed-card";
      link.href = item.href;
      const kind = document.createElement("span");
      kind.className = "tgm-feed-kind";
      kind.textContent = item.type;
      const title = document.createElement("strong");
      title.textContent = item.title;
      const excerpt = document.createElement("p");
      excerpt.textContent = item.excerpt;
      const meta = document.createElement("span");
      meta.className = "tgm-feed-meta";
      meta.textContent = (dateValue(item.date) ? dateValue(item.date) + " · " : "") + item.meta;
      link.append(kind,title,excerpt,meta);
      grid.appendChild(link);
    });
  };

  const sectionApps = (sectionId, apps) => {
    const appRows = apps.filter(app => category(app) === "apps");
    const gameRows = apps.filter(app => category(app) === "games");
    if (sectionId === "essential-apps") return appRows.filter(app => scoreForEssential(app) > 0).sort((a,b) => scoreForEssential(b)-scoreForEssential(a));
    if (sectionId === "games-mod-latest") return newest(gameRows);
    if (sectionId === "latest-apps") return newest(appRows);
    if (sectionId === "premium-apps-latest") return appRows.filter(app => /premium|pro|unlocked|ad.?free|no ads|mod/i.test([app.modTitle,app.description,app.genre].join(" ")));
    return [];
  };

  const renderSection = (sectionId, apps) => {
    const map = {
      "essential-apps":"essentialAppsGrid",
      "games-mod-latest":"gamesLatestGrid",
      "latest-apps":"latestAppsGrid",
      "premium-apps-latest":"premiumAppsGrid"
    };
    if (!map[sectionId]) return [];
    return renderGrid(map[sectionId],sectionApps(sectionId,apps),"No matching releases are available.");
  };

  const render = apps => {
    if (!Array.isArray(apps)) return;
    const published = newest(apps.filter(app => app && app.id));
    const appRows = published.filter(app => category(app) === "apps");
    const gameRows = published.filter(app => category(app) === "games");
    const essential = appRows.slice().sort((a,b) => scoreForEssential(b)-scoreForEssential(a)).slice(0,4);
    const premium = appRows.filter(app => /premium|pro|unlocked|ad.?free|no ads|mod/i.test([app.modTitle,app.description,app.genre].join(" "))).slice(0,6);
    renderGrid("essentialAppsGrid",essential,"No essential app releases yet.");
    renderGrid("gamesLatestGrid",newest(gameRows),"No game releases yet.",12);
    renderGrid("latestAppsGrid",newest(appRows),"No app releases yet.",12);
    renderGrid("premiumAppsGrid",premium,"No premium app releases yet.",6);
    renderCollections(published);
    renderTutorialsUpdates(published);
  };

  window.TGMHomeSections = { render, renderSection, sectionApps };
})();