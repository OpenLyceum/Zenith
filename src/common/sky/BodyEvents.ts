/** Next geometric rise, set, and upper transit of a moving solar-system body. */
import { Vector3 } from "scenerystack/dot";
import {
  BODY_EVENT_EPHEMERIS_NODES,
  BODY_EVENT_SCAN_STEP_MINUTES,
  BODY_EVENT_SEARCH_HOURS,
} from "../../ZenithConstants.js";
import { bodyEquatorialOfDate, localSiderealTimeHours, type PlanetBodyId } from "./PlanetEphemeris.js";
import { type DeclinationBand, equatorialToHorizonVector, raDecToVector3 } from "./SkyCoordinates.js";

const MS_PER_HOUR = 3600000;
const MS_PER_MINUTE = 60000;
const CACHE_BUCKET_MS = 60000;
const HOURS_TO_RADIANS = Math.PI / 12;
const DEGREES_TO_RADIANS = Math.PI / 180;
/** Stop narrowing a crossing once it is bracketed this tightly. */
const CROSSING_TOLERANCE_MS = 100;

type BodyEvent = { timeMs: number; azimuthDeg: number; altitudeDeg: number };
export type BodyEvents = {
  /**
   * What the body does over the next {@link BODY_EVENT_SEARCH_HOURS} hours:
   * "circumpolar" stays up, "neverRises" stays down, and "risesAndSets" crosses
   * the horizon at least once (near the limits of visibility, only one of
   * `rise` / `set` may fall in the window).
   */
  band: DeclinationBand;
  rise: BodyEvent | null;
  set: BodyEvent | null;
  transit: BodyEvent | null;
};

const eventCache = new Map<string, BodyEvents>();

/**
 * Direction of a body (mean equator of date) as a function of hours after
 * `startMs`, interpolated through a few ephemeris evaluations across the search
 * window (barycentric Lagrange on equally spaced nodes).
 */
const interpolatedDirection = (
  bodyId: PlanetBodyId,
  startMs: number,
  latitudeDeg: number,
  longitudeDeg: number,
): ((hours: number) => Vector3) => {
  const last = BODY_EVENT_EPHEMERIS_NODES - 1;
  const nodes: { hours: number; weight: number; direction: Vector3 }[] = [];
  let weight = 1;
  for (let i = 0; i <= last; i++) {
    const hours = (BODY_EVENT_SEARCH_HOURS * i) / last;
    const eq = bodyEquatorialOfDate(bodyId, startMs + hours * MS_PER_HOUR, latitudeDeg, longitudeDeg);
    nodes.push({ hours, weight, direction: raDecToVector3(eq.raHours, eq.decDeg) });
    // Alternating binomial coefficients.
    weight *= -(last - i) / (i + 1);
  }
  return (hours) => {
    let x = 0;
    let y = 0;
    let z = 0;
    let total = 0;
    for (const node of nodes) {
      const offset = hours - node.hours;
      if (offset === 0) {
        return node.direction;
      }
      const w = node.weight / offset;
      x += w * node.direction.x;
      y += w * node.direction.y;
      z += w * node.direction.z;
      total += w;
    }
    return new Vector3(x / total, y / total, z / total).normalized();
  };
};

/**
 * Search the body's altitude and hour angle forward in time. Deciding from the
 * current declination instead would miss events at high latitudes, where the
 * Moon's changing declination can carry it across the limit of visibility within
 * a day. The horizon is the geometric 0° one, without refraction.
 */
const computeBodyEvents = (
  bodyId: PlanetBodyId,
  civilTimeMs: number,
  latitudeDeg: number,
  longitudeDeg: number,
): BodyEvents => {
  const directionAt = interpolatedDirection(bodyId, civilTimeMs, latitudeDeg, longitudeDeg);
  const sinLatitude = Math.sin(latitudeDeg * DEGREES_TO_RADIANS);
  const cosLatitude = Math.cos(latitudeDeg * DEGREES_TO_RADIANS);

  /** Sine of altitude, and the components toward the upper meridian and the west. */
  const sample = (timeMs: number): { up: number; meridian: number; west: number } => {
    const d = directionAt((timeMs - civilTimeMs) / MS_PER_HOUR);
    const lst = localSiderealTimeHours(timeMs, longitudeDeg) * HOURS_TO_RADIANS;
    const meridian = d.x * Math.cos(lst) + d.y * Math.sin(lst);
    const west = d.x * Math.sin(lst) - d.y * Math.cos(lst);
    return { up: sinLatitude * d.z + cosLatitude * meridian, meridian, west };
  };

  /** Bisects to the time `value` turns non-negative, given it is negative at `low` and not at `high`. */
  const crossing = (low: number, high: number, value: (timeMs: number) => number): BodyEvent => {
    let before = low;
    let after = high;
    while (after - before > CROSSING_TOLERANCE_MS) {
      const middle = (before + after) / 2;
      if (value(middle) < 0) {
        before = middle;
      } else {
        after = middle;
      }
    }
    const eq = bodyEquatorialOfDate(bodyId, after, latitudeDeg, longitudeDeg);
    const horizon = equatorialToHorizonVector(
      eq.raHours,
      eq.decDeg,
      latitudeDeg,
      localSiderealTimeHours(after, longitudeDeg),
    );
    const azimuthDeg = Math.atan2(horizon.y, horizon.x) / DEGREES_TO_RADIANS;
    return {
      timeMs: after,
      azimuthDeg: azimuthDeg < 0 ? azimuthDeg + 360 : azimuthDeg,
      altitudeDeg: Math.atan2(horizon.z, Math.hypot(horizon.x, horizon.y)) / DEGREES_TO_RADIANS,
    };
  };

  let rise: BodyEvent | null = null;
  let set: BodyEvent | null = null;
  let transit: BodyEvent | null = null;
  const initial = sample(civilTimeMs);
  let before = initial;
  const steps = Math.ceil((BODY_EVENT_SEARCH_HOURS * MS_PER_HOUR) / (BODY_EVENT_SCAN_STEP_MINUTES * MS_PER_MINUTE));
  for (let i = 1; i <= steps && !(rise && set && transit); i++) {
    const high = civilTimeMs + i * BODY_EVENT_SCAN_STEP_MINUTES * MS_PER_MINUTE;
    const low = high - BODY_EVENT_SCAN_STEP_MINUTES * MS_PER_MINUTE;
    const after = sample(high);
    if (!rise && before.up < 0 && after.up >= 0) {
      rise = crossing(low, high, (timeMs) => sample(timeMs).up);
    }
    if (!set && before.up >= 0 && after.up < 0) {
      set = crossing(low, high, (timeMs) => -sample(timeMs).up);
    }
    if (!transit && before.west < 0 && after.west >= 0 && after.meridian > 0) {
      transit = crossing(low, high, (timeMs) => sample(timeMs).west);
    }
    before = after;
  }

  if (rise || set) {
    return { band: "risesAndSets", rise, set, transit };
  }
  return initial.up >= 0
    ? { band: "circumpolar", rise, set, transit }
    : { band: "neverRises", rise, set, transit: null };
};

/**
 * Quantize only the prediction's reference epoch, not the model clock. This
 * makes the cache deterministic for identical inputs and cuts moving-body
 * ephemeris work from every frame to once per minute. Switch to the following
 * minute's prediction as soon as any event has passed.
 */
export const nextBodyEvents = (
  bodyId: PlanetBodyId,
  civilTimeMs: number,
  latitudeDeg: number,
  longitudeDeg: number,
): BodyEvents => {
  const at = (referenceMs: number): BodyEvents => {
    const key = `${bodyId}:${latitudeDeg}:${longitudeDeg}:${referenceMs}`;
    const existing = eventCache.get(key);
    if (existing) {
      return existing;
    }
    const events = computeBodyEvents(bodyId, referenceMs, latitudeDeg, longitudeDeg);
    if (eventCache.size >= 2) {
      eventCache.clear();
    }
    eventCache.set(key, events);
    return events;
  };
  const bucketStart = Math.floor(civilTimeMs / CACHE_BUCKET_MS) * CACHE_BUCKET_MS;
  const initial = at(bucketStart);
  const passed = [initial.rise, initial.set, initial.transit].some((event) => event && event.timeMs < civilTimeMs);
  return passed ? at(bucketStart + CACHE_BUCKET_MS) : initial;
};
