# Terp Arcade

An independent UMD gaming platform with a daily trio, seeded friend matches, shareable result cards, and three campus games: photo geography, a five-clue location detective game, and an incremental idle game about leaving offerings for Testudo. Players pick a name on their first visit; their stats stay in the browser, back up to their player profile, and appear on shared leaderboards. Independent student project; not affiliated with or endorsed by the university.

## Run locally

Use Node.js 22.12+ (Node 24 recommended) and npm.

```sh
npm ci
npm run dev
```

Open the printed address, normally **http://127.0.0.1:5173**. No API keys or accounts are required locally: `npm run dev` also serves the leaderboard API from memory (it resets when the server restarts). To use a real database locally, copy `.env.example` to `.env.local` and fill in your Upstash credentials. Browser storage is tied to the origin: `localhost`, `127.0.0.1`, and a deployed domain have separate stats and photo collections.

The homepage is the Terp Arcade game hub. Use `/#daily` for the Daily Terp Challenge, `/#achievements` for all milestones, `/#profile` for saved results, calendar, private groups and invites, and `/#privacy` for analytics controls. Use `/#terpguessr` for the original photo-game lobby, `/#detective` for Campus Detective, `/#clicker` for Testudo Clicker, `/#leaderboard` for leaderboards, `/#stats` for every game's scores and achievements, and `/#settings` for the player profile and animation preference. Existing TerpGuessr scores and custom photographs keep their original storage keys.

## Player names, saved stats, and leaderboards

- **First visit:** a dialog asks for a player name (3–20 letters, numbers, spaces, `.`, `_`, `-`; names are unique, case- and punctuation-insensitive, with a small blocklist for abusive or "official"-sounding names). No email or password.
- **Coming back:** every game saves to LocalStorage, so stats are still there next visit on the same browser. The profile (`campus-games:profile:v1`) holds the name plus a private **player code**. Stats also back up automatically to the server after each game (and every few minutes in Testudo Clicker). On a new device or after clearing the browser, choose **Use your player code** in the welcome dialog to restore the name and the latest backup. Settings shows the code (hidden by default), lets players copy it, rename themselves, or back up immediately.
- **Leaderboards** (`/#leaderboard`, with a preview on the homepage): TerpGuessr and Campus Detective each have Today (daily challenge), This week (sum of daily scores, Monday–Sunday Eastern), and All-time (best Classic/Speed/Hard five-round game). Testudo Clicker has lifetime offerings, graduations, and achievements. Only the first daily attempt counts. Unlimited and practice games aren't ranked.
- **Anti-cheat:** TerpGuessr and Campus Detective scores are **recalculated on the server** from the raw guesses (pin coordinates; clues used and solved), using the bundled location and mystery datasets. Client-sent totals are ignored. The server checks that daily sets match that day's challenge, rejects custom or retired locations, repeats, wrong difficulty, closed days, and duplicate submissions, and rate-limits requests. Testudo Clicker runs entirely in the browser, so its board is labelled **Self-reported progress**: the server only rejects malformed reports and growth faster than the game allows. This stops casual cheating, not a determined player who reads the bundled answers. Treat rankings as for fun.
- If the API is unreachable (offline, or a static host without functions), the games keep working and the leaderboard shows an "unavailable" message. A local-only profile joins the leaderboards automatically once the API is reachable.

The API lives in `server/` (`handlers.ts` routes, `verify.ts` server-side scoring, `store.ts` Upstash REST client plus an in-memory store) and is exposed as eight Vercel Functions in `api/` (`players`, `scores`, `leaderboard`, `save`, `daily`, `groups`, `referrals`, `admin`). Server files import with explicit `.js` extensions and JSON import attributes so they run in Vercel's Node ESM runtime. The browser client is `src/platform/` (`profile.ts`, `api.ts`, `names.ts`, shared with the server).

Redis keys: `player:{id}` (name, SHA-256 of the token, created time), `name:{key}` (unique-name claim), `save:{id}` (backup JSON, ≤900 KB), `lb:tg|cd:daily:{day}`, `lb:tg|cd:week:{monday}`, `lb:tg|cd:best`, `lb:tc:lifetime|grads|ach` (sorted sets), and short-lived `rl:*` rate-limit counters. Daily boards expire after 45 days and weekly boards after 120.

## Platform upgrade

The shared shell includes Home, Games, Daily Challenge, Leaderboards, Achievements, Profile, and Settings, plus compact mobile navigation. The daily trio combines five TerpGuessr photos, one Detective mystery, and a separate 60-second Testudo Sprint into 3,000 points. Normal Clicker progress stays isolated. Game switching and reload checkpoints preserve active photo and Detective runs. Spoiler-free result cards export in story, square, and landscape sizes; friend matches reproduce published content from a seed and clearly label reported scores.

Read the [platform guide](docs/PLATFORM.md) for architecture, save compatibility, fixed daily scoring and simulation results, board integrity, private groups, referrals, adding a fourth game, deployment, and analytics dashboard/funnel recipes. [`.env.example`](.env.example) lists all optional variables. Analytics are off by default; no paid map API is configured. No production deployment is included in this change.

## Testudo Clicker

Rub the bronze turtle's nose to earn offerings, spend them on 15 generators (Lost Freshman → Interdimensional Testudo, price ×1.15 per purchase, buy ×1/×10/×100/Max), 164 upgrades (seven tiers per generator, click upgrades, global multipliers, synergies, Golden Testudo upgrades, and four "choose one" decisions: major, housing, path, and capstone), and graduate for Alumni Points.

- **Golden Testudos** appear every few minutes for ~13 seconds: ×7 production, ×50 clicks, instant offerings, a generator ×10 rally, a 25% sale, or a rare collectible.
- **Campus events** (fictional) every 4–8 minutes: Finals Week, Snow Day, Maryland Beats Duke, Free T-Shirt Giveaway, Campus Construction, and more, with their effect and remaining time on screen.
- **Collection:** 70 exaggerated, fictional offerings in six rarities, each a small permanent production bonus.
- **Graduation:** after 1 trillion offerings in a run. Alumni Points = ⌊∛(all-time offerings ÷ 10⁹)⌋ minus points already earned; each point ever earned adds +2% production, and points buy nine permanent upgrades (starting generators, starting offerings, offline limits, Golden Testudo frequency, and so on). The confirmation lists exactly what resets and what stays.
- **Progression:** 14 ranks from Prospective Student to Testudo Incarnate, ten stylized backgrounds, a growing offering pile, 136 achievements (11 secret), and 135 satirical headlines that get more absurd as you rank up.
- **Saving:** autosaves every 10 seconds and on leaving the page; manual save, export/import (a text code or file), versioned migration, corrupted-save backup (`testudo-clicker:save:corrupt-backup`), and reset with confirmation. Saves use `testudo-clicker:save:v1` and never touch the other games' keys. Only one tab plays at a time so saves can't overwrite each other.
- **Offline:** 50% production for up to 8 hours (both improved by Diamond Diploma and Off-Campus Apartment), shown on a welcome-back screen. Time is measured from wall-clock timestamps; negative clock changes pay nothing and offline time is credited once. Gaps over three minutes while the page is open (sleep, suspended tab) are paid as offline time.
- Big numbers use [break_infinity.js](https://github.com/Patashu/break_infinity.js), formatted as `1,250`, `1.25 Million` … `1.25 Quindecillion`, then `1.25e51`. Sound effects are synthesized with Web Audio; sound and particles can be turned off in Options, and the site-wide Reduce animations setting also applies.

### Add or rebalance content

All content is plain TypeScript data in `src/clicker/data/`. No engine changes are needed.

| To add…             | Edit                  | Notes                                                                                                                                                                                                                                                                           |
| ------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A generator         | `generators.ts`       | Add an id to `GeneratorId` in `types.ts`, then an entry with `baseCost`, `baseCps`, `group`, `description`, and a 12×12 `sprite` using the palette letters in `components/art.tsx`. Add five tier names in `upgrades.ts` and two achievement names in `achievements.ts`.        |
| An upgrade          | `upgrades.ts`         | Pick a list (click, global, golden, synergy, or choice), give a unique `id`, `cost`, `req` (`runEarned`, `clicks`, `owned`, `golden`, `graduations`, `collectibles`, `achievements`), and `effects` (see `Effect` in `types.ts`). Use `exclusive` to make a "choose one" group. |
| An achievement      | `achievements.ts`     | `a(id, name, description, check, secret?)`; `check(state, rates)` returns true when earned.                                                                                                                                                                                     |
| A random event      | `events.ts`           | Effect fields: `production`, `click`, `gen`/`group` + `genMult`, or `instant` (seconds of production). `weight` sets frequency; `minRank` delays it. Keep events fictional.                                                                                                     |
| A collectible       | `collectibles.ts`     | Choose a rarity (bonus is in `RARITY_BONUS`), a lucide icon name (also add it to `components/icons.tsx`), and an unlock: `lifetime`, `clicks`, `event`, `graduations`, `owned`, or `drop` (Golden Testudo).                                                                     |
| A permanent upgrade | `prestige.ts`         | `costs` per level and per-level `effects`; `start`/`startOfferings` grant starting kits. `GRADUATION_MIN`, `POINT_SCALE`, and `ALUMNI_BONUS` control graduation.                                                                                                                |
| A headline or rank  | `news.ts`, `ranks.ts` | Headlines are grouped into four tiers by rank. Don't target identifiable people.                                                                                                                                                                                                |

The economy is simulated in tests: `src/clicker/simulate.ts` plays a greedy bot (clicks, buys best payback, claims Golden Testudos). `tests/clicker.test.ts` asserts the pacing targets. For an active player the bot gets its first upgrade in ~20 s, a first generator in under 2 minutes, three generator types in ~3 minutes, 1 million offerings in ~9 minutes, and can graduate after ~2¼ hours (people will take longer). The second run graduates ~45% faster. Re-run `npm test` after rebalancing.

## Campus Detective

The published collection has **62 distinct answers and 310 sourced clues**, researched from UMD libraries, archives, academic departments, dining, athletics, facilities, Arboretum, and official transit/business sources. Each answer has five clues ordered from obscure to identifying. Sources and interesting facts appear after solving or closing a case. Eighteen answers reference existing photographs; the remaining cases work without a photograph. Every published answer has an approximate landmark pin sourced from Maryland's campus building footprints or OpenStreetMap. These pins deliberately differ from TerpGuessr's camera coordinates.

- Start with one clue. Correct answers earn **5,000 / 4,000 / 3,000 / 2,000 / 1,000** points according to how many clues you revealed. A wrong answer reveals the next clue; another wrong answer after clue five scores zero. Repeated identical wrong guesses do nothing.
- **Classic:** five distinct cases, maximum 25,000. **Hard:** five hard cases. **Speed:** 30 seconds per case, with expiry worth zero. **Unlimited:** investigate the available collection without repeats and finish whenever you want.
- **Daily:** one shared case, maximum 5,000, selected deterministically from the published collection using the Eastern calendar date. It refreshes at midnight in America/New_York, including daylight-saving transitions. The date is captured when you start. Local edits do not alter the shared daily challenge. Replays are practice and cannot add scores, streak days, or achievements.
- Autocomplete searches the whole enabled catalog in alphabetical order. Arrow keys select suggestions; Enter submits. Capitalization and punctuation are ignored. Aliases such as ESJ, VMH, STAMP, ERC, and PSC are supported. Long answers allow a small typo tolerance; ambiguous spellings are rejected rather than silently choosing an answer.
- Recaps show solves, accuracy, average clues per solve, the best case, and personal bests. Sharing includes colored clue squares and scores, with no answers or clue text. Nine detective achievements appear alongside TerpGuessr achievements in My stats.

Legacy combined game streaks remain available in personal statistics. The new Daily Terp Challenge streak requires all three daily games; these are separate measures. Individual game streaks remain separate. Detective saves use `campus-detective:stats:v1` and local collections use `campus-detective:mysteries:v1`. Saved history retains the last 100 investigations, while lifetime solve totals, unique answers, achievement unlocks, and daily dates persist. TerpGuessr retains its own `terpguessr:stats:v1` key, with an optional `dailyDays` field added to preserve combined streak history. Older saves are read without a reset.

### Add or maintain mysteries

Run the development server and open **Manage campus locations → Detective mysteries**, or `/#mysteries`. Both collection editors and their links are hidden in production builds; the settings screen is available to everyone. The editors are browser-local tools, not an authenticated server administration service.

1. Choose **Add mystery**, set the correct answer, accepted aliases, category, difficulty, and history flag. Link an existing photograph where it depicts the correct answer. This reference reuses photo attribution and does not copy its camera pin.
2. Write exactly five distinct clues from hardest to easiest. Every clue needs its own supporting HTTP(S) source URL. Use the arrow buttons to reorder clues and their sources together. Add an interesting fact supported by those sources.
3. Supply the landmark's latitude, longitude, and coordinate source when available. Use a mapped building/landmark position, never a camera viewpoint. Check the preview, save, and enable/disable the case as needed. Preview play never changes scores.
4. Export a JSON backup before deleting or importing. Imports validate the entire collection before replacement and ask for confirmation. JSON exports include all clues, aliases, points, sources, and photo references. Import/export uses JSON, not CSV.
5. To publish edits, merge the exported `mysteries` into `src/detective/data-a.json` and `data-b.json`, and `data-c.json`, retaining unique IDs, then rebuild. `src/detective/bank.ts` combines those files. Keep stable `locationId` references into `src/locations.json`; update references if a linked photo is replaced. Never use a photo pin to fill an unknown landmark position.

Prefer official UMD sources and primary business/transit sources. Review changing dining operations, bus routes, building names, and opening hours regularly. Keep historical dates explicitly historical. Do not add a plausible detail without evidence. The current source review was performed November 30, 2026. Map positions describe approximate places, not surveyed boundaries; Holzapfel's restored structure is represented by the encompassing ESJ footprint, and Stamp Gallery uses its host building's footprint. OpenStreetMap-derived positions are credited in each case's map-source link; follow the [OpenStreetMap attribution and ODbL guidance](https://www.openstreetmap.org/copyright) when redistributing them.

Pure state transitions and score functions live in `src/detective/logic.ts`; persistence/import validation and achievement rules live in `storage.ts`; presentation, autocomplete, statistics, and editing are separate components. Future multiplayer should reuse those domain rules with server-selected cases, authoritative clue counts/timestamps, duplicate-submission protection, and authenticated room membership. No fabricated multiplayer rankings or global scores are included.

The browser suite covers all three games, the name prompt, and leaderboards at 1440×1000 and 390×844, including all clue levels, failures, aliases, keyboard guessing, daily practice/reset, speed expiry, local editing/reordering/import/export, persistence, sharing, and navigation. This upgrade was checked in the in-app browser and with the repository's Playwright regression suite. Other browser engines have not been verified.

```sh
npm run build       # TypeScript checks and optimized production build
npm run preview     # Serve the production build locally
npm test            # Scoring, daily/DST, storage, clicker economy, and API tests
npm run check:photos # Verify photo decoding, dimensions, and stripped metadata
npx playwright install chromium
npm run test:e2e    # Full gameplay and editor browser regression suite
```

## Play

- **Classic:** five random enabled locations, no time limit.
- **Daily challenge:** five deterministic locations based on the Eastern calendar date. Everyone on the same published dataset gets the same sequence. It resets at midnight in `America/New_York`, including daylight-saving changes. The first completed attempt is saved; replaying that day's challenge is labeled practice and doesn't change the result or streak. A challenge started before midnight belongs to its starting date.
- **Speed run:** five locations, 15 seconds per round after both the photo and map are ready. Expiration submits the latest pin; no pin earns zero. Timing uses a persisted wall-clock deadline so reloads and throttled callbacks do not extend the round. Switching map styles after the clock starts does not reset the deadline.
- **Hard mode:** five enabled photos marked hard.
- **Unlimited:** explore without a five-round limit, then choose **Finish & save score**. Every location appears once; when this finite collection is exhausted the game ends. Unlimited scores don't compete with five-round personal bests.

Click/tap the map to place a pin; drag it to refine the guess. Use the map's zoom controls or expand the map. With a keyboard, focus the map, pan using arrow keys, and activate **Pin map center**. The photo supports zooming, dragging while zoomed, and fullscreen. The map drawer collapses on mobile. Round reveals and results show both pins and the connecting line.

The TerpGuessr lobby previews your own best games on this device; the site-wide Leaderboard page shows other players. There are **no fabricated entries**: boards start empty. Personal bests, up to 100 recent games, seven achievements, and daily streaks are stored in versioned LocalStorage keys and backed up to the player profile. Clearing site data removes the local copy; the player code restores the latest backup.

## Add your campus photographs without code

1. Select the settings icon in the header, or **Add your corner of campus** in the footer.
2. Select **Add location** (or edit an existing one).
3. Upload a JPEG, PNG, or WebP photo up to 25 MB. The browser resizes it to a maximum of 1,600 px and draws it onto a fresh canvas before encoding WebP. This removes EXIF, GPS, and original camera metadata. Uploaded filenames are not retained in gameplay.
4. Enter a name, description, difficulty, category, photographer credit, and license. Use the map to pin **the camera position**, not merely the middle of the building. Add a camera-position note explaining where the photographer stood. Coordinates must fall within the College Park play area. Check **I confirmed the pin marks where the camera was, not the landmark** before enabling it. Uploading another image or moving the pin clears that confirmation.
5. Preview it, save, and use its eye icon to enable/disable it. Deletion asks for confirmation. Classic and Speed require five enabled photos; Hard requires five enabled hard photos. All ten requested categories are available, even where the starter collection has no verified photo yet.
6. Use **Export JSON** regularly. The export includes uploaded photos as self-contained data URLs. **Import JSON** validates IDs, fields, coordinate bounds, image formats, and safe source links before asking to replace the collection. **Restore starter set** restores the bundled photos after confirmation.

This is a local administration tool, not a server admin page. Edits affect this browser only. Nothing is uploaded to a service. Local edits don't change the daily pool, which uses the bundled dataset to keep the same challenge for all players. A cached daily snapshot is stable for that date, including after a local edit.

Browser LocalStorage is usually limited to a few MB. If a save fails, the editor reports it and preserves the current collection. Export a backup and reduce the number of photos or their size. Results history omits uploaded image payloads to conserve space. Large production collections should use object storage and IndexedDB or a backend instead.

### Publish a collection you made in the editor

Export your collection and replace `src/locations.json` with the export's `locations` array, then rebuild. This makes that collection the published default and daily pool. Uploaded images in the export are portable data URLs; for a larger deployment, extract them into `public/photos/` using neutral filenames and update the `image` paths. Also update `public/locations-starter.json` and `public/photo-credits.json` to match the published collection. The included photo paths are opaque (`p01.webp`, etc.), and gameplay image alt text is deliberately generic. Location details and credits appear after submission.

## Photo provenance and coordinates

The collection contains **68 authentic Wikimedia Commons campus-area photographs: 56 playable photos across 33 physical location groups and 12 withheld photos** retained in the editor with review notes. The active pool uses original EXIF camera GPS or explicit Commons P1259 photographer-viewpoint statements, checked against the scene. P9149 depicted-place coordinates are never substituted for camera positions. These are real photos; the generated visual concept is only a design reference and is not a gameplay asset.

The complete machine-readable attribution is in [`public/photo-credits.json`](public/photo-credits.json), and location metadata is in [`src/locations.json`](src/locations.json). Files were resized and re-encoded to WebP, their metadata removed, and responsive display may crop the edges. Each photo remains under its source Creative Commons license; follow its attribution and ShareAlike terms when redistributing an adapted image. Code and UI do not change those individual image licenses. Platform card artwork and the turtle d-pad logo are original generated illustrations; game photographs retain their source licenses.

**Camera coordinates and landmark coordinates are different.** For example, the old chapel photograph's source explicitly describes the coordinates as those of the depicted place. It is retired and replaced by another chapel photo whose camera GPS is about 230 feet farther east, on the entrance approach. The old Stamp and library shots lack enough camera-position evidence. The legacy stitched Preinkert panorama is withheld in favor of clearer exterior views with explicit photographer-viewpoint records. The indoor archive, extreme sculpture close-up, and outdated construction view are also excluded from normal play because they provide unfair clues.

`cameraStatus` is `camera-gps`, `source-viewpoint`, `owner-confirmed`, or `needs-review`. Selection excludes photos without one of the first three statuses, even if `enabled` is true. Reveals explain the camera viewpoint and offer an optional external Google Maps link to that pin; the app does not embed or call a billable Google Maps API.

Original EXIF GPS is stronger provenance than a subject geotag, but it can still drift or be rounded. These are not surveyed 25-foot ground-truth measurements. For competitive play, confirm positions using your own capture records. No coordinate offsets were invented to make an image appear correct.

The camera update migrates untouched old bundled records, retires the uncertain photos, and adds the replacements. Custom photographs, owner-adjusted coordinates, disabled choices, and past scores are preserved. Older custom imports without camera-review status are kept disabled until reviewed. Daily snapshots use a dataset-specific storage key so an old cached answer cannot leak back into the new pool; already completed daily scores remain saved.

## Scoring and game logic

[`src/logic.ts`](src/logic.ts) contains the Haversine distance calculation, daily selection, date helpers, and `SCORE_ANCHORS`. Edit those anchors to tune scoring:

| Distance  | Points |
| --------- | -----: |
| 0–25 ft   |  5,000 |
| 100 ft    |  4,500 |
| 250 ft    |  3,500 |
| 500 ft    |  2,500 |
| 1,000 ft  |  1,000 |
| 2,500+ ft |      0 |

Points are linearly interpolated between anchors, rounded to integers, and clamped to 0–5,000. Distances are measured to the camera position, without hidden score bonuses or location offsets. Ranks use the requested five-round boundaries; Unlimited has a separate result heading. Achievements include First Game, Perfect Guess, Perfect Game, Seven-Day Streak, Route 1 Resident, McKeldin Regular, and Campus Legend. The revised pool includes a Route 1 round.

## Project structure

```text
api/                      Vercel Functions: players, scores, leaderboard, save
server/
  handlers.ts             API routes, auth, rate limits, leaderboards, backups
  verify.ts               Server-side score recalculation and daily checks
  store.ts                Upstash Redis REST client + in-memory store for dev/tests
src/
  App.tsx                 Screen composition, navigation, session lifecycle
  types.ts                Shared domain types and category vocabulary
  logic.ts                Pure scoring, geography, deterministic daily logic
  storage.ts              Versioned persistence, achievements, import/export, photo processing
  locations.json          Published default location collection
  locationRevision.ts     Dataset revision and safe legacy-pin migration
  styles.css, arcade.css  Design system; arcade.css holds profile, leaderboard, and clicker styles
  platform/               Player profile, name rules, and the leaderboard API client
  clicker/
    engine.ts             Testudo Clicker state, economy, events, offline, graduation
    save.ts               Save versions, validation, import/export, tab lock
    num.ts                Large numbers and formatting
    simulate.ts           Economy simulation bot used by tests
    data/                 Generators, upgrades, achievements, collectibles, events, prestige, ranks, news
    Clicker.tsx           Three-panel game screen (tabs on mobile)
    ClickerPages.tsx      Collection, achievements, alumni, stats, options pages
    components/           Original turtle art, pixel sprites, backgrounds, icons
  components/
    GamesHub.tsx          Game cards, streaks, leaderboard preview
    Welcome.tsx           First-visit name prompt and player-code restore
    Leaderboard.tsx       Daily, weekly, all-time, and clicker boards
    Settings.tsx          Profile, player code, backup, motion settings
    Home.tsx              TerpGuessr mode selection, countdown, local best games
    Game.tsx              Rounds, timer, guesses, reveals
    Photo.tsx             Image loading, zoom, drag, fullscreen
    CampusMap.tsx         Leaflet bounds, markers, lines, auto-fit, keyboard pinning
    VectorBasemap.tsx     Free OpenFreeMap vector styling with raster fallback
    Results.tsx           Per-round recap, total, share text, all-round map
    Stats.tsx             Local progression and history
    Admin.tsx             Local photo/database editor
    Help.tsx              Instructions and scoring guide
public/
  photos/                 Optimized opaque-named WebP assets
  photo-credits.json       Attribution and source links
  locations-starter.json   Portable starter database export
tests/
  logic.test.ts            Pure domain and persistence tests
  detective.test.ts        Campus Detective rules and storage
  clicker.test.ts          Clicker economy, saves, offline, prestige, pacing simulation
  server.test.ts           API: names, server scoring, daily rules, backups, clicker checks
  e2e/                     Real browser tests for all three games, names, and leaderboards
```

React 19 + TypeScript + Vite + Tailwind CSS 4 + Leaflet/React Leaflet + MapLibre GL + break_infinity.js. Screens and the vector renderer load on demand. The vector renderer adds about 308 KB compressed plus its worker on first map use; Testudo Clicker adds about 30 KB compressed when opened. Domain logic is independent of React and the map. Each game keeps its own storage namespace (`terpguessr:*`, `campus-detective:*`, `testudo-clicker:*`); shared settings and the profile use `campus-games:*`.

## Deploy on Vercel for free

The site is a static Vite build plus eight small serverless functions. Use the existing Vercel project and optional Upstash database. Analytics stay off unless explicitly configured and accepted by the player. Check current provider plan limits before enabling services; the app does not activate billing.

1. **Put the code on GitHub.** Create an empty repository on GitHub, then from this folder: `git add -A`, `git commit -m "Campus games"`, `git branch -M main`, `git remote add origin <your repo URL>`, `git push -u origin main`.
2. **Import it into Vercel.** Sign in at vercel.com with GitHub → **Add New… → Project** → pick the repository → **Deploy**. `vercel.json` already sets the Vite preset, `npm run build`, and the `dist` output, and Vercel picks up `api/` automatically. No environment variables are needed for this first deploy; the games work, and the leaderboard says it isn't connected yet.
3. **Add the database.** In the project: **Storage → Create Database → Upstash → Upstash for Redis** (free plan), choose a region near your users (e.g. US East), and connect it to the project for all environments. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`. If you created the database on upstash.com instead, add its `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` under **Settings → Environment Variables**; either pair works.
4. **Redeploy** (Deployments → ⋯ → Redeploy) so the functions see the new variables. Open the site, pick a name, play a daily, and check the Leaderboard page.
5. Every later `git push` to `main` deploys automatically; pull-request branches get preview URLs. To use your own domain, add it under **Settings → Domains**.

Notes:

- HTTPS (which Vercel provides) is needed for sharing/clipboard and fullscreen. Share text uses the current origin automatically.
- Each deployed domain (including preview URLs) has its own browser storage. Players should use the main production URL; the player code moves a profile between them.
- Usage depends on game completions, aggregate transactions, and leaderboard/profile views. Check Redis and hosting quotas in your provider consoles; no cost or capacity guarantee is implied.
- Other static hosts (Netlify, Cloudflare Pages) still serve the games, but without Vercel Functions the leaderboard stays offline unless you port `server/handlers.ts` to their function format (it uses standard `Request`/`Response`).

The detailed map uses [OpenFreeMap](https://openfreemap.org/), whose public service has no API keys, registration, or map-view/request billing and permits commercial use. Its Liberty style provides cleaner building outlines and labels. Attribution to OpenFreeMap, OpenMapTiles, and OpenStreetMap stays visible. The provider has no SLA; like other public online services it requires a connection and can have outages. **No Google Cloud project, credit card, or billable Google Maps API is configured.**

Choose **Simple map** to use raster OpenStreetMap tiles. This also happens automatically if WebGL is unavailable or the detailed map cannot initialize. For the fallback, follow the [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/); do not prefetch whole regions or create an offline tile cache. Google Fonts serves the two typefaces, with system fallbacks if unavailable. Optional Google Maps links open the public website after a reveal or from the editor; they do not load the paid embedded API.

## Extending the backend

The current backend is deliberately small: nickname profiles with a secret player code, server-recalculated scores, Redis sorted-set leaderboards, and JSON backups. Natural next steps:

- **Stronger anti-cheat:** have the server choose each game's locations and return photos without coordinates until a guess is submitted, with server-side timing for Speed mode. Today the client bundles the answer data, so a determined player can look it up.
- **UMD email verification:** send a one-time code to a `umd.edu` address from a function (e.g. via an email API) and store a `verified` flag on `player:{id}`. Never expose email addresses on boards.
- **Group improvements:** private invite-code groups now exist. Future work can add leaving/removing members, invite rotation, and optional weekly/monthly group periods. Keep affiliations private.
- **Multiplayer:** a shared session id selected by the server, with each player's submissions scored by the existing `verify.ts` functions.
- To move to Supabase/Postgres instead, keep `verify.ts` as the scoring source of truth and replace `store.ts`; the HTTP API used by `src/platform/api.ts` can stay the same.

Changing a published daily dataset changes the daily challenge; version the dataset if you need old dailies to stay verifiable.

## Known limits

- Local scores and editor changes live on the device and origin; backups cover stats and the clicker save, not custom photo or mystery collections. Backups are last-write-wins per profile.
- Player codes are the only credential. Anyone with a code controls that profile, and a lost code can't be recovered.
- Leaderboard anti-cheat is basic (see above), and Testudo Clicker results are self-reported.
- Unfinished photo and Detective games now resume across navigation/reload using versioned checkpoints. Timed deadlines continue; unfinished sessions are device-local and not restored from a cloud backup.
- Unlimited ends when the available collection is exhausted to avoid repeat locations.
- The active collection is small and some photographs are older. Dormitories, dining halls, Greek Row, and downtown await your camera-verified photos. Retired images stay in the editor for review.
- Geotags have variable accuracy. This is casual play, not an authoritative competition.
- Clipboard, native sharing, fullscreen, file decoding, audio, and storage depend on browser capabilities. Fallback result text is offered when sharing is unavailable; storage and tile failures are shown in the UI.
- Browser regression coverage targets Chromium at 1440×1000 and 390×844. Other browsers/devices need further checks before a public launch. The Vercel deployment itself was not performed here; the API was verified by unit tests, by the local dev server, and by compiling it file-by-file and running it in plain Node ESM the way Vercel does.

### Expanded photo pool and repeated landmarks

The collection includes Metro entrances, garage views, academic buildings, the Mall, gardens, hotels, and nearby College Park streets. Alternative photographs share a `siteId`. Each game selects at most one photograph per site, and daily selection is seeded for both the sites and their photo variants. Unlimited ends after the available distinct sites have been explored. The editor retains rejected images with reasons so the published count never disguises an unusable photo as a playable round. Adding more camera-verified photos is preferred over filling the pool with ambiguous scenes.
