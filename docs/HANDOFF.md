# Terp Arcade handoff

The requested platform upgrade is implemented locally, preserving the existing three games, profile recovery, and save namespaces. Nothing has been committed, pushed, or deployed by this update.

Start with `README.md` and `docs/PLATFORM.md` for architecture, environment variables, daily rules/scoring, optional provider dashboards/funnels, migrations, adding a fourth game, and known limitations. `docs/QA.md` records the final checks and visual review.

Implemented: branded hub/original art/shared mobile navigation; game resume checkpoints; 3,000-point Eastern daily trio/calendar/streaks/milestones; isolated deterministic 60-second Clicker economy and server journal replay; spoiler-free text/PNG cards in three formats; seeded friend matches/comparisons; server aggregate boards with atomic receipt updates; private invite-code groups; optional cosmetic referrals; opt-in PostHog/Vercel integration; server-authorized real-data analytics dashboard; privacy/settings controls; metadata and lazy game loading.

Validation: 145 unit/backend tests, 31 full browser tests, six repeated photo-editor workflows, production build, 68-photo metadata/decoding audit, and a production preview smoke check. Chromium was exercised at 1440×1000, 390×844, and the two concept-native viewports. In-app browser switching was checked without runtime errors. Two bugs fixed during QA: sharing a Suspense boundary could break an active Leaflet map when loading another game, and concurrent photo processing/form edits could overwrite the uploaded image. Landscape share-card footer overlap was also repaired.

Remaining owner setup/release work:

- Configure existing production Redis credentials if not already connected. Local development has an in-memory server store that resets on restart; browser saves persist.
- Keep analytics switches false unless desired. Actual PostHog/Vercel ingestion and the optional admin dashboard's live provider queries need credentials and a production preview check. No paid service or billing was activated. The platform remains playable without analytics.
- Check Safari/Firefox and real iOS/Android devices before a broad launch; only Chromium has automated coverage here.
- Test the existing Vercel project's preview, then deploy only when the owner requests it. Preserve the domain, database, and old saves.

Competitive limits are deliberate and documented: friend/ordinary Clicker scores are reported; Detective solve/clue claims are client-reported even though totals are recalculated; photo answers are still bundled. Aggregate/group standings are casual and labelled accordingly. The verified-win achievement remains locked. Server sprint replay checks possible actions and elapsed time, not whether a human performed them. More authoritative anti-cheat would require server-issued photo/Detective attempts and clue/timing state.

Useful follow-ups after release: stronger anti-cheat, human sprint-balance feedback, group membership/invite management, optional provider Endpoint caching, and more camera-verified campus photographs. Current content is 68 photos (56 eligible) and 62 sourced Detective mysteries. Do not pad the photo pool with landmark-coordinate images.

Run locally with `npm ci` and `npm run dev`. Run `npm test`, `npm run build`, `npm run check:photos`, and `npm run test:e2e` before publishing. Local preview servers from this task are stopped at handoff; restart the dev server to preview.
