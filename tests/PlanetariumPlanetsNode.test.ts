/**
 * PlanetariumPlanetsNode.test.ts
 *
 * The lit limb of the Moon must face the Sun on screen, from both hemispheres.
 */

import { Bounds2 } from "scenerystack/dot";
import type { Path } from "scenerystack/scenery";
import { describe, expect, it } from "vitest";
import { equatorialToHorizontal, equatorialToHorizonVector } from "../src/common/sky/SkyCoordinates.js";
import { ZenithPreferencesModel } from "../src/preferences/ZenithPreferencesModel.js";
import { ZenithModel } from "../src/zenith-screen/model/ZenithModel.js";
import { PlanetariumPlanetsNode } from "../src/zenith-screen/view/PlanetariumPlanetsNode.js";
import { SkyProjection } from "../src/zenith-screen/view/SkyProjection.js";

const BOUNDS = new Bounds2(0, 0, 1024, 618);
const MS_PER_HOUR = 3_600_000;

type PhasedBody = { visual: { id: string }; phaseShadow: Path | null };

/** Lit-limb direction of the Moon and the direction to the Sun, as unit screen vectors. */
const moonLitAndSunward = (
  model: ZenithModel,
  node: PlanetariumPlanetsNode,
): { litX: number; litY: number; sunX: number; sunY: number } | null => {
  const { byId, latitudeDeg, localSiderealTimeHours, moonPhase } = model.skySnapshotProperty.value;
  const moon = byId.get("moon");
  const sun = byId.get("sun");
  if (!(moon && sun) || moonPhase.phaseFraction < 0.1 || moonPhase.phaseFraction > 0.9) {
    return null;
  }
  const { altDeg, azDeg } = equatorialToHorizontal(moon.raHours, moon.decDeg, latitudeDeg, localSiderealTimeHours);
  if (altDeg < 0) {
    return null;
  }
  const projection = new SkyProjection({
    bounds: BOUNDS,
    lookAzimuthDeg: azDeg,
    lookAltitudeDeg: altDeg,
    fieldOfViewDeg: 60,
  });
  node.redraw(projection);
  const bodies = (node as unknown as { bodyNodes: PhasedBody[] }).bodyNodes;
  const rotation = bodies.find((body) => body.visual.id === "moon")?.phaseShadow?.rotation ?? Number.NaN;

  // Independent reference: a point 5% of the way along the chord to the Sun lies on the
  // same great circle, and lines through the view center (the Moon) project straight.
  const moonVector = equatorialToHorizonVector(moon.raHours, moon.decDeg, latitudeDeg, localSiderealTimeHours);
  const sunVector = equatorialToHorizonVector(sun.raHours, sun.decDeg, latitudeDeg, localSiderealTimeHours);
  const toward = projection.projectVector(moonVector.blend(sunVector, 0.05).normalized());
  if (!toward) {
    return null;
  }
  const offset = toward.minus(BOUNDS.center).normalized();
  return { litX: Math.cos(rotation), litY: Math.sin(rotation), sunX: offset.x, sunY: offset.y };
};

describe("PlanetariumPlanetsNode", () => {
  it.each([
    ["Boulder", 40, -105],
    ["Sydney", -33.9, 151.2],
    ["the equator", 0, 0],
  ])("turns the Moon's lit limb toward the Sun from %s", (_name, latitude, longitude) => {
    const model = new ZenithModel(new ZenithPreferencesModel());
    model.timer.isPlayingProperty.value = false;
    model.latitudeProperty.value = latitude;
    model.longitudeProperty.value = longitude;
    const node = new PlanetariumPlanetsNode(model);

    let checked = 0;
    for (let hour = 0; hour < 60 * 24; hour += 7) {
      model.setCivilTimeMs(Date.UTC(2024, 5, 1) + hour * MS_PER_HOUR);
      const directions = moonLitAndSunward(model, node);
      if (directions) {
        checked++;
        expect(directions.litX * directions.sunX + directions.litY * directions.sunY).toBeGreaterThan(0.9999);
      }
    }
    expect(checked).toBeGreaterThan(30);

    node.dispose();
    model.dispose();
  });
});
