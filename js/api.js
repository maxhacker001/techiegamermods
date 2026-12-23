(() => {
  const base = String(window.TGM_API_BASE || "").replace(/\/$/, "");
  if (!base) return;

  const formatBytes = (bytes) => {
    const n = Number(bytes || 0);
    if (!n) return "—";
    const units = ["B","KB","MB","GB","TB"];
    const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), units.length - 1);
    const amount = n / Math.pow(1024, i);
    const label = i ? amount.toFixed(2).replace(/\\.?0+$/, "") : String(Math.round(amount));
    return label + " " + units[i];
  };

  // Catalog icons are stored locally from official Google Play listings.
  // SnapTube uses the app icon published on its official website.
  const iconFallbacks = {
    "inshot-mod": "images/app-icons/inshot-mod.png",
    "capcut-mod": "images/app-icons/capcut-mod.png",
    "spotify-mod": "images/app-icons/spotify-mod.jpg",
    "remini-mod": "images/app-icons/remini-mod.png",
    "alight-motion-mod": "images/app-icons/alight-motion-mod.png",
    "kinemaster-mod": "images/app-icons/kinemaster-mod.png",
    "vn-mod": "images/app-icons/vn-mod.png",
    "powerdirector-mod": "images/app-icons/powerdirector-mod.png",
    "canva-mod": "images/app-icons/canva-mod.png",
    "gbwhatsapp-mod": "images/app-icons/gbwhatsapp-mod.png",
    "picsart-mod": "images/app-icons/picsart-mod.png",
    "photoroom-mod": "images/app-icons/photoroom-mod.png",
    "truecaller-mod": "images/app-icons/truecaller-mod.png",
    "snaptube-mod": "images/app-icons/snaptube-mod.png",
    "telegram-premium-mod": "images/app-icons/telegram-premium-mod.png",
    "insta-thunder-mod": "images/app-icons/insta-thunder-mod.png",
    "twitter-gold-mod": "images/app-icons/twitter-gold-mod.jpg",
    "netflix-mod": "images/app-icons/netflix-mod.png",
    "crunchyroll-mod": "images/app-icons/crunchyroll-mod.png",
    "freefire-mod": "images/app-icons/freefire-mod.png",
    "pubg-mod": "images/app-icons/pubg-mod.png",
    "mlbb-mod": "images/app-icons/mlbb-mod.png",
    "subway-surfers-mod": "images/app-icons/subway-surfers-mod.png",
    "candy-crush-mod": "images/app-icons/candy-crush-mod.png",
    "clash-clans-mod": "images/app-icons/clash-clans-mod.png",
    "roblox-mod": "images/app-icons/roblox-mod.png",
    "cod-mobile-mod": "images/app-icons/cod-mobile-mod.jpg",
    "among-us-mod": "images/app-icons/among-us-mod.jpg",
    "brawl-stars-mod": "images/app-icons/brawl-stars-mod.png",
    "shadow-fight-3-mod": "images/app-icons/shadow-fight-3-mod.png",
    "dream-league-mod": "images/app-icons/dream-league-mod.png",
    "hill-climb-mod": "images/app-icons/hill-climb-mod.png",
    "8-ball-pool-mod": "images/app-icons/8-ball-pool-mod.png",
    "stumble-guys-mod": "images/app-icons/stumble-guys-mod.png",
    "lucky-patcher-guide": "images/luckypatcher.png",
    "mt-manager-tutorial": "images/mtmanager.png"
  };


  const imageUrl = (value) => {
    if (!value) return "images/logo.png";
    const raw = String(value).trim();
    if (/^https?:\/\//i.test(raw)) return raw;
    const clean = raw.replace(/^\.\//, "").replace(/^\//, "");
    return base + "/" + clean;
  };

  const imageForApp = (record = {}) => {
    const slug = String(record.slug || record.id || "").trim();
    const value = String(record.icon_url || record.image || "").trim();

    // A live record can legitimately have no icon. Use the per-app fallback
    // before falling back to the Techie Gamer logo.
    if (iconFallbacks[slug]) {
      if (!value || /(?:^|\/)logo\.png$/i.test(value) || /(?:maxhacker001\.github\.io\/techiegamermods\/images\/|^\.?\/?images\/(?!app-icons\/))/i.test(value)) {
        return iconFallbacks[slug];
      }
    }

    return value ? imageUrl(value) : (iconFallbacks[slug] || "images/logo.png");
  };

  const normalizeListApp = (row) => ({
    id: row.slug || row.id,
    slug: row.slug || row.id,
    name: row.name,
    category: row.category_slug,
    version: row.latest_version || "—",
    size: formatBytes(row.latest_size_bytes),
    image: imageForApp(row),
    modTitle: row.latest_mod_info || "Release information",
    updated: row.updated_at || "",
    publisher: row.publisher || "",
    genre: row.genre || "",
    playstore: row.play_store_url || "",
    description: row.description_html || "",
    features: row.latest_mod_info ? [row.latest_mod_info] : []
  });

  window.TGMApi = {
    base,
    formatBytes,
    imageUrl,
    imageForApp,
    normalizeListApp,
    async getApp(slug, options = {}) {
      const timeoutMs = Number(options.timeoutMs || 10000);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(base + "/api/apps/" + encodeURIComponent(slug), {
          headers: { accept: "application/json" },
          signal: options.signal || controller.signal
        });
        if (!response.ok) throw new Error("API returned HTTP " + response.status);
        return response.json();
      } finally {
        clearTimeout(timer);
      }
    },
    async listApps(params = {}, options = {}) {
      const query = new URLSearchParams(params);
      const timeoutMs = Number(options.timeoutMs || 10000);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(base + "/api/apps?" + query.toString(), {
          headers: { accept: "application/json" },
          signal: options.signal || controller.signal
        });
        if (!response.ok) throw new Error("API returned HTTP " + response.status);
        return response.json();
      } finally {
        clearTimeout(timer);
      }
    },
    async getReviews(slug, options = {}) {
      const timeoutMs = Number(options.timeoutMs || 10000);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(base + "/api/apps/" + encodeURIComponent(slug) + "/reviews", {
          headers: { accept: "application/json" },
          signal: options.signal || controller.signal
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || ("API returned HTTP " + response.status));
        return data;
      } finally {
        clearTimeout(timer);
      }
    },
    async submitReview(slug, review, options = {}) {
      const timeoutMs = Number(options.timeoutMs || 10000);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(base + "/api/apps/" + encodeURIComponent(slug) + "/reviews", {
          method: "POST",
          headers: { accept: "application/json", "content-type": "application/json" },
          body: JSON.stringify(review),
          signal: options.signal || controller.signal
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || ("API returned HTTP " + response.status));
        return data;
      } finally {
        clearTimeout(timer);
      }
    }
  };
})();
