/**
 * sky-horizon.ts
 *
 * Pure helpers for the planetarium horizon: a circle-through-three-points fit
 * used by the horizon-curve / ground-fill renderer. Extracted from
 * `PlanetariumSkyNode` so the geometry is unit-testable without constructing
 * the full scene graph. No Scenery node dependencies — only `dot` (Vector2,
 * Bounds2), `kite` (Shape), and a projection callback supplied by the caller.
 */
import { type Bounds2, Vector2 } from "scenerystack/dot";
import { Shape } from "scenerystack/kite";

/** Azimuth / horizon curves are sampled every this many degrees. */
const HORIZON_SAMPLE_STEP_DEG = 2;

/**
 * Circle (center + radius) through three points, or null when they are collinear.
 * Geometrically the unique circumcircle when the points are non-collinear.
 * @internal Exported for unit tests; not part of the application API.
 */
export const circleThroughPoints = (a: Vector2, b: Vector2, c: Vector2): { center: Vector2; radius: number } | null => {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-6) {
    return null;
  }
  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;
  const ux = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
  const uy = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
  const center = new Vector2(ux, uy);
  return { center, radius: center.distance(a) };
};

/**
 * Projects an (altDeg, azDeg) horizon-frame direction to a screen point, or
 * null when the direction is outside the view (culled or beyond the antipode).
 * The projection is supplied by the caller so this module stays renderer-agnostic.
 */
export type HorizonProjector = (altDeg: number, azDeg: number) => Vector2 | null;

/** Altitude (degrees) of the direction used to tell the ground side of the horizon. */
const GROUND_PROBE_ALTITUDE_DEG = -1;

/** Horizon circles larger than this many view diagonals are drawn as a sampled arc. */
const MAX_CIRCLE_RADIUS_DIAGONALS = 8;

/** Segments used for the sampled arc across the view. */
const HORIZON_ARC_SEGMENTS = 32;

/**
 * The horizon curve and the ground region below it, in view pixels. The horizon
 * great circle projects (stereographically) to a circle on screen, so we fit
 * that circle from horizon samples and fill the side holding a direction just
 * below the horizon. Near a level view, or zoomed in, the circle is so large that
 * it is nearly a straight line, so we draw only its arc across the view. The
 * camera never rolls, so that arc is level at the look azimuth and the ground is
 * always beneath it on screen. Returns nulls when too little of the horizon projects.
 */
export const horizonAndGroundShapes = (
  project: HorizonProjector,
  bounds: Bounds2,
  lookAzimuthDeg: number,
): { horizon: Shape | null; ground: Shape | null } => {
  const points: Vector2[] = [];
  for (let az = 0; az < 360; az += HORIZON_SAMPLE_STEP_DEG) {
    const point = project(0, az);
    if (point) {
      points.push(point);
    }
  }
  const horizonPoint = project(0, lookAzimuthDeg);
  const groundPoint = project(GROUND_PROBE_ALTITUDE_DEG, lookAzimuthDeg);
  if (points.length < 3 || !horizonPoint || !groundPoint) {
    return { horizon: null, ground: null };
  }

  const n = points.length;
  const diagonal = Math.hypot(bounds.width, bounds.height);
  const circle = circleThroughPoints(
    points[0] as Vector2,
    points[(n / 3) | 0] as Vector2,
    points[((2 * n) / 3) | 0] as Vector2,
  );

  if (circle && circle.radius < MAX_CIRCLE_RADIUS_DIAGONALS * diagonal) {
    const horizon = Shape.circle(circle.center.x, circle.center.y, circle.radius);
    const groundIsInside = circle.center.distance(groundPoint) < circle.radius;
    const disc = Shape.circle(circle.center.x, circle.center.y, circle.radius);
    const ground = groundIsInside ? disc : Shape.bounds(bounds).shapeDifference(disc);
    return { horizon, ground };
  }

  // Offset of the arc from its level tangent at the look azimuth, toward the circle's center.
  const arcY = (x: number): number => {
    if (!circle) {
      return horizonPoint.y;
    }
    const dx = x - horizonPoint.x;
    const sagitta = circle.radius - Math.sqrt(Math.max(0, circle.radius * circle.radius - dx * dx));
    return horizonPoint.y + Math.sign(circle.center.y - horizonPoint.y) * sagitta;
  };
  const horizon = new Shape();
  const ground = new Shape();
  for (let i = 0; i <= HORIZON_ARC_SEGMENTS; i++) {
    const x = bounds.minX + (bounds.width * i) / HORIZON_ARC_SEGMENTS;
    const y = arcY(x);
    if (i === 0) {
      horizon.moveTo(x, y);
      ground.moveTo(x, y);
    } else {
      horizon.lineTo(x, y);
      ground.lineTo(x, y);
    }
  }
  const bottom = Math.max(bounds.maxY, horizonPoint.y) + diagonal;
  ground.lineTo(bounds.maxX, bottom).lineTo(bounds.minX, bottom).close();
  return { horizon, ground };
};
