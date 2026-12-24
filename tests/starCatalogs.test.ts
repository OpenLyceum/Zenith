/**
 * starCatalogs.test.ts
 *
 * Checks the bright catalog against the Hipparcos-based deep catalog, so a star
 * listed far brighter than it normally looks (a variable at its peak) is caught.
 */

import { describe, expect, it } from "vitest";
import { angularSeparationDeg } from "../src/common/sky/SkyCoordinates.js";
import {
  BRIGHT_STAR_COUNT,
  BRIGHT_STAR_DEC_DEG,
  BRIGHT_STAR_MAG,
  BRIGHT_STAR_RA_HOURS,
} from "../src/zenith-screen/model/BrightStarCatalog.js";
import { getDeepStarData } from "../src/zenith-screen/model/DeepStarCatalog.js";

/** Both catalogs round positions, and a few close pairs are listed at slightly different points. */
const MATCH_RADIUS_DEG = 0.1;

/** A listed star may be this much brighter than its Hipparcos counterpart. */
const MAX_BRIGHTER_MAG = 1;

/** Real naked-eye double stars with no usable Hipparcos entry: [RA hours, Dec degrees]. */
const KNOWN_ABSENT: readonly (readonly [number, number])[] = [
  [11.303, 31.53], // Xi Ursae Majoris A and B
  [16.073, -11.37], // Xi Scorpii A and B
];

describe("star catalogs", () => {
  it("lists no bright star that the Hipparcos catalog shows as much fainter or lacks", () => {
    const { data, count } = getDeepStarData();
    const unmatched: string[] = [];
    for (let i = 0; i < BRIGHT_STAR_COUNT; i++) {
      const ra = BRIGHT_STAR_RA_HOURS[i] as number;
      const dec = BRIGHT_STAR_DEC_DEG[i] as number;
      const mag = BRIGHT_STAR_MAG[i] as number;
      if (KNOWN_ABSENT.some(([knownRa, knownDec]) => knownRa === ra && knownDec === dec)) {
        continue;
      }
      let matched = false;
      for (let j = 0; j < count && !matched; j++) {
        const deepDec = data[j * 3 + 1] as number;
        matched =
          Math.abs(deepDec - dec) < MATCH_RADIUS_DEG &&
          (data[j * 3 + 2] as number) <= mag + MAX_BRIGHTER_MAG &&
          angularSeparationDeg(ra, dec, data[j * 3] as number, deepDec) < MATCH_RADIUS_DEG;
      }
      if (!matched) {
        unmatched.push(`RA ${ra} h, Dec ${dec}°, mag ${mag}`);
      }
    }
    expect(unmatched).toEqual([]);
  });

  it("keeps the three bright-catalog arrays the same length", () => {
    expect(BRIGHT_STAR_RA_HOURS.length).toBe(BRIGHT_STAR_COUNT);
    expect(BRIGHT_STAR_DEC_DEG.length).toBe(BRIGHT_STAR_COUNT);
    expect(BRIGHT_STAR_MAG.length).toBe(BRIGHT_STAR_COUNT);
  });
});
