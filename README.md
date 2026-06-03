# HolyBible

Open-source multi-version Bible reader — searchable, with text-to-speech. 30+ versions across 20+ languages. Built with React 19 + TypeScript + webpack.

**Live demos**:
- [HolyBible](https://bible.aliving.stream) — multi-language Bible reader
- [LuminaVerse](https://lv.aliving.stream) — new tab dashboard (this project originated from it)

## Features

- **30+ Bible versions** — Chinese (恢复版, 和合本), KJV, Darby, ASV, Reina-Valera, Segond 1910, 口語訳, 개역한글판, and many more
- **Full-text search** — search verses and footnotes across all 66 books
- **Multi-version parallel view** — up to 5 versions side by side
- **Text-to-speech** — read aloud with per-language voice selection
- **Footnotes & outlines** — rich annotation support with cross-reference navigation
- **Dark / Light / Classic themes** — three reading modes
- **i18n** — UI translated into 25+ languages (auto-detected from browser)
- **Responsive** — sidebar, chapter picker, bottom toolbar for mobile
- **Offline-ready** — IndexedDB caching with Workbox service worker

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Download Bible CSV data
node scripts/download-bible-data.js

# 3. Start dev server
npm run dev
```

The dev server runs at `http://localhost:3000`.

## Environment Variables

Copy `.env.example` to `.env` and fill in the values:

| Variable | When needed | Description |
|---|---|---|
| `BIBLE_DATA_BASE` | Production build | Base URL for Bible CSV data (e.g., your CDN) |

In dev mode, Bible data is served from `public/data/` — no env variables needed.

## Project Structure

```
holybible/
├── public/
│   ├── data/           # Bible CSV files (served locally in dev)
│   └── shared/icons/   # App icons (128/96/48/32px)
├── src/
│   ├── App.tsx         # Main Bible reader (search, TTS, cross-refs)
│   ├── app.css         # Reader styles
│   ├── main.tsx        # Entry point
│   ├── Root.tsx        # Root component (providers + router)
│   ├── global.d.ts     # Global type declarations
│   ├── api.ts          # API helpers
│   ├── polyfills.ts    # ES polyfills (core-js)
│   ├── styles.sass     # Global styles
│   ├── components/     # Settings UI components
│   ├── contexts/       # React contexts (error, time, UI)
│   ├── db/             # App state schema, actions, IndexedDB persistence
│   ├── hooks/          # Custom hooks (debounce, toggle, keypress, time, etc.)
│   ├── lib/            # Low-level DB abstraction (in-memory DB, storage, streaming)
│   ├── locales/        # i18n messages — 49 languages with whitelists
│   ├── plugins/        # Plugin API type definitions
│   ├── routes/         # Hash router config
│   ├── services/       # Bible data loader, CSV parser, version definitions
│   └── subscription/   # Subscription type definitions
├── scripts/
│   └── download-bible-data.js   # Download all CSV data for local dev
├── target/web/index.html        # HTML template
├── webpack.config.js
├── tsconfig.json
├── .env.example
├── .gitignore
├── LICENSE                      # MIT
└── README.md
```

## Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start webpack dev server at :3000 |
| `npm run build` | Production build to `dist/web/` |
| `npm run deploy` | Build + deploy |
| `node scripts/download-bible-data.js` | Download Bible CSV data for local dev |

## Data Sources

Bible data originates from the [SWORD Project](https://www.crosswire.org/sword/) and has been reformatted and supplemented for this app. The included CSV files are public domain translations:

| Language | Version |
|---|---|
| Chinese (zh) | 和合本 (ChiUns) |
| Chinese (zh-TW) | 和合本 (ChiUn) |
| English | KJV, ASV, Darby |
| All other languages | See `src/services/bible.ts` |

Per version, the following CSV tables are used:

| File | Source | Description |
|---|---|---|
| `{version}.csv` | SWORD (reformatted) | Verse text |
| `book_name.csv` | SWORD | Book list with names and acronyms |
| `footnote.csv` | SWORD | Verse footnotes / annotations |
| `outline.csv` | SWORD | Book/chapter outlines |
| `book_intro.csv` | Built separately | Book introductions (supplementary) |
| `topic.csv` | Built separately | Book topics (supplementary) |

**Some versions are not included** in this repository due to data availability considerations. If you need additional versions, you can place their CSV files under `public/data/{lang}/{version}/` and the app will load them automatically.

If you don't have certain versions, adjust `src/services/bible.ts` to comment out the corresponding entries in `BIBLE_VERSIONS` — this keeps the version picker clean. The app handles missing data gracefully: if a CSV isn't found, it's silently skipped.

**Production**: Set `BIBLE_DATA_BASE` in `.env` to your CDN URL. Data is fetched at runtime and cached in IndexedDB.

## Deployment

Build output goes to `dist/web/` — it's a static site that can be hosted anywhere: Cloudflare Pages, Netlify, Vercel, GitHub Pages, Nginx, or any static file server.

The `npm run deploy` script uses Wrangler for Cloudflare Pages by default. Change it in `package.json` to deploy to your preferred platform.

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | React 19 + TypeScript 5 |
| Bundler | webpack 5 (ts-loader, sass-loader) |
| UI | Ant Design 5 + custom CSS/sass |
| Routing | react-router-dom 7 (hash router) |
| i18n | react-intl 7 + in-browser-language |
| Offline | Workbox service worker + IndexedDB |
| Data | CSV files (local or CDN) |

## License

MIT
