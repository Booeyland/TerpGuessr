# Platform QA — December 1, 2026

## Functional verification

- `npm test`: **145 passed**, eight files. Includes the existing games plus daily normalization/migration/streak/DST, deterministic seeds, sprint action replay and balance simulations, atomic receipt retry/concurrency, groups/referrals/admin authorization, backup allowlists, and optional analytics consent/failure handling.
- `npm run test:e2e`: **31 passed**, all four browser suites. Includes the original three games, editors, gameplay, reload/navigation checkpoints, the full daily trio, unchanged normal Clicker save, same-order photo/Detective friend matches, all three PNG export dimensions, private groups, denied admin access, no analytics requests by default, and mobile/keyboard interaction.
- Intermittent photo-editor upload regression: repaired field/pin changes to merge into the latest draft while image optimization completes; **six repeated workflows passed**, followed by the full suite.
- `npm run build`: successful TypeScript and Vite production build. Homepage entry about 107 KB gzip; games, Detective content, and the map renderer remain separate lazy chunks. MapLibre's deferred renderer still produces the existing large-chunk warning (about 308 KB gzip plus worker), not a build error.
- `npm run check:photos`: **68 decoded WebP photographs**, bounded dimensions, attribution present, no EXIF/XMP. There are 56 eligible photos; no camera coordinates or real photographs were generated for this upgrade.
- Production preview smoke check: HTTP 200; brand/metadata correct; no initial game/map/analytics requests; development collection editors absent; admin access denied with filters hidden; no page errors.
- In-app browser: resumed a photo round, loaded Detective, revealed a clue, and returned to the hub with both Continue actions intact and no error logs. A previously shared Suspense boundary caused a Leaflet lifecycle crash; each persistent game now has its own boundary.

## Visual evidence and fidelity ledger

Both concept images and the latest implementation captures were opened with `view_image` in the same final review. The in-app browser was the first interactive QA surface; repository Playwright then provided repeatable desktop/mobile and native-viewport captures. Desktop was 1440×1000, mobile 390×844. The exact concept-native viewports were also captured: home **1135×1386**, daily **1468×1071**.

Concept sources:

- Home: `C:/Users/talpi/.codex/generated_images/01a22f07-183c-77b1-afda-30663f1a5c88/exec-7a2a5822-8f55-4c90-abe8-c1d2c8e5e11e.png`
- Daily: `C:/Users/talpi/.codex/generated_images/01a22f07-183c-77b1-afda-30663f1a5c88/exec-4289d5d1-b00c-4ce8-90b4-d9cbdd371357.png`

Latest test screenshots live in the Windows temporary directory: `terp-arcade-home-desktop.png`, `terp-arcade-daily-desktop.png`, `terp-arcade-home-native.png`, `terp-arcade-daily-native.png`, `terp-arcade-home-mobile.png`, `terp-arcade-daily-mobile.png`, and `terp-arcade-sprint-mobile.png`. Export checks saved `arcade-result-square.png`, `arcade-result-story.png`, and `arcade-result-landscape.png` there. `public/og.png` was reviewed too. Temporary screenshots are not production assets or committed test artifacts.

| Comparison              | Concept and render evidence                                                                                                 | Resolution                                                                                                                                    |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Copy and hierarchy      | Same “Your campus. Your arcade.” hero, subline, prominent daily section, game catalog, stat strip, milestone/intro sequence | Preserved. Added requested real standings/updates below the concept's shorter page, without fabricated stats                                  |
| Navigation and brand    | Original gold turtle d-pad mark, wordmark/red dot, seven destinations                                                       | Production logo extracted separately; coherent existing outline icon family retained. Compact menu on mobile                                  |
| Palette and surfaces    | Near-black background, cream text, gold numbers, Maryland-red CTA/frame, thin olive separators                              | Preserved without added gradients; consistent across daily and new screens                                                                    |
| Typography              | Bold DM Sans headings, readable body, Space Mono scores/times                                                               | Preserved with responsive sizes. Desktop copy fits; deliberate mobile line breaks verified without overflow                                   |
| Game artwork            | Three distinct campus/map, evidence/magnifier, bronze-turtle identities                                                     | Original standalone production artwork follows the concept; responsive cover crops are intentional, not placeholder images                    |
| Layout/container rhythm | Daily frame above three cards; daily page has game/calendar left and total/scoring right                                    | Preserved. Requested streak/status details and real history extend page height; native-viewport captures and full-page continuation inspected |
| Calendar and game names | Concept mistakenly labelled Detective/Clicker and placed December 1 on Monday                                               | Correct product names and actual Tuesday calendar placement implemented intentionally                                                         |
| Share-card readability  | Player scores, rank/streak, brand, URL in exact target dimensions                                                           | Fixed landscape rule crossing the URL; portrait cards use original artwork and all formats remain spoiler-free                                |
| Mobile and keyboard     | Stacked cards/rows, accessible compact menu, practical controls                                                             | 390-pixel screenshots show no horizontal overflow; Space/Enter sprint input and visible focus tested                                          |

Above-the-fold copy diff: hero/subline/navigation/daily heading/CTA and catalog copy retain the concept wording. Dynamic date/countdown/results and “Continue” states replace static examples. Correct Campus Detective/Testudo Clicker names, separate streak labels, and truthful online status are intentional requested functional additions. “Saved game results” replaces “Games completed” to avoid implying capped legacy histories are lifetime totals. Development-only editor shortcuts are absent in the production build. The implementation was faithfully verified against the accepted design, including the deliberate changes above; no material unintentional visual mismatch remains.

## Release limits

No production deployment or Git push occurred. Actual PostHog/Vercel ingestion and live admin analytics require owner credentials and have not been verified; authorization/failure behavior and query generation were tested. Other browser engines and physical devices remain release checks. Casual scores are clearly differentiated from authoritative competition, and the verified-win badge remains locked. Provider dashboard/funnel recipes and configuration are documented in `PLATFORM.md`.
