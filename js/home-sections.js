(() => {
  if (window.TGMHomeSections) return;

  const esc = (value) => String(value ?? "")
    .replace(/&/g,"&amp;")
    .replace(/</g,"&lt;")
    .replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;")
    .replace(/'/g,"&#039;");

  const text = (value) => String(value || "").trim();
  const norm = (value) => text(value).toLowerCase();

  const featureLine = (app) => {
    const features = Array.isArray(app.features)
      ? app.features.filter(Boolean).map(text).filter(Boolean)
      : [];
    if (features.length) return features.slice(0,3).join(" • ");
    const info = text(app.modTitle);
    return info || text(app.genre) || "Updated release";
  };

  const card = (app) => {
    const name = text(app.name) || "Untitled";
    const version = text(app.version) && text(app.version) !== "—" ? text(app.version) : "—";
    const size = text(app.size) && text(app.size) !== "—" ? text(app.size) : "—";
    const image = text(app.image) || text(app.icon_url) || "images/logo.png";
    const id = encodeURIComponent(app.slug || app.id || "");
    const category = norm(app.category);
    const badge = category === "games" ? "MOD" : "MOD";

    return `
      <article class="tgm-app-row" data-app-href="app.html?id=${id}" role="link" tabindex="0" aria-label="View ${esc(name)}">
        <a class="tgm-app-image-link" href="app.html?id=${id}" aria-label="View ${esc(name)}">
          <img src="${esc(image)}" alt="${esc(name)}" loading="lazy" onerror="this.src='images/logo.png'">
        </a>
        <div class="tgm-app-copy">
          <h3 title="${esc(name)}">${esc(name)}</h3>
        <div class="tgm-meta"><span>v${esc(version)}</span><span aria-hidden="true">·</span><span>${esc(size)}</span></div>
        <div class="tgm-featureline">${esc(featureLine(app))}</div>
        </div>
        <a class="tgm-badge" href="app.html?id=${id}">${badge}</a>
      </article>
    `;
  };

  const bindCardNavigation = (root) => {
    root.querySelectorAll(".tgm-app-row").forEach(row => {
      if (row.dataset.cardBound) return;
      row.dataset.cardBound = "1";
      row.addEventListener("click", event => {
        if (event.target.closest("a,button,input,select,textarea")) return;
        const href = row.dataset.appHref;
        if (href) window.location.href = href;
      });
      row.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        if (event.target.closest("a,button,input,select,textarea")) return;
        event.preventDefault();
        const href = row.dataset.appHref;
        if (href) window.location.href = href;
      });
    });
  };

  const renderGrid = (id, apps, emptyText) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = apps.length
      ? apps.map(card).join("")
      : `<p style="grid-column:1/-1;color:var(--muted);font-size:12px;padding:8px 2px">${esc(emptyText || "No releases yet.")}</p>`;
    bindCardNavigation(el);
  };

  const scoreForEssential = (app) => {
    const hay = norm([app.name,app.genre,app.description,app.slug].join(" "));
    const terms = ["tiktok","spotify","youtube","snap","photo","video","editor","music","browser","download","whatsapp","telegram","vpn","file","utility","social"];
    return terms.reduce((score, term) => score + (hay.includes(term) ? 10 : 0), 0);
  };

  const renderCategories = (apps) => {
    const appLinks = document.getElementById("appCategoryLinks");
    const gameLinks = document.getElementById("gameCategoryLinks");
    if (!appLinks || !gameLinks) return;

    const build = (category) => [...new Set(
      apps.filter(a => a.category === category)
        .map(a => text(a.genre))
        .filter(Boolean)
    )].sort((a,b) => a.localeCompare(b));

    const makeLinks = (genres, category) => genres.length
      ? genres.map(genre =>
          `<a href="#" data-hub-genre="${esc(genre)}" data-hub-category="${esc(category)}">${esc(genre)}</a>`
        ).join("")
      : "<span style='color:var(--muted);font-size:12px'>No categories yet.</span>";

    appLinks.innerHTML = makeLinks(build("apps"), "apps");
    gameLinks.innerHTML = makeLinks(build("games"), "games");

    if (!document.body.dataset.hubGenreBound) {
      document.body.dataset.hubGenreBound = "1";
      document.addEventListener("click", event => {
        const anchor = event.target.closest("[data-hub-genre]");
        if (!anchor) return;
        event.preventDefault();
        window.TGMLiveCatalog?.showGenre(
          anchor.dataset.hubCategory || "apps",
          anchor.dataset.hubGenre || ""
        );
      });
    }
  };

  let featuredKey = "";
  let featuredTimer = 0;
  let featuredIndex = 0;
  let featuredSlides = [];

  const showFeaturedSlide = (index) => {
    if (!featuredSlides.length) return;
    featuredIndex = (index + featuredSlides.length) % featuredSlides.length;
    featuredSlides.forEach((slide, slideIndex) => {
      const active = slideIndex === featuredIndex;
      slide.classList.toggle("is-active", active);
      slide.setAttribute("aria-hidden", active ? "false" : "true");
      document.getElementById("featuredDots")?.children[slideIndex]
        ?.setAttribute("aria-current", active ? "true" : "false");
    });
  };

  const startFeaturedTimer = () => {
    clearInterval(featuredTimer);
    if (featuredSlides.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    featuredTimer = window.setInterval(() => showFeaturedSlide(featuredIndex + 1), 7000);
  };

  const renderFeatured = async (apps) => {
    const root = document.getElementById("featuredCarousel");
    const track = document.getElementById("featuredTrack");
    const dots = document.getElementById("featuredDots");
    if (!root || !track || !dots || !window.TGMApi) return;

    const preferred = ["capcut-mod", "freefire-mod", "pubg-mod", "spotify-mod"];
    const published = apps.filter(app => app && app.id && app.category !== "tutorials");
    const byId = new Map(published.map(app => [String(app.slug || app.id).toLowerCase(), app]));
    const chosen = [
      ...preferred.map(id => byId.get(id)).filter(Boolean),
      ...published.slice().sort((a,b) => String(b.updated || "").localeCompare(String(a.updated || "")))
    ].filter((app, index, list) => list.findIndex(item => item.id === app.id) === index).slice(0, 4);
    const nextKey = chosen.map(app => app.slug || app.id).join("|");
    root.hidden = !chosen.length;
    if (!chosen.length || nextKey === featuredKey) return;
    featuredKey = nextKey;
    clearInterval(featuredTimer);
    featuredIndex = 0;
    featuredSlides = [];
    track.replaceChildren();
    dots.replaceChildren();

    const detailRows = await Promise.all(chosen.map(async app => {
      try {
        const detail = await window.TGMApi.getApp(app.slug || app.id, { timeoutMs: 6000 });
        const screenshot = (detail.screenshots || [])[0];
        return { app, art: screenshot ? window.TGMApi.imageUrl(screenshot.media_url) : window.TGMApi.imageForApp(app) };
      } catch (_) {
        return { app, art: window.TGMApi.imageForApp(app) };
      }
    }));
    if (featuredKey !== nextKey) return;

    detailRows.forEach(({ app, art }, index) => {
      const link = document.createElement("a");
      link.className = "tgm-featured-slide";
      link.href = "app.html?id=" + encodeURIComponent(app.slug || app.id);
      link.setAttribute("aria-label", "View " + (app.name || "featured release"));
      link.setAttribute("aria-hidden", index === 0 ? "false" : "true");
      link.style.setProperty("--feature-art", 'url("' + String(art).replace(/["\\]/g, "\\$&") + '")');

      const artWrap = document.createElement("div");
      artWrap.className = "tgm-featured-art-wrap";
      const image = document.createElement("img");
      image.className = "tgm-featured-art";
      image.src = art;
      image.alt = (app.name || "App") + " preview";
      image.loading = index === 0 ? "eager" : "lazy";
      image.onerror = () => { image.src = window.TGMApi.imageForApp(app); };
      artWrap.appendChild(image);

      const copy = document.createElement("div");
      copy.className = "tgm-featured-copy";
      const eyebrow = document.createElement("span");
      eyebrow.className = "tgm-featured-eyebrow";
      eyebrow.textContent = app.category === "games" ? "Featured game" : "Featured app";
      const heading = document.createElement("h2");
      heading.textContent = app.name || "Featured release";
      const description = document.createElement("p");
      description.textContent = String(app.modTitle || app.genre || "Explore the latest release on Techie Gamer Mods.")
        .replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 150);
      const meta = document.createElement("div");
      meta.className = "tgm-featured-meta";
      const icon = document.createElement("img");
      icon.src = window.TGMApi.imageForApp(app);
      icon.alt = "";
      const name = document.createElement("strong");
      name.textContent = app.name || "Release";
      const kind = document.createElement("span");
      kind.textContent = app.category === "games" ? "Game" : "App";
      meta.append(icon, name, kind);
      const cta = document.createElement("span");
      cta.className = "tgm-featured-cta";
      cta.innerHTML = "Explore release <span aria-hidden=\"true\">→</span>";
      copy.append(eyebrow, heading, description, meta, cta);
      link.append(artWrap, copy);
      track.appendChild(link);
      featuredSlides.push(link);

      const dot = document.createElement("button");
      dot.className = "tgm-featured-dot";
      dot.type = "button";
      dot.setAttribute("aria-label", "Show featured release " + (index + 1));
      dot.setAttribute("aria-current", index === 0 ? "true" : "false");
      dot.addEventListener("click", () => { showFeaturedSlide(index); startFeaturedTimer(); });
      dots.appendChild(dot);
    });

    if (!root.dataset.carouselBound) {
      root.dataset.carouselBound = "1";
      document.getElementById("featuredPrev")?.addEventListener("click", () => { showFeaturedSlide(featuredIndex - 1); startFeaturedTimer(); });
      document.getElementById("featuredNext")?.addEventListener("click", () => { showFeaturedSlide(featuredIndex + 1); startFeaturedTimer(); });
      root.addEventListener("pointerenter", () => clearInterval(featuredTimer));
      root.addEventListener("pointerleave", startFeaturedTimer);
      root.addEventListener("focusin", () => clearInterval(featuredTimer));
      root.addEventListener("focusout", startFeaturedTimer);
      root.addEventListener("keydown", event => {
        if (event.key === "ArrowLeft") { showFeaturedSlide(featuredIndex - 1); startFeaturedTimer(); }
        if (event.key === "ArrowRight") { showFeaturedSlide(featuredIndex + 1); startFeaturedTimer(); }
      });
      let pointerStart = null;
      root.addEventListener("touchstart", event => { pointerStart = event.changedTouches[0]?.clientX ?? null; }, { passive: true });
      root.addEventListener("touchend", event => {
        const end = event.changedTouches[0]?.clientX;
        const start = pointerStart;
        pointerStart = null;
        if (start == null || end == null || Math.abs(end - start) < 42) return;
        showFeaturedSlide(featuredIndex + (end < start ? 1 : -1));
        startFeaturedTimer();
      }, { passive: true });
    }
    showFeaturedSlide(0);
    startFeaturedTimer();
  };

  const sectionApps = (sectionId, apps) => {
    const published = apps.filter(a => a && a.id).slice().sort((a,b) =>
      String(b.updated || "").localeCompare(String(a.updated || ""))
    );
    const appRows = published.filter(a => a.category === "apps");
    const gameRows = published.filter(a => a.category === "games");

    if (sectionId === "essential-apps") {
      return appRows
        .filter(a => scoreForEssential(a) > 0)
        .sort((a,b) =>
          scoreForEssential(b) - scoreForEssential(a) ||
          String(a.name).localeCompare(String(b.name))
        );
    }

    if (sectionId === "games-mod-latest") {
      return gameRows;
    }

    if (sectionId === "premium-apps-latest") {
      return appRows.filter(a =>
        /premium|pro|unlocked|ad.?free|no ads|mod/i.test(
          [a.modTitle,a.description,a.genre].join(" ")
        )
      );
    }

    if (sectionId === "editors-choice") {
      const essential = new Set(
        appRows.filter(a => scoreForEssential(a) > 0).map(a => a.id)
      );
      const premium = new Set(
        appRows.filter(a =>
          /premium|pro|unlocked|ad.?free|no ads|mod/i.test(
            [a.modTitle,a.description,a.genre].join(" ")
          )
        ).map(a => a.id)
      );
      const games = new Set(gameRows.map(a => a.id));
      return published.filter(a =>
        !essential.has(a.id) && !premium.has(a.id) && !games.has(a.id)
      );
    }

    if (sectionId === "early-access") {
      return published.filter(a =>
        /early access|beta|early-access|preview|test build/i.test(
          [a.name,a.genre,a.description].join(" ")
        )
      );
    }

    return [];
  };

  const renderSection = (sectionId, apps) => {
    const gridBySection = {
      "essential-apps": "essentialAppsGrid",
      "games-mod-latest": "gamesLatestGrid",
      "premium-apps-latest": "premiumAppsGrid",
      "editors-choice": "editorsChoiceGrid",
      "early-access": "earlyAccessGrid"
    };
    const gridId = gridBySection[sectionId];
    if (!gridId) return [];

    const matches = sectionApps(sectionId, apps);
    const labels = {
      "essential-apps": "No essential app releases yet.",
      "games-mod-latest": "No game releases yet.",
      "premium-apps-latest": "No premium app releases yet.",
      "editors-choice": "No editor's choice releases yet.",
      "early-access": "No early-access releases yet."
    };
    renderGrid(gridId, matches, labels[sectionId]);
    return matches;
  };

  const render = (apps) => {
    if (!Array.isArray(apps)) return;

    const published = apps.filter(a => a && a.id).slice().sort((a,b) =>
      String(b.updated || "").localeCompare(String(a.updated || ""))
    );

    const appRows = published.filter(a => a.category === "apps");
    const gameRows = published.filter(a => a.category === "games");

    renderFeatured(published);

    const essential = appRows
      .slice()
      .sort((a,b) => scoreForEssential(b)-scoreForEssential(a) || String(a.name).localeCompare(String(b.name)))
      .slice(0,4);

    const gamesLatest = gameRows.slice(0,4);

    const premium = appRows.slice(0,8).filter(a =>
      /premium|pro|unlocked|ad.?free|no ads|mod/i.test(
        [a.modTitle,a.description,a.genre].join(" ")
      )
    ).slice(0,4);

    const used = new Set([...essential,...gamesLatest,...premium].map(a => a.id));
    const editors = published
      .filter(a => !used.has(a.id))
      .slice(0,4);

    const early = published.filter(a =>
      /early access|beta|early-access|preview|test build/i.test(
        [a.name,a.genre,a.description].join(" ")
      )
    ).slice(0,4);

    renderGrid("essentialAppsGrid", essential, "No essential app releases yet.");
    renderGrid("gamesLatestGrid", gamesLatest, "No game releases yet.");
    renderGrid("premiumAppsGrid", premium, "No premium app releases yet.");
    renderGrid("editorsChoiceGrid", editors, "No editor's choice releases yet.");

    const earlySection = document.getElementById("early-access");
    if (earlySection) {
      earlySection.hidden = early.length === 0;
      if (early.length) renderGrid("earlyAccessGrid", early, "No early-access releases yet.");
    }

    renderCategories(published);
  };

  window.TGMHomeSections = { render, renderSection, sectionApps };
})();
