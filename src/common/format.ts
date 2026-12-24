/**
 * format.ts
 *
 * Shared readout formatting helpers used across view nodes. Centralized so a
 * single precision change (e.g. "show 3 decimal places on magnitudes") updates
 * every readout consistently. Pure functions with no Scenery / model deps.
 */

import { roundSymmetric, toFixed } from "scenerystack/dot";
import { StringUtils } from "scenerystack/phetcommon";

const MINUTES_PER_HOUR = 60;

const HOURS_PER_TURN = 24;
const DEGREES_PER_TURN = 360;

/** Rounds a cyclic value, wrapping a result that rounds up to a full turn back to zero. */
const formatCyclic = (value: number, turn: number, decimalPlaces: number): string => {
  const text = toFixed(value, decimalPlaces);
  return Number(text) >= turn ? toFixed(0, decimalPlaces) : text;
};

/** Equatorial RA or LST in hours, in [0, 24), two decimals by default (e.g. "5.24"). */
export const formatHours = (hours: number, decimalPlaces = 2): string =>
  formatCyclic(hours, HOURS_PER_TURN, decimalPlaces);

/** Azimuth in degrees, in [0, 360), one decimal by default (e.g. "123.4"). */
export const formatAzimuth = (deg: number, decimalPlaces = 1): string =>
  formatCyclic(deg, DEGREES_PER_TURN, decimalPlaces);

/** Non-cyclic angle in degrees, one decimal (e.g. "12.3"). Use {@link formatAzimuth} for azimuths. */
export const formatDeg = (deg: number): string => toFixed(deg, 1);

/** Apparent visual magnitude, two decimals (e.g. "-1.50"). */
export const formatMag = (mag: number): string => toFixed(mag, 2);

/**
 * Formats a positive duration in hours using localized unit patterns.
 * Negative inputs are clamped to zero — used for rise/set/transit wait times.
 */
export const formatDuration = (hours: number, hourPattern: string, minutePattern: string): string => {
  const totalMin = Math.max(0, roundSymmetric(hours * MINUTES_PER_HOUR));
  const h = Math.floor(totalMin / MINUTES_PER_HOUR);
  const m = totalMin % MINUTES_PER_HOUR;
  const minutes = StringUtils.fillIn(minutePattern, { value: m });
  return h > 0 ? `${StringUtils.fillIn(hourPattern, { value: h })} ${minutes}` : minutes;
};
