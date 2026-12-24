/**
 * attachPlanetariumInteraction.test.ts
 *
 * Pointer drag and wheel through a real Scenery Display, plus the announced
 * results of the global shortcuts.
 */

import { Bounds2, Vector2 } from "scenerystack/dot";
import { Display, EventContext, KeyboardListener, Node } from "scenerystack/scenery";
import { Utterance } from "scenerystack/utterance-queue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StringManager } from "../src/i18n/StringManager.js";
import { ZenithPreferencesModel } from "../src/preferences/ZenithPreferencesModel.js";
import { FIELD_OF_VIEW_RANGE, FOV_ZOOM_STEP_FACTOR, WHEEL_NOTCH_PX } from "../src/ZenithConstants.js";
import { ZenithModel } from "../src/zenith-screen/model/ZenithModel.js";
import { attachPlanetariumInteraction } from "../src/zenith-screen/view/attachPlanetariumInteraction.js";
import { PlanetariumSkyNode } from "../src/zenith-screen/view/PlanetariumSkyNode.js";
import { SkyProjection } from "../src/zenith-screen/view/SkyProjection.js";

const BOUNDS = new Bounds2(0, 0, 1024, 618);
/** Screen pixels per layout pixel, as when the sim is scaled to the window. */
const VIEW_SCALE = 1.5;

type Shortcut = { fire: (event: null, keysPressed: string) => void; keys: string[] };

describe("attachPlanetariumInteraction", () => {
  let model: ZenithModel;
  let skyNode: PlanetariumSkyNode;
  let display: Display;
  let shortcuts: Shortcut[];
  let responses: string[];
  let disposeInteraction: () => void;

  beforeEach(() => {
    model = new ZenithModel(new ZenithPreferencesModel());
    model.timer.isPlayingProperty.value = false;
    skyNode = new PlanetariumSkyNode(model, { bounds: BOUNDS });

    shortcuts = [];
    const createGlobal = KeyboardListener.createGlobal.bind(KeyboardListener);
    vi.spyOn(KeyboardListener, "createGlobal").mockImplementation((target, options) => {
      shortcuts.push({
        fire: options.fire as unknown as Shortcut["fire"],
        keys: (options.keyStringProperties ?? []).map((property) => property.value),
      });
      return createGlobal(target, options);
    });
    disposeInteraction = attachPlanetariumInteraction(skyNode, {
      model,
      skyNode,
      accessibleNameProperty: StringManager.getInstance().getTitleStringProperty(),
    }).dispose;

    responses = [];
    vi.spyOn(skyNode, "addAccessibleResponse").mockImplementation((alertable) => {
      responses.push(String(Utterance.alertableToText(alertable)));
    });

    display = new Display(new Node({ children: [skyNode], scale: VIEW_SCALE }), { width: 1536, height: 927 });
    display.initializeEvents();
    display.updateDisplay();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    disposeInteraction();
    skyNode.dispose();
    model.dispose();
    display.dispose();
  });

  const input = (): NonNullable<Display["_input"]> => display._input as NonNullable<Display["_input"]>;

  const drag = (from: Vector2, to: Vector2): void => {
    const context = (type: string): EventContext<MouseEvent> => new EventContext(new MouseEvent(type));
    input().mouseMove(from, context("mousemove"));
    input().mouseDown(0, from, context("mousedown"));
    input().mouseMove(to, context("mousemove"));
    input().mouseUp(to, context("mouseup"));
  };

  const wheel = (deltaY: number, deltaMode = 0): void => {
    const event = new WheelEvent("wheel", { deltaY, deltaMode });
    input().wheel(new EventContext(event));
  };

  const press = (key: string): void => {
    const shortcut = shortcuts.find((candidate) => candidate.keys.includes(key));
    expect(shortcut, key).toBeDefined();
    shortcut?.fire(null, key);
  };

  it.each([140, 60, 20, 5])("the sky follows the pointer when dragged, FOV %i°", (fieldOfViewDeg) => {
    model.fieldOfViewDegProperty.value = fieldOfViewDeg;
    model.lookToward(180, 40);
    skyNode.updateDirty();

    const dragPx = new Vector2(24, 15);
    const start = BOUNDS.center.timesScalar(VIEW_SCALE);
    drag(start, start.plus(dragPx.timesScalar(VIEW_SCALE)));

    // The direction that was under the pointer is still under it.
    const after = new SkyProjection({
      bounds: BOUNDS,
      lookAzimuthDeg: model.lookAzimuthDegProperty.value,
      lookAltitudeDeg: model.lookAltitudeDegProperty.value,
      fieldOfViewDeg,
    }).project(40, 180);
    expect(after?.distance(BOUNDS.center.plus(dragPx))).toBeLessThan(2);
  });

  it("zooms by scroll distance, not by event count", () => {
    const start = 100;
    input().mouseMove(BOUNDS.center, new EventContext(new MouseEvent("mousemove")));
    model.fieldOfViewDegProperty.value = start;
    for (let i = 0; i < WHEEL_NOTCH_PX; i++) {
      wheel(-1);
    }
    expect(model.fieldOfViewDegProperty.value).toBeCloseTo(start / FOV_ZOOM_STEP_FACTOR, 6);

    model.fieldOfViewDegProperty.value = start;
    wheel(-WHEEL_NOTCH_PX);
    expect(model.fieldOfViewDegProperty.value).toBeCloseTo(start / FOV_ZOOM_STEP_FACTOR, 6);

    // Three lines (one notch in Firefox) match one notch in pixels.
    model.fieldOfViewDegProperty.value = start;
    wheel(-3, 1);
    expect(model.fieldOfViewDegProperty.value).toBeCloseTo(start / FOV_ZOOM_STEP_FACTOR, 6);
    expect(model.fieldOfViewDegProperty.value).toBeGreaterThan(FIELD_OF_VIEW_RANGE.min);
  });

  it("announces the result of rate, zoom, look, day-step and display shortcuts", () => {
    const cases: [string, RegExp][] = [
      ["l", /^Time runs forward at 3 times normal speed\.$/],
      ["k", /^Time runs forward at 1 times normal speed\.$/],
      ["j", /^Time runs backward at 1 times normal speed\.$/],
      ["minus", /^Field of view 161\.0 degrees\.$/],
      ["shift+n", /^Looking toward azimuth 0 degrees, altitude 30 degrees\.$/],
      ["shift+minus", /^Date and time 2024-06-20 18:03 UTC\.$/],
      ["a", /^Show atmosphere: on\.$/],
      ["g", /^Show horizon: off\.$/],
      ["q", /^Show cardinals: off\.$/],
      ["z", /^Show alt\/az grid: off\.$/],
      ["e", /^Show RA\/Dec grid: on\.$/],
      ["m", /^Show meridian: off\.$/],
    ];
    for (const [key, expected] of cases) {
      press(key);
      expect(responses.at(-1)).toMatch(expected);
    }
  });

  it("measures between selections with D and announces each step", () => {
    press("d");
    expect(responses.at(-1)).toContain("Select a star or planet first");
    model.selectedObjectProperty.value = { kind: "star", id: "dubhe", raHours: 11.0621, decDeg: 61.751, mag: 1.79 };
    press("d");
    expect(responses.at(-1)).toContain("First measurement point set");
    model.selectedObjectProperty.value = { kind: "star", id: "merak", raHours: 11.0307, decDeg: 56.3824, mag: 2.37 };
    press("d");
    expect(responses.at(-1)).toBe("Angular separation 5.4 degrees.");
  });
});
