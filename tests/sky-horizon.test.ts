/**
 * sky-horizon.test.ts
 *
 * Pure horizon geometry: circumcircle fit and horizon/ground shape construction,
 * including which side is ground through the real sky projection.
 */

import { Bounds2, Vector2 } from "scenerystack/dot";
import { describe, expect, it } from "vitest";
import { SkyProjection } from "../src/zenith-screen/view/SkyProjection.js";
import { circleThroughPoints, horizonAndGroundShapes } from "../src/zenith-screen/view/sky-horizon.js";

describe("circleThroughPoints", () => {
  it("recovers the circumcircle of three known points", () => {
    // Unit circle centered at (10, 20): points at 0°, 90°, 180°.
    const a = new Vector2(11, 20);
    const b = new Vector2(10, 21);
    const c = new Vector2(9, 20);
    const circle = circleThroughPoints(a, b, c);
    expect(circle).not.toBeNull();
    expect(circle?.center.x).toBeCloseTo(10, 6);
    expect(circle?.center.y).toBeCloseTo(20, 6);
    expect(circle?.radius).toBeCloseTo(1, 6);
  });

  it("returns null for collinear points", () => {
    expect(circleThroughPoints(new Vector2(0, 0), new Vector2(1, 1), new Vector2(2, 2))).toBeNull();
  });
});

describe("horizonAndGroundShapes", () => {
  const bounds = new Bounds2(0, 0, 800, 800);

  it("returns nulls when fewer than three horizon samples project", () => {
    let calls = 0;
    const project = (): Vector2 | null => {
      calls += 1;
      return calls <= 2 ? new Vector2(calls * 10, 400) : null;
    };
    expect(horizonAndGroundShapes(project, bounds, 180)).toEqual({ horizon: null, ground: null });
  });

  it("fits a finite-radius horizon circle when looking south at moderate altitude", () => {
    const projection = new SkyProjection({ bounds, lookAzimuthDeg: 180, lookAltitudeDeg: 30, fieldOfViewDeg: 90 });
    const { horizon, ground } = horizonAndGroundShapes((alt, az) => projection.project(alt, az), bounds, 180);
    expect(horizon).not.toBeNull();
    expect(ground?.containsPoint(new Vector2(400, 799))).toBe(true);
    expect(ground?.containsPoint(new Vector2(400, 400))).toBe(false);
  });

  it("returns nulls (or fills the frame) when looking at zenith with no horizon samples", () => {
    // Looking straight up: every horizon sample is behind the camera → culled.
    const project = (): Vector2 | null => null;
    expect(horizonAndGroundShapes(project, bounds, 180)).toEqual({ horizon: null, ground: null });
  });

  // Directions just above and below the horizon, across the view, must land on the
  // sky and ground sides. Looking exactly level is where the pan-down limit stops.
  it.each([5, 20, 60, 140, 180])("puts the ground below the horizon at every azimuth, FOV %i°", (fieldOfViewDeg) => {
    const wide = new Bounds2(-100, 0, 924, 618);
    const offsetDeg = fieldOfViewDeg / 100;
    for (const lookAltitudeDeg of [0, 1e-9, 0.01, 0.05, 1, 5, 20, 45, 80, 90]) {
      for (let lookAzimuthDeg = 0; lookAzimuthDeg < 360; lookAzimuthDeg += 5) {
        const projection = new SkyProjection({ bounds: wide, lookAzimuthDeg, lookAltitudeDeg, fieldOfViewDeg });
        const { ground } = horizonAndGroundShapes((alt, az) => projection.project(alt, az), wide, lookAzimuthDeg);
        for (const side of [-0.4, 0, 0.4]) {
          const azDeg = lookAzimuthDeg + side * fieldOfViewDeg;
          for (const altDeg of [-offsetDeg, offsetDeg]) {
            const point = projection.project(altDeg, azDeg);
            if (point && wide.containsPoint(point)) {
              expect(
                ground?.containsPoint(point),
                `look az ${lookAzimuthDeg} alt ${lookAltitudeDeg}, point alt ${altDeg} az ${azDeg}`,
              ).toBe(altDeg < 0);
            }
          }
        }
      }
    }
  });
});
