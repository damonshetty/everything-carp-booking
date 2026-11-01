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
