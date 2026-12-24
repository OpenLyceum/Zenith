/**
 * SkyTwilight.ts
 *
 * Maps solar altitude to sky / ground colors and star visibility. Pure math —
 * no Scenery / model deps — so it can be unit-tested and reused by the view.
 *
 * Bands follow the usual twilight definitions:
 *   day                sun ≥ 0°
 *   civil twilight     −6° … 0°
 *   nautical twilight  −12° … −6°
 *   astronomical       −18° … −12°
 *   night              sun < −18°
 */

import { clamp } from "scenerystack/dot";
import { Color } from "scenerystack/scenery";

/**
 * Solar altitude (°) at the start of civil twilight (Sun at horizon = 0).
 * @internal Exported for unit tests; not part of the application API.
 */
export const CIVIL_TWILIGHT_DEG = -6;

/** Solar altitude (°) at the start of astronomical twilight / end of night. */
export const ASTRONOMICAL_TWILIGHT_DEG = -18;

export type TwilightPalette = {
  readonly nightZenith: Color;
  readonly nightHorizon: Color;
  readonly nightGround: Color;
  readonly dayZenith: Color;
  readonly dayHorizon: Color;
  readonly dayGround: Color;
  readonly twilightHorizon: Color;
};

export type TwilightSkyColors = {
  readonly zenith: Color;
  readonly horizon: Color;
  readonly ground: Color;
};

/**
 * Smoothstep from `lo` → `hi` mapped onto [0, 1]. Outside the range the result
 * is clamped.
 */
const smoothstep = (value: number, lo: number, hi: number): number => {
  const t = clamp((value - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Star / constellation opacity: fully visible below astronomical twilight,
 * fully gone once the Sun is above the horizon. Civil/nautical bands fade.
 * @internal Exported for unit tests; not part of the application API.
 */
export const starVisibilityFromSolarAltitude = (solarAltitudeDeg: number): number => {
  if (solarAltitudeDeg <= ASTRONOMICAL_TWILIGHT_DEG) {
    return 1;
  }
  if (solarAltitudeDeg >= 0) {
    return 0;
  }
  return 1 - smoothstep(solarAltitudeDeg, ASTRONOMICAL_TWILIGHT_DEG, 0);
};

/**
 * Effective star opacity for the FOV. With atmosphere off (Stellarium-style),
 * stars stay fully visible regardless of solar altitude.
 */
export const effectiveStarVisibility = (solarAltitudeDeg: number, atmosphereVisible: boolean): number =>
  atmosphereVisible ? starVisibilityFromSolarAltitude(solarAltitudeDeg) : 1;

/** Magnitude of the brightest planet (Venus) and the solar altitude (°) below which it shows fully. */
const BRIGHTEST_PLANET_MAG = -4;
const BRIGHTEST_PLANET_FULL_DEG = -2;
/** Solar altitude (°) by which each fainter magnitude is delayed; mag 6 then needs full night. */
const PLANET_DELAY_DEG_PER_MAG = 1.6;
/** Span of solar altitude (°) over which a planet fades in. */
const PLANET_FADE_SPAN_DEG = 6;

/**
 * Planet opacity in the FOV. Planets of any brightness are gone while the Sun is
 * up; the brighter the planet, the earlier in twilight it appears (Venus soon
 * after sunset, Uranus and Neptune only at full night). A teaching
 * approximation, not a sky-brightness model. With atmosphere off, planets stay
 * fully visible, like stars.
 */
export const effectivePlanetVisibility = (
  solarAltitudeDeg: number,
  mag: number,
  atmosphereVisible: boolean,
): number => {
  if (!atmosphereVisible) {
    return 1;
  }
  const fullDeg = clamp(
    BRIGHTEST_PLANET_FULL_DEG - (mag - BRIGHTEST_PLANET_MAG) * PLANET_DELAY_DEG_PER_MAG,
    ASTRONOMICAL_TWILIGHT_DEG,
    BRIGHTEST_PLANET_FULL_DEG,
  );
  return 1 - smoothstep(solarAltitudeDeg, fullDeg, Math.min(0, fullDeg + PLANET_FADE_SPAN_DEG));
};

/**
 * Interpolate zenith / horizon / ground colors from solar altitude.
 * Horizon warms through twilight before the day blue takes over.
 */
export const twilightSkyColors = (solarAltitudeDeg: number, palette: TwilightPalette): TwilightSkyColors => {
  const dayAmount = smoothstep(solarAltitudeDeg, ASTRONOMICAL_TWILIGHT_DEG, CIVIL_TWILIGHT_DEG + 6);
  // Peak warm horizon near civil twilight, fading toward night and day.
  const warmPeak = Math.exp(-0.5 * ((solarAltitudeDeg - CIVIL_TWILIGHT_DEG) / 4) ** 2);

  const zenith = Color.interpolateRGBA(palette.nightZenith, palette.dayZenith, dayAmount);
  const baseHorizon = Color.interpolateRGBA(palette.nightHorizon, palette.dayHorizon, dayAmount);
  const horizon = Color.interpolateRGBA(baseHorizon, palette.twilightHorizon, warmPeak * (1 - dayAmount * 0.35));
  const ground = Color.interpolateRGBA(palette.nightGround, palette.dayGround, dayAmount);

  return { zenith, horizon, ground };
};
