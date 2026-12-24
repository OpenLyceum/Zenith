# AGENTS.md — Zenith

Sim-specific context for AI assistants. General SceneryStack guidance: [OpenLyceum/.github/AGENTS.md](https://github.com/OpenLyceum/.github/AGENTS.md).

## Project

SceneryStack **first-person planetarium** for the night sky. Observer location, civil time (with derived LST), look direction, and field of view live in `ZenithModel`; `PlanetariumSkyNode` projects the bright-star catalog and solar-system bodies. Architecture: [doc/model.md](doc/model.md), [doc/implementation-notes.md](doc/implementation-notes.md). Upstream reference (not shipped): `../Baseline/Astronomy/stellarium-web-engine` for projection and sky-rendering ideas.

## Key files

| Area | Location |
|---|---|
| Screen | `src/zenith-screen/ZenithScreen.ts` |
| Model | `zenith-screen/model/ZenithModel.ts`, `BrightStarCatalog.ts` (4092 stars, mag ≤ 5.8), `DeepStarCatalog.ts`, `NamedBrightStars.ts`, `ConstellationLines.ts`, `SolarSystemBodies.ts`, `objectSearch.ts` |
| Sky math | `src/common/sky/SkyCoordinates.ts` (hand-rolled equatorial↔horizontal), `EclipticCoordinates.ts`, `PlanetEphemeris.ts` (sole `astronomy-engine` import boundary), `SkyTwilight.ts`, `civilDateTime.ts` |
| Views | `zenith-screen/view/ZenithScreenView.ts`, `PlanetariumSkyNode.ts`, `PlanetariumPlanetsNode.ts`, `SkyProjection.ts`, `attachPlanetariumInteraction.ts`, `ObserverLocationNode.ts`, `TimeControlPanel.ts` |
| Colors / constants | `src/ZenithColors.ts`, `src/ZenithConstants.ts` |
| Strings | `src/i18n/StringManager.ts` |
| Preferences / query params | `src/preferences/zenithQueryParameters.ts` (public deep-link params) |
| Entry | `src/main.ts` |

## Model

`ZenithModel implements TModel`. Civil time drives ephemerides; LST is derived from GMST + longitude. J2000 catalog and ephemeris directions are precessed to the mean equator of date before horizontal projection.

| Property | Meaning |
|---|---|
| `latitudeProperty` / `longitudeProperty` | Observer site (+N / +E degrees); presets jump to teaching locations |
| `civilTimeMsProperty` | UTC epoch ms; advances while playing at signed rate ladder (−30000× … +30000×) |
| `localSiderealTimeHoursProperty` | Derived; lines up star catalog with horizon |
| `lookAzimuthDegProperty` / `lookAltitudeDegProperty` / `fieldOfViewDegProperty` | FOV center and width |
| `magnitudeLimitProperty` | Cull fainter catalog stars |
| `deepStarCatalogProperty` | When true, **replaces** bright catalog with Hipparcos subset (~25,700 stars, mag ≤ 7.5) |
| `selectedObjectProperty` / `trackSelectedObjectProperty` | Click/keyboard selection + camera tracking |
| `timer: TimeModel` | Play/pause; **starts playing** at 1× |

**Gotchas**

- **Ctrl-drag** and **Ctrl+arrow keys** scrub **sidereal time** like a timeline: right = forward, left = back (`SCRUB_TIME` hotkeys). Facing south (the default) the stars follow the pointer; facing the pole they don't, and the drag gain (`TIME_DRAG_HOURS_PER_PIXEL`) is not 1:1 with the pan. Civil time advances ~1/1.0027 as fast.
- Civil time is bounded by `CIVIL_TIME_MS_RANGE` (derived from `CIVIL_YEAR_RANGE`, 1900–2100). Route every write that could leave that span through `setCivilTimeMs()`; the `date` query parameter rejects out-of-range epochs rather than clamping them.
- `epochPresetProperty` only flips to `CUSTOM` once civil time is a full minute off the preset — the timer starts playing, so a tighter test would mark it CUSTOM on the first frame and the combo could never show a preset.
- Reset All restores model Properties but **not** preference-backed overlays (`showStarLabels`, `showConstellations`, `showPlanetLabels`, `deepStarCatalog`).
- Planet positions use `astronomy-engine` only through `PlanetEphemeris.ts`; equatorial↔horizontal transforms are intentionally hand-rolled.
- Default sky: Boulder (40° N, 105° W), 2024-06-21 18:00 UTC, look south 30° alt, 140° FOV.
- **Colour pairing:** `LIGHT_SURFACE_TEXT_FILL` (`controlSurfaceText`, near-black) is only for text on the *white* control surfaces — combo items, flat-button labels, editable field values. Anything drawn on the dark `panelBackground` fill takes `ZenithColors.textColorProperty`. Mixing these up yields ~1:1 contrast and is invisible rather than merely ugly (see the `ObjectNameSearch` result rows).

## Accessibility

Follows the shared [OpenLyceum accessibility convention](https://github.com/OpenLyceum/Baton/blob/main/ACCESSIBILITY.md).
`ZenithScreenView` registers `ZenithScreenSummaryContent` (live `currentDetailsContent` over model state) via the `screenSummaryContent` super-option, and orders the PDOM through a wrapper `Node` with `ZenithKeyboardHelpContent`. A11y strings live under the top-level `a11y` key in each locale JSON, via `StringManager.getPlanetariumA11yStrings()` (nested under `a11y.planetarium`).

## Compliance carve-outs

- `biome.json`: the generated `BrightStarCatalog.ts` and `EarthShoreData.ts` skip `noApproximativeNumericConstant` (coordinates can resemble π), and the formatter is off for the generated `DeepStarCatalog.ts`.
- `constellations`: regenerates the IAU constellation stick figures in `src/zenith-screen/model/ConstellationLines.ts` from Stellarium's western skyculture and cached Hipparcos coordinates.
- `test:coverage`: Vitest with v8 coverage through `vitest.coverage.config.ts`, which excludes the generated catalogs.
- `astronomy-engine`: Sun, Moon and planet ephemerides; imported only by `PlanetEphemeris.ts`.
- `@vitest/coverage-v8`: the coverage provider for `test:coverage`.

## Testing

| Path | Purpose |
|---|---|
| `vitest.config.ts` | Template-identical: happy-dom, `setupFiles`, `execArgv: ["--expose-gc"]`, drift guards |
| `vitest.coverage.config.ts` | Merges the template config with generated-catalog excludes for `npm run test:coverage` |
| `tests/setup.ts` | Canvas / AudioContext mocks + `init({ name: "…" })` before SceneryStack imports |
| `tests/**/*.test.ts` | Model/physics unit tests |
| `tests/memory-leak.test.ts` | WeakRef + `forceGC` dispose regression (fleet pattern) |

| File | Covers |
|---|---|
| `ZenithModel.test.ts` | Defaults, reset, sidereal vs civil advance, tracking |
| `SkyCoordinates.test.ts`, `EclipticCoordinates.test.ts`, `SkyProjection.test.ts` | Coordinate transforms and projection |
| `PlanetEphemeris.test.ts`, `BrightStarProjection.test.ts` | Ephemerides and star placement |
| `attachPlanetariumInteraction.test.ts` | Pointer drag, wheel, and announced shortcut results |
| `PlanetariumPlanetsNode.test.ts` | Moon's lit limb faces the Sun in both hemispheres |
| `starCatalogs.test.ts` | Bright catalog against the Hipparcos catalog |
| `SkyTwilight.test.ts`, `moonPhaseShape.test.ts` | Sky color and Moon phase glyph |
| `civilDateTime.test.ts`, `zenithQueryParameters.test.ts` | Time formatting and deep-link parsing |
| `objectSearch.test.ts`, `NamedBrightStars.test.ts`, `keyboardShortcuts.test.ts` | Search ranking, named stars, hotkeys |
| `TimeModel.test.ts` | Play/pause elapsed time |
| `memory-leak.test.ts` | Dispose regression |

## Development notes

**Public deep-link query parameters** (`src/preferences/zenithQueryParameters.ts`): `lat`, `lon`, `date` (ISO-8601 UTC), `fov`, `magLimit`, `showStarLabels`, `showConstellations`, `showPlanetLabels`, `deepStarCatalog`. Example: `?lat=-33.9&lon=151.2&date=2024-12-21T10:00:00Z&fov=90&magLimit=4`.

**Star catalogs:** bundled bright catalog = **4092** NAAP-recovered stars (mag ≤ 5.8; its generator is not in the repo, corrections are recorded in the file header and checked by `starCatalogs.test.ts`); optional deep catalog replaces it at render time (Preferences + `?deepStarCatalog=true`).

- After `npm run build`, the sim is installable offline via Workbox (`dist/manifest.webmanifest`).
