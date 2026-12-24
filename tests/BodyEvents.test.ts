import { Body, Equator, Horizon, MakeTime, Observer, SiderealTime } from "astronomy-engine";
import { describe, expect, it } from "vitest";
import { nextBodyEvents } from "../src/common/sky/BodyEvents.js";
import { localSiderealTimeHours, planetEquatorialState } from "../src/common/sky/PlanetEphemeris.js";
import { riseSetInfo, solarHoursUntilLst } from "../src/common/sky/SkyCoordinates.js";
import {
  BODY_EVENT_SEARCH_HOURS,
  DEFAULT_CIVIL_TIME_MS,
  DEFAULT_LATITUDE_DEG,
  DEFAULT_LONGITUDE_DEG,
  SIDEREAL_HOURS_PER_SOLAR_HOUR,
} from "../src/ZenithConstants.js";

const OBSERVER = new Observer(DEFAULT_LATITUDE_DEG, DEFAULT_LONGITUDE_DEG, 0);
const MS_PER_HOUR = 60 * 60 * 1000;
const HOURS_PER_DAY = 24;
const SCAN_STEP_MS = 5 * 60 * 1000;
const SCAN_SPAN_MS = 48 * MS_PER_HOUR;
const SCAN_ACCURACY_MS = 1000;

// Independent reference path: astronomy-engine's apparent EQD coordinates,
// sidereal rotation, and unrefracted Horizon. Sample every five minutes, then
// bisect the first sign change to one second.
const altitudeAt = (body: Body, timeMs: number, observer: Observer): number => {
  const time = MakeTime(new Date(timeMs));
  const eq = Equator(body, time, observer, true, true);
  return Horizon(time, observer, eq.ra, eq.dec).altitude;
};

const findNextCrossing = (
  body: Body,
  startMs: number,
  direction: "rise" | "set",
  observer: Observer,
  spanMs: number,
): number | null => {
  let beforeMs = startMs;
  let beforeAlt = altitudeAt(body, beforeMs, observer);
  for (let afterMs = startMs + SCAN_STEP_MS; afterMs <= startMs + spanMs; afterMs += SCAN_STEP_MS) {
    const afterAlt = altitudeAt(body, afterMs, observer);
    const crosses = direction === "rise" ? beforeAlt < 0 && afterAlt >= 0 : beforeAlt > 0 && afterAlt <= 0;
    if (crosses) {
      let low = beforeMs;
      let high = afterMs;
      while (high - low > SCAN_ACCURACY_MS) {
        const mid = (low + high) / 2;
        const midAlt = altitudeAt(body, mid, observer);
        if ((direction === "rise" && midAlt < 0) || (direction === "set" && midAlt > 0)) {
          low = mid;
        } else {
          high = mid;
        }
      }
      return (low + high) / 2;
    }
    beforeMs = afterMs;
    beforeAlt = afterAlt;
  }
  return null;
};

const scanNextCrossing = (body: Body, startMs: number, direction: "rise" | "set"): number => {
  const crossing = findNextCrossing(body, startMs, direction, OBSERVER, SCAN_SPAN_MS);
  if (crossing === null) {
    throw new Error("No horizon crossing found in the scan span");
  }
  return crossing;
};

const apparentHourAngle = (body: Body, timeMs: number): number => {
  const time = MakeTime(new Date(timeMs));
  const eq = Equator(body, time, OBSERVER, true, true);
  const raw =
    (((SiderealTime(time) + DEFAULT_LONGITUDE_DEG / 15 - eq.ra) % HOURS_PER_DAY) + HOURS_PER_DAY) % HOURS_PER_DAY;
  return raw >= HOURS_PER_DAY / 2 ? raw - HOURS_PER_DAY : raw;
};

const scanNextTransit = (body: Body, startMs: number): number => {
  let beforeMs = startMs;
  let beforeAngle = apparentHourAngle(body, beforeMs);
  for (let afterMs = startMs + SCAN_STEP_MS; afterMs <= startMs + SCAN_SPAN_MS; afterMs += SCAN_STEP_MS) {
    const afterAngle = apparentHourAngle(body, afterMs);
    if (beforeAngle < 0 && afterAngle >= 0) {
      let low = beforeMs;
      let high = afterMs;
      while (high - low > SCAN_ACCURACY_MS) {
        const mid = (low + high) / 2;
        if (apparentHourAngle(body, mid) < 0) {
          low = mid;
        } else {
          high = mid;
        }
      }
      return (low + high) / 2;
    }
    beforeMs = afterMs;
    beforeAngle = afterAngle;
  }
  throw new Error("No upper transit found in the scan span");
};

describe("nextBodyEvents", () => {
  it("refines default Boulder Moonrise against an independent altitude scan", () => {
    const events = nextBodyEvents("moon", DEFAULT_CIVIL_TIME_MS, DEFAULT_LATITUDE_DEG, DEFAULT_LONGITUDE_DEG);
    const scanned = scanNextCrossing(Body.Moon, DEFAULT_CIVIL_TIME_MS, "rise");
    expect(events.band).toBe("risesAndSets");
    expect(events.rise).not.toBeNull();
    expect(Math.abs((events.rise?.timeMs ?? 0) - scanned)).toBeLessThan(2 * 60 * 1000);
    expect(Math.abs(events.rise?.altitudeDeg ?? 99)).toBeLessThan(0.1);

    const moonNow = planetEquatorialState("moon", DEFAULT_CIVIL_TIME_MS, DEFAULT_LATITUDE_DEG, DEFAULT_LONGITUDE_DEG);
    const fixed = riseSetInfo(moonNow.raHours, moonNow.decDeg, DEFAULT_LATITUDE_DEG);
    const fixedRiseMs =
      DEFAULT_CIVIL_TIME_MS +
      solarHoursUntilLst(
        localSiderealTimeHours(DEFAULT_CIVIL_TIME_MS, DEFAULT_LONGITUDE_DEG),
        fixed.riseLstHours ?? 0,
        SIDEREAL_HOURS_PER_SOLAR_HOUR,
      ) *
        MS_PER_HOUR;
    expect(Math.abs(fixedRiseMs - scanned)).toBeGreaterThan(20 * 60 * 1000);
  });

  it("refines the Moon's next set and upper transit", () => {
    const events = nextBodyEvents("moon", DEFAULT_CIVIL_TIME_MS, DEFAULT_LATITUDE_DEG, DEFAULT_LONGITUDE_DEG);
    const scannedSet = scanNextCrossing(Body.Moon, DEFAULT_CIVIL_TIME_MS, "set");
    const scannedTransit = scanNextTransit(Body.Moon, DEFAULT_CIVIL_TIME_MS);
    expect(Math.abs((events.set?.timeMs ?? 0) - scannedSet)).toBeLessThan(2 * 60 * 1000);
    expect(Math.abs((events.transit?.timeMs ?? 0) - scannedTransit)).toBeLessThan(2 * 60 * 1000);
  });

  it("refines the next Boulder sunset against an independent altitude scan", () => {
    const events = nextBodyEvents("sun", DEFAULT_CIVIL_TIME_MS, DEFAULT_LATITUDE_DEG, DEFAULT_LONGITUDE_DEG);
    const scanned = scanNextCrossing(Body.Sun, DEFAULT_CIVIL_TIME_MS, "set");
    expect(events.set).not.toBeNull();
    expect(Math.abs((events.set?.timeMs ?? 0) - scanned)).toBeLessThan(2 * 60 * 1000);
    expect(Math.abs(events.set?.altitudeDeg ?? 99)).toBeLessThan(0.1);
  });

  it("finds the Moonrise that a fixed declination would miss at 65° N", () => {
    // On 2024-07-21 the Moon is too far south to rise at its declination of the moment.
    const start = Date.UTC(2024, 6, 21, 0);
    const scanned = Array.from({ length: 24 }, (_unused, hour) => start + hour * MS_PER_HOUR).map((startMs) => {
      const now = planetEquatorialState("moon", startMs, 65, 0);
      return { startMs, band: riseSetInfo(now.raHours, now.decDeg, 65).band };
    });
    const hidden = scanned.find(({ band }) => band === "neverRises");
    expect(hidden).toBeDefined();
    const events = nextBodyEvents("moon", hidden?.startMs ?? start, 65, 0);
    expect(events.band).toBe("risesAndSets");
    expect(events.rise).not.toBeNull();
  });

  it.each([
    ["moon", Body.Moon, 62],
    ["moon", Body.Moon, 69],
    ["sun", Body.Sun, 69],
    ["moon", Body.Moon, -69],
  ] as const)(
    "agrees with an altitude scan near the limits of visibility: %s, %s, latitude %i",
    (id, body, latitude) => {
      const observer = new Observer(latitude, 10, 0);
      for (let day = 0; day < 60; day += 2) {
        const startMs = Date.UTC(2024, 5, 1, 5) + day * HOURS_PER_DAY * MS_PER_HOUR;
        const events = nextBodyEvents(id, startMs, latitude, 10);
        for (const direction of ["rise", "set"] as const) {
          const scanned = findNextCrossing(body, startMs, direction, observer, BODY_EVENT_SEARCH_HOURS * MS_PER_HOUR);
          const event = events[direction];
          expect(event === null, `day ${day} ${direction}`).toBe(scanned === null);
          if (event && scanned !== null) {
            // Grazing crossings magnify the reference's nutation and aberration, hence minutes.
            expect(Math.abs(event.timeMs - scanned)).toBeLessThan(5 * 60 * 1000);
          }
        }
      }
    },
  );
});
