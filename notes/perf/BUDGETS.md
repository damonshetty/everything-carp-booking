# Performance budgets (measured 1 Nov 2026, Lighthouse mobile preset, localhost prod builds)

Budget: ~150 KB gzipped JS per page, Lighthouse performance 90+.

| Page | Perf | A11y | BP | LCP | TBT | JS (gz) |
|---|---|---|---|---|---|---|
| :3100 / (Next) | 97 | 88 → fixed (labels added) | 96 | 2.6 s | 31 ms | 182 KB |
| :3100 /venue/test-lake | 100 | 100 | 96 | 1.5 s | 15 ms | 185 KB |
| :8081 / (Expo web) | 72 | 100 | 100 | 5.0 s | 377 ms | 394 KB |

Next build first-load JS: shared 102 KB (React/Next) + ~65 KB supabase-js ≈ 166-179 KB per page.
- Fixed: /dashboard/import was 292 KB; xlsx is now loaded only when a file is picked → 172 KB.
- Over budget by ~20 KB everywhere: supabase-js in the first load. Next step: load supabase lazily on pages that render from the cached directory first, or use the REST endpoint with fetch for read-only search.

Expo web (:8081) is over budget: entry bundle 1.1 MB raw / ~440 KB gz (react-native-web + expo-router + supabase + svg + qrcode).
Next steps: lazy-load QR + maps routes, check `expo export --dump-sourcemap` with source-map-explorer, enable tree-shaking (EXPO_UNSTABLE_TREE_SHAKING), preload the venue index. The native apps don't download this bundle, so this only affects the website build.
Raw reports: lh-*.json, lh-summary.txt.

## Expo web (:8081) slimming, 1 Nov 2026 (later cycle)

What changed:
- expo-router `asyncRoutes` on web: each screen (map, dashboard, import, venue, book, hold, ticket/QR) is its own lazy chunk.
- `EXPO_UNSTABLE_TREE_SHAKING=1` + `EXPO_UNSTABLE_METRO_OPTIMIZE_GRAPH=1` (`npm run build:web`).
- `web.output: 'static'`: every route is pre-rendered to HTML, so the page paints before JS runs. `public/serve.json` rewrites the dynamic routes; serve with `npm run serve:web` (`serve dist-web -l 8081`, **no `-s`**).
- supabase-js (+ URL polyfill) moved to its own chunk (`src/lib/sbClient.ts`), loaded via `sbAsync()`; `sb()` returns a stand-in that replays the query once the chunk arrives. The root layout starts that load straight after the entry runs, so it is off the critical path.

| Page | Perf before → after | LCP before → after | TBT before → after | JS gz loaded before → after |
|---|---|---|---|---|
| / | 77 → 88 (best run 97) | 4.8 → 3.1 s (1.4 s) | 270 → 20-60 ms | 395 → 381 KB |
| /venue/example-lakes-test | 75 → 87 | 4.1 → 3.8 s | 430 → 160 ms | 393 → 379 KB |
| /map | 85 → 88-97 | 3.7 → 1.4-3.1 s | ? → 10-170 ms | 393 → 379 KB |
| /dashboard | 78 → 80-86 | 5.0 → 3.9-5.0 s | ? → 160 ms | 394 → 380 KB |

After = 3 runs each (median shown, range in brackets); this box is noisy, so the same build swings 83-97.

First-load JS **before any data** is now: entry 273-289 KB + common 34 KB + route 1-4 KB ≈ 310-325 KB gz (was ~395 KB). supabase (61 KB gz) then loads in parallel, so total bytes look similar but they no longer block first paint.

Not met: 150 KB/route is not reachable with this stack. The entry is react-dom (~620 KB src) + react-native-web (~710 KB) + expo-router (~1.2 MB), about 270 KB gz before any app code. Getting under that would mean serving the public pages from the Next site (already 166-185 KB, perf 97-100) and keeping the Expo build for the apps. 90+ is met on / and /map in good runs; venue (87) and dashboard (80-86) are capped by LCP waiting on client-side data. Next step: pre-render the venue data into the static HTML, or point web links at the Next pages.
Screens: app/shots/perf-home.png, perf-venue.png, perf-map.png, perf-dashboard.png (look unchanged). Raw: lh-before_*.json, lh-f{1,2,3}_*.json.
