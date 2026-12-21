# Code review — 2026-12-20

Local full-codebase review of Zenith at `370d87d` (main), using the
SceneryStack CRC checklist.

**Resolution (same day, branch `review-fixes-2026-12-20`):** findings 1, 2
and 5 are fixed. Findings 3 (per-frame star redraw) and 4 (geolocation prompt
can leave the button disabled) remain open.

## Validation run

Node v26.13.0 (matches `devEngines`).

| Check | Result |
|---|---|
| `npm run lint` | pass (112 files, no warnings) |
| `npm run check` (app, scripts, tests) | pass |
| `npm run check:architecture` | pass (80 modules, 294 deps) |
| `npm run check:unused` (knip) | pass |
| `npm test` | pass (25 files, 202 tests) |
| `npm run build` | pass; one 3.49 MB chunk, comparable to HRDiagram / ExoplanetsDatabase (3.4–3.7 MB) |
| `npm run test:fuzz:quick` (pointer + keyboard, `?ea`) | pass |
| `Baton/scripts/check-repo-compliance.sh Zenith` | pass (run from the workspace root) |
| `Baton/scripts/check-template-drift.sh Zenith` | no drift |
| Greps: `TODO`/`FIXME`, stray `Sim*`, native `.toFixed(`, `setTimeout`, raw hex in views, uncommented `!` | clean |

## Findings

### 1. Main-row `+` key does nothing: zoom-in and "+1 sidereal day" only work on the numpad (confirmed bug)

`ZenithHotkeyData.ZOOM_IN` is `["plus"]` and `TIME_DAY_FORWARD` is
`["shift+plus"]`. Scenery maps `plus` to the codes `Equal` and `NumpadAdd`,
but its reverse lookup `eventCodeToEnglishString()` returns the *first* English
key that owns a code, and `equals` precedes `plus` in `EnglishStringToCodeMap`.
A main-row press (`Equal`) therefore arrives as `equals` and never matches.

Measured in Chromium (Playwright, sky focused):

| Key | FOV | Civil time |
|---|---|---|
| `Equal` / `Shift+Equal` | unchanged | unchanged |
| `Minus` | 140 → 145 | — |
| `Shift+Minus` | — | −0.997 day |
| `NumpadAdd` | 145 → 140 | — |
| `Shift+NumpadAdd` | — | +0.997 day |

On laptops without a numpad, zoom-in by keyboard and the forward day-jump
shortcut are unreachable, though the keyboard-help dialog documents both.

**Proposed fix:** `keys: ["plus", "equals"]` for `ZOOM_IN` and
`["shift+plus", "shift+equals"]` for `TIME_DAY_FORWARD`. Add a
`keyboardShortcuts.test.ts` case asserting both hotkeys accept `equals`.

**Fixed:** both keys are bound, with a regression test in
`keyboardShortcuts.test.ts`, and verified in the built app.

### 2. Ctrl-drag / Ctrl+arrow time direction does not follow the gesture (design question)

`AGENTS.md` says Ctrl-drag advances sidereal time so that "stars move 1:1 with
gesture". The code does `advanceSiderealTime(-dx * TIME_DRAG_HOURS_PER_PIXEL)`.
Measured at 140° FOV, a 1 px Ctrl-drag to the right moves a star near the view
centre:

| Look direction | Star dx |
|---|---|
| South, alt 30°, Dec 0° | −1.93 px (opposite the drag) |
| East, alt 30° | −1.29 px (plus 1.54 px vertical) |
| North, below the pole | −0.96 px (opposite) |
| North, above the pole | +0.94 px (with the drag) |

So the gesture behaves like a timeline scrub (drag left = forward), not like
grabbing the stars. It matches the sky only when looking at the sky above the
pole. The gain also isn't 1:1 (0.02 h/px against a 0.2°/px pan). Likewise,
Ctrl+**Left** advances time and Ctrl+Right rewinds it. The help string ("left
or right arrow advances or rewinds") doesn't say which.

Pick one model and make the docs match. Either flip the sign (default south
view: the stars follow the pointer), or keep the timeline metaphor and fix the
`AGENTS.md` claim and the help text. The hotkey/help name "Advance Civil Time"
is also slightly off, since the handler calls `advanceSiderealTime`.

**Fixed:** time now runs forward for a right drag and for Ctrl+Right, and back
for left, like a timeline (`SCRUB_TIME` hotkeys). Facing south, the stars follow
the pointer. Help strings (en/es/fr), `AGENTS.md`, `doc/model.md` and
`doc/implementation-notes.md` describe this; the "1:1" claim is gone. Verified
in Chromium: Ctrl+Right is +0.25 h, Ctrl+Left ×2 is −0.5 h, and a 100 px
Ctrl-drag right is +2 h.

### 3. Whole star field is rebuilt every frame while the clock plays (performance)

The timer starts playing at 1×, so `civilTimeMs` → snapshot → LST → solar
altitude change every frame. Each change sets `skyDirty`, and `redraw()` rebuilds
the full star `Shape` (one arc per star), the constellation figures, and the
equatorial grid. At 1×, 140° FOV, a star moves about 0.03 px/s.

Headless cost per frame (Vitest/happy-dom, shape construction only, no
rasterization, so these are lower bounds):

| Catalog | ms/frame |
|---|---|
| Bright (4,103 stars, default) | 4.3 |
| Deep (~25,700 stars, opt-in) | 24.3 |
| `model.step` alone | 0.8 |

The deep catalog alone exceeds the 16.7 ms frame budget before any painting.
**Recommendation:** redraw the time-dependent layers only when LST (and the
snapshot) have moved more than a sub-pixel threshold, given the current
degrees-per-pixel. Or throttle the time-driven redraw at low rates. Selection,
look and toggle changes would still redraw immediately.

### 4. "Use my location" can stay disabled indefinitely (minor)

`resolveObserverLocation` passes `timeout: 12000`, but the Geolocation timeout
only starts after permission is granted. If the user ignores or dismisses the
prompt (some browsers never call the error callback), the button stays disabled
with the "pending" response as the last announcement. Consider an outer
`Promise.race` timeout that re-enables the button.

### 5. Minor / housekeeping

- `SelectedObjectReadout` builds `new Property(name)` inside a `DerivedProperty`
  for unmapped constellation names, and never disposes it. Unreachable today:
  all 88 astronomy-engine names map to `constellations.*` keys (verified with a
  full-sky sweep). A shared fallback, or an assertion, would keep it that way.
- `coordsProperty` in `SelectedObjectReadout` depends on the snapshot *and* on
  `latitude` / `localSiderealTime`, so each time step recomputes it twice. The
  model already exposes `latitudeDeg` / `localSiderealTimeHours` on the
  snapshot for exactly this reason.
- `elongationProperty` calls `bodyElongation` (astronomy-engine) every frame
  while a planet is selected. Small cost, but it could read from a per-minute
  cache like `BodyEvents`.
- The lazily built `infoDialog` in `ZenithScreenView` is not disposed in
  `dispose()`. That's harmless because the ScreenView lives as long as the sim,
  but it's the one owned object the teardown misses.
- `DeepStarCatalog` (opt-in) is bundled eagerly into the main chunk. A dynamic
  `import()` on first enable would trim the initial download if that ever
  matters. Size is currently in line with sibling sims.

**Fixed:** `SkySnapshot` now carries `civilTimeMs` and `longitudeDeg`, and the
readout's coords, visibility and elongation Properties depend on the snapshot
alone. Elongation is memoized per body per civil minute. The constellation
fallback is one owned `StringProperty`. `ZenithScreenView.dispose` disposes the
info dialog. `DeepStarCatalog` is loaded with a dynamic `import()` (a 415 kB
chunk, precached by Workbox and still inlined by `--mode single`), with a test
in `PlanetariumSkyNode.test.ts`.

## Verified correct

- IAU 1976 precession angles and matrix (Meeus 21.2–21.4), the transpose for
  the reverse transform, and the vector form of equatorial→horizontal with
  precession (matches the hour-angle form).
- GMST polynomial (IAU 1982 / Meeus 12.4) and the LST derivation.
- `astronomy-engine` used only through `PlanetEphemeris.ts` with `ofdate=false`
  and then precessed, consistent with the mean sidereal clock.
- `constellationAt` is fed J2000 coordinates (reverse-precessed in the readout).
- Name search: typing "mars" in the search box selects Mars without
  triggering the single-letter global toggles (m/a/r/s), verified in Chromium.
- Memory-leak suite covers `ZenithModel`, `PlanetariumSkyNode`,
  `SelectedObjectReadout` and `ZenithScreenView`, not just the template
  `TimeModel`.
- Civil-time bounds: the date spinners can't exceed `CIVIL_TIME_MS_RANGE` (the
  max is 2100-12-31 23:00, the largest value the spinners produce); playback and
  "Now" go through `setCivilTimeMs`.

## Not run (limitations)

- [ ] `?ea` interactive play-through and `?ea&listenerOrder=random(&fuzz)`
- [ ] `?stringTest=dynamic|X|double|long|rtl|xss`
- [ ] `?showPointerAreas` review
- [ ] axe DevTools pass and screen-reader walkthrough
- [ ] Chrome DevTools heap comparison
- [ ] Real-browser frame timing (finding 3 is headless only)
- [ ] Designer sign-off on `doc/model.md`; credits
