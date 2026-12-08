# MoDaaktar — Project Rules

## Deployment (Hostinger)

- Hostinger's Node runner (lsnode/Passenger) starts the app with `node dist-server/server.js` — **`dist-server/server.js` is always the entry file**.
- A production build must always produce `dist-server/app.js` (bundled `server.ts`) and `dist-server/server.js` (entry that requires `app.js`). The build script handles this (`npm run build`); never remove `hostinger-entry.ts`.
- The deployable zip is built at the repo root as `modaaktar-dist-<YYYY-MM-DD>.zip` (e.g. `modaaktar-dist-2026-12-08.zip`) containing:
  - the contents of `dist/` at the archive root (static site, `.htaccess`, `404.html`, `500.html`, hashed assets);
  - `dist-server/app.js` and `dist-server/server.js` under `dist-server/`.
- For Hostinger **App Deploy** mode (Hostinger installs deps itself), build a separate full-source zip `modaaktar-hostinger-app-deploy-<YYYY-MM-DD>.zip` containing the project source (package.json, lockfile, .npmrc, index.html, vite.config.ts, tsconfig.json, hostinger-entry.ts, server.ts, capacitor.config.ts, README.md, api/, src/, public/) plus the prebuilt `dist/` and `dist-server/` (app.js + server.js only) **kept under their own folder prefixes** — the Node server resolves `dist/` by probing candidates at startup (see `server.ts`), so `dist/` must not be flattened. **It must also include a root-level `server.js` bootstrap** (loads `dist-server/app.js`, sets NODE_ENV=production) — Hostinger's App Deploy pipeline resolves `Entry file: server.js` at the project root and fails the build with "Entry file not found" without it (`/server.js` is gitignored; generate it when zipping). Never include `.env`, `serviceAccountKey.json`, `uploads/`, `node_modules/`, or `.git/`.
- Hostinger **App Deploy panel settings** (keep these for every App Deploy build): Node.js **22**, Runtime **Node.js**, Package manager **npm**, Build command **none** (the zip ships prebuilt `dist/` + `dist-server/`), Output directory **none**, Entry file **server.js**, Application type **Express**.
- Zip packaging: stage the files in a temp directory, `cd` into it, then run `"/c/Program Files/7-Zip/7z.exe" a -tzip <abs-path-to-zip> .` (7-Zip is installed at `C:\Program Files\7-Zip\7z.exe`). Do NOT pass an absolute staging path to 7z (it embeds the folder name as a prefix inside the archive) and do NOT use PowerShell `Compress-Archive` (it stores backslash path separators, which extract as literal filenames on Linux). Always re-verify the zip listing afterwards: entries must be at the archive root with forward slashes.
- Always verify the zip contents after building (entry files present, GTM tag in `index.html` if applicable). Zips are gitignored.
- `dist-server/uploads/` is runtime data — never include it in the zip.

## Environment

- Local dev: `npm run dev` (tsx server.ts) on port 3000; local MySQL is XAMPP (root, empty password, DB `client_modaaktar`).
- Verification before commit: `npx tsc --noEmit` and `npm run build`.
