# Trailpack contributor notes

## Project structure

- `index.html` contains the app screens, dialogs, and script load order.
- `js/store.js` owns the saved state shape and shared helpers.
- `js/map.js` owns waypoint categories, map markers, and route planning.
- `js/gear.js` owns the shared gear closet and each trip's packed gear.
- `js/account.js` owns the saved account profile and profile photo.
- `js/food.js` owns the shared Pantry, trip meal plans, shopping lists, resupply legs, and fuel estimates.
- `js/extras.js` owns weather, route extras, and LighterPack CSV import.
- `js/trips.js` owns trip and waypoint dialogs.
- `style.css` contains the responsive app styles.
- `server.py` serves the app and stores account data in SQLite outside the project.

## Development and checks

- Start the app with `python3 server.py`, then open `http://localhost:8000`.
- Run JavaScript syntax checks with `node --check js/<file>.js`.
- Run the Python syntax check with `python3 -m py_compile server.py`.
- The project has no package manager or automated test suite.

## Data and UI conventions

- `sw.js` serves the app shell cache-first: bump `CACHE` after changing any precached file, and add new files to `SHELL`. Use relative URLs.
- `js/route.js` owns tracks, snapping (trail, river, straight), hover preview and GPX. Each trip has `legs`; each leg has one base path in `options` (older data may have several) and partial alternatives in `alts` with an `on` flag; `effective(leg)` splices them in. `S.segs` is a read-only getter for the main route. Change tracks through `commit()` so day ends stay in place. Track points are `[lat,lon,elevation|null,1 if water]`.

- Persist user data through the existing `S` state object and `save()` helper.
- Keep new saved fields backward-compatible with accounts created by older versions.
- Keep account-wide profile data in `S.account`; the default walking speed is 4 km/h.
- Keep Pantry products and meals in `S.recipes`; keep trip meal references, day calorie targets, resupply stops, shopping checks, and fuel settings in each trip's `foodPlan`.
- Food schema version 2 migrations must be idempotent and preserve legacy IDs, trip references, ingredient amounts, and manually entered nutrition. Unknown nutrition stays unknown; do not infer macro values.
- Meals reference Pantry products by ID and store grams per serving in `components`. Product nutrition is stored per 100 g; portion and meal nutrition are calculated from product amounts.
- Legacy meals retain their old ID and manual per-serving values in `legacyNutrition`; their ingredients migrate to linked Pantry products. Ingredient-free legacy foods migrate to products. Existing resupply `day` values migrate unchanged to `afterDay`.
- A resupply stop's `afterDay` closes the current food leg. Shopping lists aggregate products for their selected leg; Gear includes only the first leg's planned food weight. Estimated fuel is separate and not added to packed weight.
- Daily calorie targets are optional and editable per day. Do not imply a recommended target when one has not been entered.
- Gear items may optionally store a sleeping-pad R-value or sleeping-bag comfort temperature in °C. Sum packed pad R-values; compare forecasts against the coldest packed bag rating rather than combining bag ratings. Do not translate pad R-values to a universal air-temperature cutoff.
- Store waypoint category names and icons in `S.pointTypes`; use the emoji picker in the category form.
- Gear sub-item visibility is a per-item `partsCollapsed` preference; default older items to collapsed.
- Escape user-provided strings with `esc()` before inserting them into HTML.
- Keep interactions usable on touch screens and provide labels for icon-only controls.
- Forecast requests use explicit `start_date`/`end_date`; do not combine those with `forecast_days`.
- Weather beyond the forecast window must be clearly identified as historical, not a forecast.
- Logged hikes live in their own SQLite tables (`hikes.py`), not in `S`; `js/hikes.js` owns their screens. Sharing and the hidden 200 m at both ends are enforced on the server; add new hike fields to `clean()`.
- `js/estimates.js` owns calorie, water and ground-speed estimates (point `p[5]` is the ground factor). Calorie needs are shown as rough estimates next to the plan; they never overwrite a user-entered target.
- `groups.py` and `js/group.js` own planning with friends (`/api/groups`). Each member keeps their own trip linked by `trip.group`; the organiser’s route is copied only on request. Route data from other users must pass `clean()`.
- `friends.py` and `js/friends.js` own friendships and friend profiles. A profile is served only for accepted friendships and never includes gear prices or unshared tracks.
- `auth.py` owns accounts. Any new table with user data must be added to its `export()` and `delete()`. New outside hosts must pass the `CSP` in `server.py`.
- Never use the browser’s `confirm()` or `prompt()`: use `await uiConfirm()` / `uiPrompt()` / `toast()` from `js/ui.js`. Inputs with `data-people` get account suggestions.
