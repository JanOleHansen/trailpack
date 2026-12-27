# Trailpack contributor notes

## Project structure

- `index.html` contains the app screens, dialogs, and script load order.
- `js/store.js` owns the saved state shape and shared helpers.
- `js/map.js` owns waypoint categories, map markers, and route planning.
- `js/gear.js` owns the shared gear closet and each trip's packed gear.
- `js/account.js` owns the saved account profile and profile photo.
- `js/food.js` owns the reusable food library, trip meal plans, shopping lists, resupply stops, and fuel estimates.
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

- Persist user data through the existing `S` state object and `save()` helper.
- Keep new saved fields backward-compatible with accounts created by older versions.
- Keep account-wide profile data in `S.account`; the default walking speed is 4 km/h.
- Keep reusable recipes in `S.recipes` and per-trip servings/resupply/fuel settings in each trip's `foodPlan`.
- Planned servings add their entered portion weight to the trip's Food pack-weight category; estimated fuel is separate and not added to packed weight.
- Gear items may optionally store a sleeping-pad R-value or sleeping-bag comfort temperature in °C. Sum packed pad R-values; compare forecasts against the coldest packed bag rating rather than combining bag ratings. Do not translate pad R-values to a universal air-temperature cutoff.
- Store waypoint category names and icons in `S.pointTypes`; use the emoji picker in the category form.
- Gear sub-item visibility is a per-item `partsCollapsed` preference; default older items to collapsed.
- Escape user-provided strings with `esc()` before inserting them into HTML.
- Keep interactions usable on touch screens and provide labels for icon-only controls.
- Forecast requests use explicit `start_date`/`end_date`; do not combine those with `forecast_days`.
- Weather beyond the forecast window must be clearly identified as historical, not a forecast.
