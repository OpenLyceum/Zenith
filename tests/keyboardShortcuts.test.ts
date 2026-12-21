import { eventCodeToEnglishString, type OneKeyStroke } from "scenerystack/scenery";
import { describe, expect, it } from "vitest";
import ZenithHotkeyData from "../src/common/ZenithHotkeyData.js";

describe("Keyboard shortcut data", () => {
  it("display toggle hotkeys map to the expected single-letter keys", () => {
    expect(ZenithHotkeyData.TOGGLE_ATMOSPHERE.hasKeyStroke("a")).toBe(true);
    expect(ZenithHotkeyData.TOGGLE_HORIZON.hasKeyStroke("g")).toBe(true);
    expect(ZenithHotkeyData.TOGGLE_CARDINALS.hasKeyStroke("q")).toBe(true);
    expect(ZenithHotkeyData.TOGGLE_GRID.hasKeyStroke("z")).toBe(true);
    expect(ZenithHotkeyData.TOGGLE_EQUATORIAL_GRID.hasKeyStroke("e")).toBe(true);
    expect(ZenithHotkeyData.TOGGLE_MERIDIAN.hasKeyStroke("m")).toBe(true);
  });

  it("display toggle keys do not collide with each other", () => {
    const allKeys = [
      ...ZenithHotkeyData.TOGGLE_ATMOSPHERE.keyStringProperties,
      ...ZenithHotkeyData.TOGGLE_HORIZON.keyStringProperties,
      ...ZenithHotkeyData.TOGGLE_CARDINALS.keyStringProperties,
      ...ZenithHotkeyData.TOGGLE_GRID.keyStringProperties,
      ...ZenithHotkeyData.TOGGLE_EQUATORIAL_GRID.keyStringProperties,
      ...ZenithHotkeyData.TOGGLE_MERIDIAN.keyStringProperties,
    ].map((p) => p.value);
    expect(new Set(allKeys).size).toBe(allKeys.length);
  });

  it("toggle keys do not collide with quick-look or other single-letter keys", () => {
    const toggleKeys = ["a", "g", "q", "z", "e", "m"];
    const otherKeys = [
      ...ZenithHotkeyData.SELECT_NEXT.keyStringProperties,
      ...ZenithHotkeyData.SELECT_PREVIOUS.keyStringProperties,
      ...ZenithHotkeyData.TRACK_OBJECT.keyStringProperties,
      ...ZenithHotkeyData.TIME_SLOWER.keyStringProperties,
      ...ZenithHotkeyData.TIME_NORMAL.keyStringProperties,
      ...ZenithHotkeyData.TIME_FASTER.keyStringProperties,
    ].map((p) => p.value);
    for (const tk of toggleKeys) {
      expect(otherKeys).not.toContain(tk);
    }
  });

  // Scenery resolves a key code to the first English key that lists it, so the
  // main-row `+` (code `Equal`) arrives as `equals`, never `plus`.
  it("zoom in and day forward accept both the main-row and numpad + keys", () => {
    for (const code of ["Equal", "NumpadAdd"]) {
      const key = eventCodeToEnglishString(code);
      expect(key).not.toBeNull();
      expect(ZenithHotkeyData.ZOOM_IN.hasKeyStroke(key as OneKeyStroke)).toBe(true);
      expect(ZenithHotkeyData.TIME_DAY_FORWARD.hasKeyStroke(`shift+${key}` as OneKeyStroke)).toBe(true);
    }
  });

  it("zoom out and day backward accept both the main-row and numpad - keys", () => {
    for (const code of ["Minus", "NumpadSubtract"]) {
      const key = eventCodeToEnglishString(code);
      expect(key).not.toBeNull();
      expect(ZenithHotkeyData.ZOOM_OUT.hasKeyStroke(key as OneKeyStroke)).toBe(true);
      expect(ZenithHotkeyData.TIME_DAY_BACKWARD.hasKeyStroke(`shift+${key}` as OneKeyStroke)).toBe(true);
    }
  });
});
