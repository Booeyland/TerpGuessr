# Terp Arcade platform guide

## Architecture and compatibility

React 19, TypeScript, and Vite remain the application stack. `src/platform/config.ts` owns the platform brand, public URL, timezone, rules version, and three-game registry. Home cards, daily rows, normalized scoring, and share summaries read that registry. `App.tsx` owns routing and launches; each game owns its domain rules and UI. Games and map rendering load on demand. Persistent photo, Detective, and sprint views have separate Suspense boundaries so loading another game cannot tear down an active Leaflet map.

| Concern                                   | Module                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------- |
| Identity and recovery                     | `platform/profile.ts`, `names.ts`, `api.ts`; existing bearer player codes |
| Daily date and selection                  | `logic.ts`, `detective/logic.ts`, `platform/useDaily.ts`                  |
| Daily normalization, history, milestones  | `platform/daily.ts`                                                       |
| Separate short Clicker economy and replay | `platform/sprint.ts`                                                      |
| Resume unfinished games                   | `platform/checkpoints.ts`                                                 |
| Spoiler-free text and image sharing       | `platform/share.ts`, `social.ts`, `SocialActions.tsx`                     |
| Seeded friend matches and comparison      | `platform/challenges.ts`, `FriendChallenge.tsx`                           |
| Optional invites                          | `platform/referrals.ts`, `PlayerCommunity.tsx`, `server/arcade.ts`        |
| Optional product analytics and consent    | `platform/analytics.ts`, `AnalyticsConsent.tsx`, `Privacy.tsx`            |
| Scores, boards, backup, authorization     | `server/handlers.ts`, `verify.ts`, `arcade.ts`, `store.ts`                |

Existing `terpguessr:*`, `campus-detective:*`, `testudo-clicker:*`, and `campus-games:*` keys remain intact. The version-1 aggregate ledger is `terp-arcade:daily:v1`; it reads existing daily results without resetting old statistics. Individual streaks also read full legacy daily history, including streaks older than the recent-game cap. New checkpoints use `terp-arcade:session:{game}:v1` with a seven-day expiry. Friend comparisons retain the last 50 results in `terp-arcade:friends:v1`. Daily history and friend results join the existing cloud backup allowlist; unfinished checkpoints and browser-only collections do not.

Switching games preserves photo guesses/reveals and Detective clues. Reload restores checkpoints. Timed modes keep their original wall-clock deadlines; leaving the page does not pause time. The normal Clicker saves and releases its active loop on navigation, then calculates offline progress when reopened. The separate daily sprint never reads or writes the normal Clicker economy.

`#home` and `#games` show the hub/catalog. Shared destinations are `#daily`, `#leaderboards`, `#achievements`, `#profile`, and `#settings`. Existing `#terpguessr`, `#detective`, `#clicker`, `#leaderboard`, and `#stats` routes remain supported. `#privacy` explains storage and optional analytics. Collection editors remain development-only.

## Daily rules

The calendar date is always `America/New_York`. Reset calculations find the next Eastern midnight, including 23- and 25-hour DST days; they do not assume a 24-hour countdown. Photo and Detective selection retain their established deterministic date seeds and use only the published catalog. Local editor changes cannot change another player's daily challenge. A run belongs to the day on which it starts. The first completed daily result is retained; replays are practice.

| Game             | Daily content                                            | Normalized score                   |
| ---------------- | -------------------------------------------------------- | ---------------------------------- |
| TerpGuessr       | Five predetermined photos, at most one per physical site | `round(raw / 25)`, clamped 0–1,000 |
| Campus Detective | One predetermined five-clue mystery                      | `round(raw / 5)`, clamped 0–1,000  |
| Testudo Sprint   | Fresh, independent 60-second economy                     | Published formula below, 0–1,000   |

Only all-three completion extends the **full-trio streak**. Separate game streaks remain visible in the daily rows and existing profile statistics. The calendar shows partial and full completion and lets players inspect previous totals. Full-trio milestones are 1, 3, 7, 14, 30, 50, and 100 consecutive days, plus a 3,000-point perfect day. “First verified leaderboard win” deliberately remains locked: current casual competition does not justify that claim.

### Sprint economy version 1

Every run starts at zero with one offering per rewarded tap and no persistent bonuses. One tap per quarter-second is rewarded, so keyboard/touch users have the same four-tap-per-second cap. The engine runs 240 fixed quarter-second steps and carries fractional production remainders; UI refresh frequency cannot change the result. There are no random events.

| Purchase              | Initial cost | Effect                         |
| --------------------- | -----------: | ------------------------------ |
| Study group           |           12 | +2 offerings/second            |
| Campus club           |           50 | +9 offerings/second            |
| Alumni network        |          140 | +28 offerings/second           |
| Lucky nose upgrade    |           18 | Tap power becomes 3            |
| Campus spirit upgrade |          110 | All generator production ×1.75 |

Generator prices grow by ×1.22 per owned generator and round to whole offerings. Spending does not decrease total generated offerings. The fixed score is:

```text
min(1000, floor(1000 × ln(1 + total_generated_offerings) / ln(18001)))
```

The target never changes when more people participate. Repeatable simulation playtests in `tests/helpers/sprint-bot.ts` calibrated the 18,000-offering target:

| Rewarded taps/sec | Strategic greedy purchases: offerings | Score | Tapping only: offerings |
| ----------------: | ------------------------------------: | ----: | ----------------------: |
|               0.5 |                             1,023.687 |   707 |                      30 |
|                 1 |                             4,895.687 |   867 |                      60 |
|                 2 |                            11,034.937 |   950 |                     120 |
|                 4 |                            18,554.875 | 1,000 |                     240 |

These are automated economy playtests, not a claim of a large human study. The browser suite additionally plays the real purchase/finish flow on desktop and keyboard/mobile controls. Human feedback should guide a future version, with a rules-version bump and a new competition season if the economy changes.

## Competition integrity and boards

The existing profile token is authenticated server-side. Submitted photo totals are ignored and recalculated from pins. Detective totals are recalculated, but the client still reports whether it solved a case and how many clues it used. Normal Clicker progression is self-reported with plausibility limits. Answer data is still shipped to the browser, and photo/Detective attempts are not server-issued authoritative sessions. “Server-scored” does **not** mean cheat-proof.

For a daily sprint, `/api/daily` issues a player-bound ticket, enforces at least 60 seconds of elapsed server time and a 15-minute submission window, validates the complete ordered action journal, replays the economy, and ignores claimed totals. This catches malformed or impossible action sequences. It cannot prove that a human performed the journal.

The server combines canonical stored daily results, never the editable aggregate LocalStorage total. A Redis Lua transaction writes a daily receipt and updates all aggregate boards once, even during concurrent requests/retries. Partial trios do not count toward aggregate boards.

| Board          | Rule                                                               |
| -------------- | ------------------------------------------------------------------ |
| Today          | First complete daily trio, maximum 3,000                           |
| Week           | Sum of completed daily trios Monday–Sunday Eastern, maximum 21,000 |
| Month          | Sum of completed daily trios in the Eastern calendar month         |
| Completions    | Number of recorded full daily trios                                |
| Longest streak | Longest recorded consecutive full-trio streak                      |

Legacy individual game boards remain. Aggregate boards and private-group standings explicitly include reported play; no verified placement or verified-win reward is invented. Scores earned offline remain personal until valid game submissions reach the server. Restoring a local backup alone does not create an online ranking.

Development uses `MemoryStore` and resets server profiles on restart. Production requires an Upstash Redis REST connection (`KV_REST_API_URL` + `KV_REST_API_TOKEN`, or the existing `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` aliases). There are no fabricated leaderboard entries. New keys include `arcade:ticket:*`, `arcade:sprint:*`, `arcade:receipt:*`, `arcade:history:*`, and `lb:arcade:*`. Daily boards retain 45 days, week boards 120 days, and month/receipt data one year; completion and longest-streak counters persist. Late/out-of-order historical backfills do not reconstruct a full server streak history; the local calendar remains the personal record.

Private groups require the existing player credential. Only members can read a group's name, members, invite code, and today's standings. Invite codes are shareable secrets; group affiliations are never required or added to public boards. The current UI supports create/join, without a membership-management or code-rotation interface.

## Social and referrals

Photo and Detective friend links use the same deterministic random source, seed, mode, content order, and rules. They are available for published canonical pools; a local custom collection cannot be reproduced by another browser, so it does not generate a misleading link. Sprint friends use the identical fresh 60-second economy. Links contain only a random seed, supported rules version, mode, timestamp, and original round scores. They contain no answers, coordinates, clue text, recovery credentials, or player names. Both players' scores are explicitly **locally reported** and editable, not verified competition. Comparisons show each round, totals, difference, winner/tie, rematch, and sharing. Keep published content stable within a rules version; bump the parser/producer rules version when changing the canonical pool or selection rules so old links are rejected rather than silently changed.

Sharing uses native Web Share when available, then clipboard, then selectable text. Canvas image exports use the player's actual result, platform colors, and URL at 1080×1920, 1080×1080, or 1200×630. No answers appear in text or image exports. Existing photo credits remain on reveals and in the photo attribution files.

Referrals are optional. The visitor explicitly accepts attribution before an invite open is counted. Dashboard labels refer to accepted opens, not every HTTP hit. Random visitor IDs deduplicate accepted opens and later-day returns; a player can credit one inviter for a first reported game. The service rejects self-conversion, duplicate conversions, and competing inviter claims, and rate-limits requests. Counts distinguish accepted opens, new registered players, first-game completions, and returning invited browsers. The Campus Connector reward is cosmetic only. This is basic abuse protection, not fraud-proof attribution: a determined person can create new browsers/profiles. A game-completion notification is reported by the client and is not authoritative anti-cheat.

## Analytics setup and privacy

All analytics are **disabled by default**. No provider account, billing change, or paid API was enabled during implementation. Gameplay remains usable with missing keys, rejected consent, offline services, and provider failures. Check provider quotas before opting into a service; leaving the switches false is the zero-analytics configuration.

1. Optionally create a PostHog project. Set public browser `VITE_POSTHOG_KEY` to its project ingestion token and `VITE_POSTHOG_HOST` to the matching ingestion host. Set `VITE_ENABLE_ANALYTICS=true`. Never put a personal API key in a `VITE_` variable.
2. Optionally enable Vercel Web Analytics for the existing project and set `VITE_ENABLE_VERCEL_ANALYTICS=true`. It requires its own enable switch and player consent; the PostHog switch can remain off. High-level page views use Vercel; curated product events use PostHog. No Vercel custom-event feature or paid performance product is assumed.
3. Rebuild/redeploy after changing browser environment variables. The consent prompt appears only when analytics are enabled. Settings and `#privacy` can withdraw consent at any time.
4. Test on a deliberate production preview with consent. Localhost and browsers reporting `navigator.webdriver` are excluded. Check PostHog live events and Vercel traffic. Real provider ingestion was **not** tested here because credentials were not supplied.

The PostHog SDK is dynamically loaded after opt-in. Autocapture, page capture, surveys, flags, recordings, heatmaps, and exception/performance capture are off. Curated properties pass a strict allowlist. Names, emails, typed answers, coordinates, player codes, private groups, saves, full URLs, and referrer strings are not sent as custom properties. An independent random browser ID estimates repeat visits. Consent withdrawal stops queued/new events and removes that ID; already delivered provider data needs the provider's retention/deletion controls. Vercel's `beforeSend` checks current consent even after its script has loaded and strips query strings/hash fragments. Providers still process network connection information; the in-app policy explains this.

Session start/end, first/returning visitor, navigation, game modes, starts/completions, round completion, explicit exit/restart, personal bests, achievements, daily progress, sharing, challenges, referrals, and meaningful Clicker milestones are centralized in `platform/analytics.ts`. No per-tap Clicker events are emitted. Session end is best effort (`pagehide`), so duration reports omit abruptly terminated sessions. Merely switching away is not abandonment because the game resumes. No background inactivity timer falsely abandons saved games. `source` is one of direct/internal/social/search/referral/friend/other; raw URL/UTM/referrer values are discarded. `first_game` means the first game observed **after consent**, not a verified lifetime first game. A random `session_id` permits games-per-session analysis. Friend analytics use a SHA-256 fingerprint of the public seed to measure aggregate link conversions without sending the seed or identity.

### Administrator access

`#analytics-admin` is not in public navigation. `/api/admin` authenticates the existing player credential and checks a server-only `ARCADE_ADMIN_PLAYER_IDS` allowlist on every request, before querying PostHog. Set comma-separated profile IDs from your own trusted profile records. Keep recovery tokens private. Configure server-only `POSTHOG_PROJECT_ID`, `POSTHOG_PERSONAL_API_KEY` (least-privilege read/query access), and `POSTHOG_API_HOST` (`https://us.posthog.com` or the matching EU/self-hosted API host). Never expose these through `VITE_`.

Without authorization, no metrics or filters are rendered. With authorization but no provider credentials, the page reports missing setup, not example data. With credentials it shows real 1/7/30-day active browser estimates, starts, completion rate, popularity by game, session duration, daily participation, returning percentage, shares, referral conversions, usage by Eastern hour, and device breakdown, plus the underlying event counts. Filters are server-validated; query text is generated only from fixed ranges and game IDs. Session/referral figures explicitly cover all games. Ended/started completion ratios are period estimates, not cohort conversion rates. Requests are rate-limited and time-bounded. For a busy deployment, migrate the repeated query into a PostHog saved Endpoint and cache its result; do not increase polling or expose the personal key.

### Provider dashboards

In PostHog, create four dashboards and save these insights. Set the project timezone to America/New_York. Use **unique users** as pseudonymous browser estimates; they are not verified people. Enable reasonable retention and project access controls. Keep test/staff traffic excluded.

| Dashboard   | Insights to create                                                                                                                                                                                                                                   |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Acquisition | Trend unique `session_started` daily/7-day/30-day; breakdown `source`; trend `referral_link_opened` and `referral_conversion`; compare `first_time_player` with `returning_player`; friend conversion by `challenge_id`                              |
| Engagement  | Unique `game_started` DAU/WAU/MAU; average `session_ended.duration`; SQL count games by `properties.session_id`; starts/completions and average completion duration by `game`; daily starts, daily game finishes, full trios                         |
| Retention   | Retention insight from `first_time_player` to `returning_player` on days 1/7/30; return percentage; full-trio completion frequency per browser; average `daily_streak_extended.streak`; cohort/breakdown by first observed `game_started.first_game` |
| Growth      | Shares/completed-game ratio; challenge created/opened/completed counts and distinct fingerprint conversion; referral conversion and new-player counts from the private referral service; acquisition source referral/friend trends                   |

For games per session, group `game_started` by `properties.session_id`, then average the counts. Report consenting browsers only; denied consent is absent rather than treated as zero engagement. Referral profile counters and provider events have different denominators because product analytics require separate consent.

### Six conversion funnels

Create ordered PostHog funnels for same-browser journeys. Use property filters and define the conversion window explicitly:

1. `homepage_viewed → game_started → game_completed`, 24-hour window; break down by game/device.
2. `first_time_player → game_completed → returning_player`, seven-day window; require the final step on a later day with a retention insight or SQL timestamp condition. A second session on the same day is not a day-1 return.
3. `game_completed → share_button_clicked`, 24 hours. The subsequent **new player visit is cross-browser**, so show a separate aggregate friend/referral acquisition conversion joined on fingerprint/invite attribution, rather than claiming a same-person funnel proves someone else arrived. Ordinary copied text without an attributed challenge/invite cannot prove acquisition.
4. `daily_challenge_started → daily_game_completed → daily_challenge_completed`, 24 hours, grouped by Eastern day. First completion is the middle step; completion of the trio is the last step.
5. Challenge creation/open/completion crosses two browsers. Use SQL grouped by `properties.challenge_id` to count fingerprints with created, then opened, then completed timestamps in a seven-day window. Do not use a same-user funnel; the creator and recipient intentionally have unrelated IDs. Counts are consent-limited estimates, not verified matches.
6. `game_started` (game=clicker, mode=empire) `→ first_generator_purchased → upgrade_purchased → graduation_completed`, 30 days. Exclude mode=daily/friend from purchases so short sprint milestones cannot masquerade as a normal-game graduation funnel.

Official setup references: [PostHog configuration](https://posthog.com/docs/libraries/js/config), [privacy/data collection](https://posthog.com/docs/privacy/data-collection), [SQL/API](https://posthog.com/docs/sql), [query API](https://posthog.com/docs/api/queries), [Vercel package](https://vercel.com/docs/analytics/package), and [Vercel limits](https://vercel.com/docs/analytics/limits-and-pricing).

## Add a fourth game

1. Add its typed entry to `GAMES` in `platform/config.ts`: stable ID, route, name, descriptions, max daily raw score, action, and artwork. Add a production artwork asset and CSS frame. Registry-driven cards/daily rows/normalization/share summaries then include it automatically.
2. Put domain rules, data, versioned storage, and UI in a separate game directory. Lazy-load its root from `App.tsx`; add a launcher/route and isolated persistent boundary if it must keep running. Reuse `trackGameStart/End`, `SocialActions`, checkpoints, and profile helpers.
3. Define deterministic daily selection and a separate score adapter. Update the three-game competition version, total/wording, first-result/milestone rules, and server aggregate transaction deliberately; a fourth game changes the competition contract, not just the card count.
4. Add a server validator and authenticated submission path before claiming any verification. Extend aggregate score parts and board definitions, private-group scoring, and backup allowlists in both client/server if adding a save key. Bump schema versions only with an explicit migration preserving existing keys.
5. Extend seeded friend validation for its mode/round count, its achievement provider, and analytics game filter enum. Add deterministic selection, scoring/migration, API/auth/deduplication, and real browser workflow tests. Re-run original games too.

The registry removes duplicated presentation lists; launch/scoring adapters remain explicit typed code rather than executing configuration as code. There is no claim that a new game's rules require zero integration work.

## Release checks and deployment

Run `npm test`, `npm run build`, `npm run check:photos`, and `npm run test:e2e`. Tests cover old gameplay/saves, fixed seeds, daily normalization, Eastern/DST boundaries, duplicate/atomic submissions, malformed sprint journals, authentication/private groups/referrals, consent/provider failures, progress restoration, spoiler-free friend comparisons, exact image dimensions, responsive layout, and keyboard/touch controls. Chromium viewports are 1440×1000 and 390×844; Safari/Firefox/real mobile need additional release checks. Production provider ingestion and the remote Vercel deployment require owner setup and were not claimed tested.

Use the existing Vercel project, Vite build command `npm run build`, and output `dist`; preserve the current domain and Redis database. New `api/admin.ts`, `daily.ts`, `groups.ts`, and `referrals.ts` join the existing four functions. Set Node 24 (or a compatible Node 22.12+ runtime), configure environment variables, build a preview, test it, and only then promote/deploy production. Browser environment changes require a rebuild. No deployment, Git push, billing activation, or new provider subscription was performed by this update.
