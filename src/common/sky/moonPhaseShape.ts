/**
 * moonPhaseShape.ts
 *
 * Orthographic terminator geometry for a disc (Moon or a phased planet). Pure
 * kite Shape builder used by PlanetariumPlanetsNode — no Scenery / model deps.
 *
 * Convention: the illuminated limb faces right (+x). The view rotates the result
 * so that limb points at the Sun.
 */

import { clamp } from "scenerystack/dot";
import { Shape } from "scenerystack/kite";

/**
 * Unlit portion of an illuminated disc centered at the origin.
 *
 * @param radius - Disc radius in view pixels.
 * @param phaseFraction - Illuminated fraction in [0, 1] (0 = new, 1 = full).
 */
export const discUnlitShape = (radius: number, phaseFraction: number): Shape => {
  const fraction = clamp(phaseFraction, 0, 1);

  if (fraction >= 1 - 1e-4) {
    return new Shape();
  }
  if (fraction <= 1e-4) {
    return Shape.circle(0, 0, radius);
  }

  // Terminator is a vertical ellipse; width is 0 at quarter, radius at new/full.
  const ellipseRx = radius * Math.abs(2 * fraction - 1);
  const isGibbous = fraction > 0.5;

  const shape = new Shape();
  shape.moveTo(0, -radius);

  // The dark limb is the left semicircle. Canvas/kite y-down: anticlockwise=true
  // sweeps left from top to bottom.
  shape.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2, true);

  if (ellipseRx < 1e-4) {
    // Exact quarter: straight terminator through the center.
    shape.lineTo(0, -radius);
  } else {
    // Close along the terminator ellipse from south back to north. It bows into the
    // lit (right) half for a crescent and into the dark (left) half when gibbous.
    // With scenery y-down, anticlockwise=true sweeps the *right* half from south→north.
    shape.ellipticalArc(0, 0, ellipseRx, radius, 0, Math.PI / 2, -Math.PI / 2, !isGibbous);
  }

  shape.close();
  return shape;
};
