# BrickVault

**Live app:** https://viljolehmus-cyber.github.io/brickvault/

BrickVault is a web app for LEGO® collectors. It can:

- **Identify sets from instruction booklets.** Photograph a booklet cover and BrickVault reads the set number on your device with OCR, then looks the set up on Rebrickable.
- **Organise your collection.** Search, filter, sort, add notes and track a build status for every set.
- **Help you rebuild old sets from mixed bricks.** Tick off each required part as you find it, and keep a list of missing pieces.

It is a static site (React + TypeScript + Vite + Tailwind CSS) that runs entirely in the browser and is hosted on GitHub Pages. You can also install it as an app (PWA) on desktop and mobile. There is no backend server, and nobody needs Node.js to use the published app.

---

## Features

| Area | What it does |
| --- | --- |
| **Manual Scanner** | Camera capture (native camera on phones, live webcam on desktop) or image upload / drag-and-drop. Canvas preprocessing (resize, grayscale, contrast stretch, auto-gamma for dark photos, adaptive thresholding, inversion) and several Tesseract.js passes, so angled, dark and low-contrast photos still work. Shows ranked candidates; you can rotate the photo, select the area around the number, retry, or type the number. **Nothing is added until you confirm.** |
| **Set lookup** | Rebrickable API v3. "75192" also finds variants such as "75192-2". Clear messages for a missing key, a wrong key, set not found, offline, rate limits and server errors, with manual entry as a fallback every time. |
| **Dashboard** | Real counts from your collection (sets, completed, being rebuilt, estimated pieces), a status breakdown, a "continue rebuilding" list and recently added sets. |
| **My Collection** | Grid with search, theme filter, status filter and sorting. Add sets manually, edit them, and remove them (with confirmation). |
| **Set details** | Large image, facts, build status, auto-saving notes, booklet photo, required parts inventory, and a missing-parts list you can copy or export as CSV. |
| **Build Studio** | Per-set rebuilding with found counters, "all found" and "missing" toggles, grouping by colour or part type, filters, a progress ring and bar, and automatic saving. It offers to update the build status when you finish. |
| **Parts Inventory** | Parts **required by your sets** (aggregated across sets, showing which sets use each part) shown separately from parts you've **confirmed you own** (found while rebuilding, plus loose pieces you add). BrickVault never assumes you own a part just because a set lists it. |
| **Backup** | Export and import JSON (photos optional). On import you choose to merge or replace. |
| **PWA** | Installable, cached app shell, offline fallback, update prompt, and OCR that keeps working offline after its first download. |

> Part tracking is manual. BrickVault does not recognise individual LEGO pieces from photos.

---

## Run locally

Requirements: Node.js 20.19+ (22 LTS recommended).

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5173. The `predev` / `prebuild` scripts copy the Tesseract.js worker, WebAssembly core and English language data from `node_modules` into `public/ocr/`. That folder is git-ignored and regenerated on every build.

Other scripts:

```bash
npm run build      # type-check + production build into dist/
```

```bash
npm run preview    # serve the production build at http://localhost:4173/brickvault/
```

---

## Configure Rebrickable

BrickVault never ships an API key in its source code. Each user enters their own key in the app:

1. Create a free account at [rebrickable.com](https://rebrickable.com).
2. Go to **Profile → Settings → API** and generate an API key.
3. In BrickVault, open **Settings → Rebrickable**, paste the key, press **Save**, then **Test**.

The key is stored in this browser's LocalStorage and sent only to `rebrickable.com`. **Browser storage is not a secure secret vault**: scripts on the same origin and anyone with access to the browser profile can read it. Use a key you're happy to regenerate.

Without a key, the scanner still reads set numbers, and you can add sets and parts by hand.

All API code lives in [`src/lib/rebrickable.ts`](src/lib/rebrickable.ts), so you can swap the data source without touching the UI.

---

## Publish to GitHub

```bash
git init
```

```bash
git add .
```

```bash
git commit -m "BrickVault"
```

```bash
git branch -M main
```

```bash
git remote add origin https://github.com/<your-user>/<your-repo>.git
```

```bash
git push -u origin main
```

## Enable GitHub Pages

1. In your repository on GitHub, open **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Push to `main` (or run the workflow manually from the **Actions** tab).

The workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) installs dependencies, builds and deploys `dist/` to Pages. It sets Vite's base path automatically:

- A project repo such as `brickvault` is served at `https://<user>.github.io/brickvault/` with `BASE_PATH=/brickvault/`.
- A `<user>.github.io` repo, which serves from the root, uses `BASE_PATH=/`.

For a custom domain, set `BASE_PATH: /` in the workflow's build step.

BrickVault uses hash-based routing (`/#/collection`), so every page works on GitHub Pages without server rewrites, including on reload and from deep links.

---

## Install BrickVault as an app

- **Chrome / Edge (desktop and Android):** use the install icon in the address bar, the **Install BrickVault** button in the sidebar, or **Settings → Install BrickVault**.
- **iPhone / iPad (Safari):** tap **Share → Add to Home Screen → Add**.
- **Firefox desktop** doesn't support installing web apps, but BrickVault works normally in the browser.

### What works offline

| Works offline | Needs internet |
| --- | --- |
| The app itself, your collection, photos, notes, Build Studio, Parts Inventory, backup and restore | Rebrickable set lookups and parts-list downloads (never cached) |
| Booklet OCR, after the engine has been downloaded once | The first OCR use, about 7 MB, served from your own site. **Settings → Manual Scanner → Download now** fetches it ahead of time. |

Set and part images you've already viewed are cached for offline use.

---

## Data & privacy

- Collection data and photos are stored in **IndexedDB**. Lightweight settings are stored in **LocalStorage**. BrickVault asks the browser for persistent storage, so the browser is less likely to evict your data.
- Data never leaves your device except for requests to Rebrickable.
- Clearing site data in your browser deletes your collection. **Export a backup regularly** (Settings → Backup & data).

## Project structure

```
src/
  types.ts                 LegoSet, SetPart, UserPart, BuildProgress, Collection, UserSettings
  lib/
    rebrickable.ts         Rebrickable API service (the only module that talks to the API)
    ocr.ts                 Tesseract.js worker + multi-pass recognition
    imageProcessing.ts     Canvas preprocessing (resize, grayscale, contrast, threshold)
    setNumber.ts           Set-number validation + OCR candidate extraction/ranking
    db.ts                  IndexedDB persistence (idb)
    settings.ts            LocalStorage settings
    backup.ts              JSON export/import
    parts.ts               Progress maths and parts aggregation
  store/CollectionContext.tsx   App state with write-through persistence
  components/              UI primitives, layout, set/part/scanner components
  pages/                   Dashboard, Collection, SetDetail, Scanner, BuildStudio, PartsInventory, Settings
scripts/copy-ocr-assets.mjs     Copies OCR engine files into public/ocr at build time
```

---

LEGO® is a trademark of the LEGO Group, which does not sponsor, authorise or endorse this project. Set data comes from [Rebrickable](https://rebrickable.com).
