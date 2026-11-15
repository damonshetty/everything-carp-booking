# Book now widget Lighthouse (TEST, 15 Nov 2026, Europe/London)

Local demo pages only (`/widget/demo-plain.html` and `/widget/demo.html`). Nothing on everythingcarp.co.uk.
Lighthouse 13.5.0, mobile form factor, Chrome headless, `http://127.0.0.1:3100`.

| Page | Performance | CLS | FCP | LCP | TBT | Speed index |
|---|---|---|---|---|---|---|
| Without widget (`demo-plain.html`) | 1.00 (100) | 0 | 0.7 s | 0.7 s | 0 ms | 0.7 s |
| With lazy widget, not clicked (`demo.html`) | 1.00 (100) | 0 | 0.8 s | 1.0 s | 4 ms | 0.8 s |

The embed script is deferred and the iframe is created only on click, so the idle widget does not shift the layout. Raw JSON: `notes/perf/lh-widget-*.json` (not committed).
