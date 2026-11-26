# Trip Buddy

Offline-first PWA for planning trips and travelling with them. React 18 + Vite, no backend.
Live at https://zaighamzia.github.io/trip-buddy/ (GitHub Pages, deployed by `.github/workflows/deploy.yml` on every push to `main`).

## Commands
- `npm run dev` — local dev server
- `npm run build` — production build into `dist/` (base path `/trip-buddy/`; set `BASE=/` for a domain root)
- `npm test` — Playwright end-to-end run against the built app (`npm run build` first). `SHOTS=dir npm test` saves screenshots.
  Playwright may be global: the test falls back to `npm root -g`.

## Layout
- `src/lib/model.js` — trip data shape, date helpers, generators (`newTrip`, `genDays`, `genPacking`, `genTasks`, `genBookings`, `genBudget`), money (`budgetSummary`, `balances`, `settleUp`) and the buddy's "now" helpers.
- `src/lib/templates.js` — built-in knowledge as plain data: activities, packing rules, pre-trip tasks, budget split, emergency numbers, currencies. Add rules here rather than in components.
- `src/lib/store.js` — IndexedDB (idb-keyval) store, `useStore`, `updateTrip(id, draft => …)`, attachments, export/import of `.trip.json` files.
- `src/lib/online.js` — optional internet: Open-Meteo geocoding and weather, open.er-api.com exchange rates.
- `src/lib/ai.js` — Claude Messages API called from the browser with the user's own key (Settings). Tool-use loop in `chat`, JSON helper `askJSON`.
- `src/ui.jsx` — routing (hash), icons, Sheet, Chips, Field, Files, schema-driven Form.
- `src/screens/` — `home.jsx` (trips, wizard, settings), `trip.jsx` (shell with Plan/Buddy toggle), `plan.jsx` (planner sections), `buddy.jsx` (Today, Days, Money, Wallet, Ask, Lists), `shared.jsx` (field lists, expense sheet, booking save).

## Rules
- Everything must keep working offline. Internet features (weather, rates, Claude) are optional and fail quietly.
- Never commit personal trip data, documents or API keys. `*.trip.json` is git-ignored.
- Data changes go through `updateTrip`/`putIn`/`dropFrom` so they persist.
- Keep the trip shape backward compatible: imported files from older versions must still load (`importTrip` fills missing arrays).
- Run `npm run build && npm test` before pushing; the test also checks for sideways scrolling at 360px, 390px and 1280px.
