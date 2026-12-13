# Techie Gamer Mods

A lightweight Android app and game catalogue hosted on GitHub Pages, with release metadata and file storage served by the existing Cloudflare Worker, D1 and R2 backend.

## Public routes

- `/` — Home
- `#/apps` — App Mods
- `#/games` — Game Mods
- `#/tutorials` — Modding guides
- `#/updates` — Dated release updates
- `#/app/<slug>` — App or game detail
- `#/search` — Instant catalogue search

The legacy `app.html?id=<slug>`, `download.html?id=<slug>` and `tutorial.html` URLs redirect into the hash-routed storefront so old links remain usable on GitHub Pages.

## Catalogue data

The site loads:
- `data/apps.json`
- `data/games.json`
- `data/tutorials.json`

The app and game JSON files preserve older catalogue entries for discovery. They are explicitly marked as archived and do not contain working download URLs. A listing receives a download action only when the Cloudflare API returns a published APK file for that app/version. Do not add example URLs, invented checksums, scan claims, ratings or mirror links to these files.

The storefront first requests published records from `/api/apps?limit=100`. Live API records take precedence over matching archived entries. The static JSON catalogues fill gaps when the API is unavailable or a historic listing is not currently published.

## Add an archived catalogue entry

Add an object to the relevant JSON file using this shape:

```json
{
  "slug": "example-app",
  "name": "Example App",
  "publisher": "Publisher name",
  "genre": "Tools",
  "packageName": "com.publisher.example",
  "officialUrl": "https://play.google.com/store/apps/details?id=com.publisher.example",
  "icon": "images/example.png",
  "legacyVersion": "1.0.0",
  "legacySize": "42 MB",
  "featureTag": "Feature described in the listing",
  "featureTags": ["Feature one", "Feature two"],
  "description": "A concise description.",
  "category": "apps",
  "catalogOnly": true
}
```

Archived records are informational only until a real release is created and published through Admin. Do not add an invented APK URL.

## Publish a real release

Use the Admin CMS at `/admin/`. Create or edit the app, create a version, upload the actual file, and publish it through the existing Worker. The public storefront then reads the published version, release size, SHA-256, architecture, screenshots and available downloads from the API.

## Backend

- Public API: `https://techie-gamer-mods-api.techiegamermods.workers.dev`
- Health endpoint: `/api/health`
- App list: `/api/apps`
- App detail: `/api/apps/<slug>`
- APK download: `/download/<file_id>`

The public site never receives Cloudflare R2 credentials or the Admin token.

## Local preview

Because this is static HTML, serve the repository root with a local static server (for example, `python -m http.server 8000`) and open the local address. Opening `index.html` directly as a file may block JSON fetches in some browsers.
