# Model — Zenith (for teachers)

This document describes the **conceptual model** of Zenith: what the simulation
represents, which ideas students can explore, and useful classroom hooks.
For architecture, properties, and code entry points, see
[implementation-notes.md](./implementation-notes.md).

---

## What Zenith models

Zenith is a **first-person planetarium**. Students stand as an observer on Earth
and look at a rectangular patch of sky. What they see depends on:

1. **Where** they are (latitude and longitude)
2. **When** it is (civil date and time in UTC)
3. **Which way** they look (azimuth and altitude) and how wide the view is
   (field of view)

As time advances, the sky rotates with the Earth’s spin, the Sun’s altitude
changes day into night, and the planets move along their orbits. Stars are fixed
on the celestial sphere; their rising, setting, and altitude change only because
the Earth turns and the observer’s location changes.

---

## Core ideas students encounter

### Observer location

Latitude sets how high the celestial pole sits above the horizon and which
stars are circumpolar. Longitude (with civil time) sets which part of the sky
is overhead at a given clock time.

Named presets jump to teaching sites:

| Preset | Why it is useful |
|---|---|
| Boulder (default) | Mid-northern latitude; familiar starting view |
| Greenwich | Longitude 0° — compare clock time and sky |
| Equator | Zenith near the celestial equator; poles on the horizon |
| North / South Pole | Extreme diurnal paths; opposite seasons |
| Sydney | Southern hemisphere; December is summer |

Scrubbing latitude or longitude marks the location as custom.

### Civil time and the moving sky

The simulation clock advances **civil time** (calendar date and UTC clock).
Local sidereal time is derived from that civil time and the observer’s
longitude; it is what actually lines up the star catalog with the horizon.

The playback controls support play, pause, and adjusting the rate along a signed
multi-step ladder (from fast-forward at $30000\times$, through normal play at
$1\times$, across zero into reverse at $-1\times$, down to fast-rewind at
$-30000\times$). At $1\times$, the simulation runs in real time (one second of
wall time corresponds to one second of civil time).

Play, pause, Ctrl-drag on the sky, and date presets all update the civil clock. **Ctrl-drag and
Ctrl+arrow keys step sidereal time**: dragging right or pressing Ctrl+Right runs time forward, left runs it
back, like a timeline. Facing south (the default view) the stars follow the pointer westward; civil time
advances ~1/1.0027 as fast. The ±1 sidereal-day buttons also advance sidereal time by exactly 24 h.

Date/time presets target classroom epochs (≈ 18:00 UTC so day/night contrast
works across many longitudes):

- Default (2024-06-21 — near June solstice)
- March / September equinoxes
- June / December solstices

Year / month / day / hour controls jump to any UTC civil moment in range
(1900–2100). That range bounds civil time everywhere: playback stops at either
end rather than running past it, and a `date` deep link outside it falls back to
the default epoch instead of being silently clamped to the boundary.

### Default sky (reset / first load)

| Setting | Default |
|---|---|
| Location | Boulder (40° N, 105° W) |
| Epoch | 2024-06-21 18:00 UTC |
| Look | South (180° az), 30° altitude |
| FOV | 140° |
| Atmosphere | **Off** (permanent night sky until enabled) |
| Magnitude limit | **5.5** (catalog reaches ~5.8) |
| Time playback | **Playing** at 1× |
| Star labels | On; constellation lines off; planet labels on |

With atmosphere off, stars stay fully visible for daytime demos; enabling atmosphere adds twilight
colors and daytime star fade.

### Look direction and field of view

- **Azimuth** — compass direction of the view center (0° = north, 90° = east,
  180° = south, …)
- **Altitude** — angle of the view center (clamped at 0° on the horizon if the
  ground is visible; otherwise ranging from −90° nadir to 90° zenith)
- **Field of view** — horizontal width of the sky panel (**5°–180°**; default **140°**)

Drag or arrow keys pan, in proportion to the field of view, so the sky stays under the
pointer when zoomed in; the scroll wheel, `+`/`−` keys, or FOV slider zooms. Default look is
south at a modest altitude — a natural outdoor “looking up” pose.

### Finding objects

- **Object name search** (top-center) — type-ahead over **47 named entries** (38 curated bright stars +
  9 solar-system bodies). Enter selects and enables tracking.
- **"Use my location"** — browser geolocation only; pressing the button is what
  triggers the permission prompt. If the browser cannot answer or permission is
  declined, latitude and longitude are left for the learner to set.
- **N / P** — cycle only among named stars and planets currently in the field of view.

### Coordinate systems (overlays)

Students can turn on overlays that name the same sky in two common languages:

| Overlay | What it shows |
|---|---|
| Altitude–azimuth grid | Local horizon system (where things are *from here*) |
| Cardinals + zenith | N / S / E / W and the point straight up |
| Local meridian | North–south great circle through the zenith |
| Equatorial RA/Dec grid | Celestial coordinates (where things are *on the sphere*) |
| Celestial equator | Declination 0° — the projection of Earth's equator |
| Ecliptic | The Sun's yearly path; the plane the planets track near |
| Selected object path | The 24 h diurnal circle the selected object traces |
| Horizon / ground | Separates sky from Earth |

Selecting a named star or planet shows magnitude, RA/Dec, altitude/azimuth, and
its **rise / set / transit** times (or a circumpolar / never-rises note; for
the Sun, Moon, and planets, which move, the note covers the next day), together — useful for connecting the two systems. The **local solar time**
readout sits beside UTC so students can see why noon on the clock is not when the
Sun is highest.

### Identifying and measuring

- **Hover** over a **named** star or planet (38 curated stars + 9 bodies) to see its name. Anonymous
  catalog dots are not hoverable or selectable.
- **Click** to select and read details in the bottom-left **Selected Object** panel.
- **Object tracking** — **Track selected object** checkbox in that panel (or press **T**) centers the
  view on the selection; manual panning cancels tracking.
- **Shift-click** two points (snapping to nearby objects) to measure the
  **angular distance** between them in degrees — a line and the angle appear on
  the sky. Escape clears it. Without a mouse, select an object and use **Measure from
  selection** (or press **D**), then do the same with a second object; repeating it on
  the first object cancels.

### Stars, constellations, and planets

- **Bright stars** — catalog stars down to about magnitude 5.8; a magnitude
  limit hides fainter ones for less clutter. The limit applies to stars only: the
  Sun, Moon, and planets are always drawn, even Uranus and Neptune. Variable stars that
  are normally too faint to see (such as Mira and T Coronae Borealis) are left out.
- **Deeper star catalog** — optional Hipparcos-based catalog (~25,700 stars to mag 7.5). When enabled,
  it **replaces** the bright catalog at render time (not additive).
- **Star names** — curated bright-star labels (Preferences → Simulation, or
  panel options depending on build).
- **Constellations** — stick figures for all 88 IAU constellations (western
  culture figures).
- **Sun, Moon, planets** — positions from solar-system ephemerides. Sun and Moon
  discs are enlarged to a minimum visible size in wide views and use true angular
  size when zoomed in. By default planets are drawn as brightness-scaled
  dots (otherwise they would be nearly invisible); turning on “distance-scaled planet discs”
  instead sizes them by their real angular diameter — exaggerated by a fixed
  factor so the disc visibly grows and shrinks with distance — and adds the
  illuminated phase of Mercury, Venus, and Mars. The Moon always shows its phase.

### Atmosphere and daylight

With atmosphere on, sky color follows the Sun's altitude (day → twilight →
night), and stars and planets fade as the Sun rises — closer to real outdoor viewing.
Brighter planets appear earlier in twilight (Venus soon after sunset, Neptune only at
full night), and none are drawn while the Sun is up. The Sun and Moon never fade.
**Default: atmosphere off** — permanent night sky so stars stay fully visible
for daytime teaching demos (Stellarium-style).

---

## Suggested classroom explorations

1. **Latitude and Polaris** — From Boulder, find Polaris near the north celestial
   pole; move to the equator or poles and watch how polar altitude tracks
   latitude.
2. **Seasons and day length** — Jump between June and December solstices at the
   same site; compare Sun path and length of night. Repeat from Sydney.
3. **Equinoxes** — On an equinox preset, check where the Sun rises/sets relative
   to east/west with the horizon and cardinals on.
4. **Northern vs southern sky** — Same UTC epoch in Boulder and Sydney: which
   constellations are up? Is Orion “upright”?
5. **Civil time vs sky** — Pause at noon and midnight (UTC hour control); note
   which stars are up. Advance time with play or Ctrl-drag and watch the whole
   sky rotate.
6. **Coordinate translation** — Select a bright star; read RA/Dec and alt/az,
   then turn on both grids so students see both frames at once.
7. **Planet scale & phases** — Toggle distance-scaled planet discs to discuss why planets
   look like points to the naked eye, then zoom in on Venus: watch its disc grow
   and its crescent thin as it swings toward Earth (Galileo's phases of Venus).
8. **Sidereal vs. solar day** — Select a star near transit or rising. Advance time by exactly one sidereal day ($\pm 1$ button). Note that the star returns to the exact same position in the sky, but the Sun's position and the local solar time shift.
9. **Tracking the stars** — Select a star or planet and check the **Track selected object** box (or press **T**). Start time at a fast rate. Notice how the camera follows the object as it moves across the sky, making the horizon spin or tilt while the object remains centered.

---

## Sharing a starting sky (deep links)

You can open the sim with a prepared observer and epoch in the URL, for example:

`?lat=-33.9&lon=151.2&date=2024-12-21T10:00:00Z&fov=60&magLimit=4`

Useful parameters: `lat`, `lon`, `date` (ISO-8601 UTC, 1900–2100), `fov`, `magLimit`, plus
optional toggles for star names, constellation lines, planet names, and the
deeper star catalog. Full list:
[implementation-notes.md](./implementation-notes.md#deep-link-query-parameters).

---

## What the model simplifies

Zenith is a teaching planetarium, not a full-sky survey tool:

- No atmospheric refraction, light pollution maps, or telescope optics
- No planetary moons, Saturn rings, eclipses, or deep-sky imagery
- Constellation figures are cultural stick figures, not constellation boundaries
- Planet discs are always exaggerated for visibility — as brightness dots by
  default, or as distance-proportional discs (with inner-planet phases) in
  distance-scaled mode; neither is the true naked-eye angular size
- Sun and Moon discs have minimum pixel radii for visibility; beyond those
  floors their apparent size follows their real angular diameter
- The lit side of the Moon and planets points along the sky toward the Sun, from any
  latitude; the Moon's surface markings are not drawn, so its own tilt is not shown
- Planet fading in twilight is a simple rule by brightness, not a sky-brightness model
- Time control is educational (sped-up civil hours), not a real-time clock by
  default

Those limits keep the interface focused on location, time, coordinates, and
naked-eye sky motion.

---

## Accuracy & limitations

Zenith aims for a transparent, fast model that is trustworthy near the present
day rather than for research-grade astrometry. Where it trades precision for
clarity:

- **Stars start at fixed J2000 coordinates.** Catalog mean RA/Dec is precessed
  to the mean equator of each display date with IAU 1976 precession. Individual
  stellar proper motion is not modeled.
- **Planets, Sun, and Moon use the same of-date mean frame.** `astronomy-engine`
  supplies J2000 topocentric positions, which are precessed before projection.
  Local sidereal time uses Greenwich *mean* sidereal time (GMST) plus longitude;
  no apparent-equinox angle is mixed into the mean-coordinate hour angle.
- **No atmospheric refraction.** Objects rise and set at true geometric altitude
  0°, about 34 arcminutes later (rising) or earlier (setting) than the real,
  refracted horizon.
- **No nutation or stellar aberration.**
- **Sky motion is true sidereal.** The advance-sky gesture and diurnal rotation
  run at the sidereal rate; a sidereal day is about 3 min 56 s shorter than a
  solar day.

For research-grade positions a full ICRF→observed pipeline (nutation,
aberration, refraction — as in the upstream Stellarium Web Engine reference,
`../Baseline/Astronomy/stellarium-web-engine/src/frames.c` in OpenLyceum/Baseline,
not shipped with Zenith) would be required.

---

## References

- J. H. Lieske et al., "Expressions for the Precession Quantities Based upon the IAU (1976) System
  of Astronomical Constants," *Astronomy & Astrophysics* **58**, 1–16 (1977) — J2000 → mean-of-date
  precession.
- Jean Meeus, *Astronomical Algorithms*, 2nd ed. (Willmann-Bell, 1998) — GMST, equatorial ↔
  horizontal/ecliptic coordinate conversions and rise/transit/set times.
- ESA, *The Hipparcos and Tycho Catalogues* (ESA SP-1200, 1997) — bright (`mag ≤ 5.8`) and deeper
  (`mag ≤ 7.5`) star catalogs and western IAU constellation stick figures (after Stellarium).
- Don Cross, [`astronomy-engine`](https://github.com/cosinekitty/astronomy) — solar, lunar and
  planetary ephemerides.
- Stellarium Web Engine (`../Baseline/Astronomy/stellarium-web-engine/`) — reference observer/frame
  pipeline and `planets.ini` display colours/radii.
