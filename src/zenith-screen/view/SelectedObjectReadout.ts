/**
 * SelectedObjectReadout.ts
 *
 * Compact control-panel readout for the currently selected named star or planet:
 * name, type, constellation, magnitude, equatorial + horizontal coordinates,
 * solar elongation (planets), and rise / set / transit times. Each visible line
 * also has an accessible paragraph, so screen readers get the same facts. The
 * track checkbox and the measure button act on the selection.
 */

import {
  DerivedProperty,
  DynamicProperty,
  PatternStringProperty,
  StringProperty,
  type TReadOnlyProperty,
} from "scenerystack/axon";
import { Node, Text, VBox } from "scenerystack/scenery";
import { PhetFont } from "scenerystack/scenery-phet";
import { Checkbox, RectangularPushButton } from "scenerystack/sun";
import { formatAzimuth, formatDeg, formatDuration, formatHours, formatMag } from "../../common/format.js";
import { nextBodyEvents } from "../../common/sky/BodyEvents.js";
import { formatLocalSolarTime } from "../../common/sky/civilDateTime.js";
import {
  bodyElongation,
  constellationAt,
  type ElongationState,
  type PlanetBodyId,
} from "../../common/sky/PlanetEphemeris.js";
import { rotateEquatorial } from "../../common/sky/Precession.js";
import { equatorialToHorizontal, riseSetInfo, solarHoursUntilLst } from "../../common/sky/SkyCoordinates.js";
import { FLAT_RECTANGULAR_BUTTON_OPTIONS, LIGHT_SURFACE_TEXT_FILL } from "../../common/ZenithButtonOptions.js";
import { ZENITH_CHECKBOX_OPTIONS } from "../../common/ZenithControlOptions.js";
import { StringManager } from "../../i18n/StringManager.js";
import ZenithColors from "../../ZenithColors.js";
import { CONTROL_FONT_SIZE, CONTROL_PANEL_WIDTH, SIDEREAL_HOURS_PER_SOLAR_HOUR } from "../../ZenithConstants.js";
import type { SelectedSkyObject } from "../model/SelectedSkyObject.js";
import type { ZenithModel } from "../model/ZenithModel.js";
import { measureFromSelection } from "./accessibleResponses.js";
import { objectNameProperty } from "./skyObjectNames.js";

const MS_PER_HOUR = 3600 * 1000;
const MS_PER_MINUTE = 60 * 1000;

type SelectionCoords = {
  kind: "star" | "planet" | "none";
  mag: number;
  raHours: number;
  decDeg: number;
  altDeg: number;
  azDeg: number;
};

const buildCoords = (
  model: ZenithModel,
  selected: SelectedSkyObject | null,
  lat: number,
  lst: number,
): SelectionCoords => {
  if (!selected) {
    return { kind: "none", mag: 0, raHours: 0, decDeg: 0, altDeg: 0, azDeg: 0 };
  }
  const eq = model.equatorialOfSelected(selected);
  if (!eq) {
    return { kind: "none", mag: 0, raHours: 0, decDeg: 0, altDeg: 0, azDeg: 0 };
  }
  const { altDeg, azDeg } = equatorialToHorizontal(eq.raHours, eq.decDeg, lat, lst);
  return {
    kind: selected.kind,
    mag: eq.mag,
    raHours: eq.raHours,
    decDeg: eq.decDeg,
    altDeg,
    azDeg,
  };
};

type Visibility = {
  /**
   * "circumpolar" / "neverRises" hold for good and apply to stars; the Sun, Moon
   * and planets move, so theirs are "staysUp" / "staysDown" for the next day.
   */
  kind: "none" | "risesSets" | "circumpolar" | "neverRises" | "staysUp" | "staysDown";
  /** Near the limit of visibility a moving body may only rise or only set in the next day. */
  hasRise: boolean;
  hasSet: boolean;
  riseInHours: number;
  riseAzDeg: number;
  riseClock: string;
  setInHours: number;
  setAzDeg: number;
  setClock: string;
  transitInHours: number;
  transitAltDeg: number;
  transitClock: string;
};

const NO_VISIBILITY: Visibility = {
  kind: "none",
  hasRise: false,
  hasSet: false,
  riseInHours: 0,
  riseAzDeg: 0,
  riseClock: "—",
  setInHours: 0,
  setAzDeg: 0,
  setClock: "—",
  transitInHours: 0,
  transitAltDeg: 0,
  transitClock: "—",
};

/**
 * When each event next happens for the selected object, relative to the current
 * LST, plus the observer's local-solar clock time of that event.
 */
const buildVisibility = (
  model: ZenithModel,
  selected: SelectedSkyObject | null,
  lat: number,
  lst: number,
  civilTimeMs: number,
  longitudeDeg: number,
): Visibility => {
  if (!selected) {
    return NO_VISIBILITY;
  }
  const eq = model.equatorialOfSelected(selected);
  if (!eq) {
    return NO_VISIBILITY;
  }
  // Local-solar clock time of an event `hoursUntil` solar hours from now.
  const clockAt = (hoursUntil: number): string =>
    formatLocalSolarTime(civilTimeMs + hoursUntil * MS_PER_HOUR, longitudeDeg);

  if (selected.kind === "planet") {
    const events = nextBodyEvents(selected.id, civilTimeMs, lat, longitudeDeg);
    if (events.band === "neverRises") {
      return { ...NO_VISIBILITY, kind: "staysDown" };
    }
    const transit = events.transit;
    const transitInHours = transit ? (transit.timeMs - civilTimeMs) / MS_PER_HOUR : 0;
    if (events.band === "circumpolar") {
      return {
        ...NO_VISIBILITY,
        kind: "staysUp",
        transitInHours,
        transitAltDeg: transit?.altitudeDeg ?? 0,
        transitClock: clockAt(transitInHours),
      };
    }
    const riseInHours = events.rise ? (events.rise.timeMs - civilTimeMs) / MS_PER_HOUR : 0;
    const setInHours = events.set ? (events.set.timeMs - civilTimeMs) / MS_PER_HOUR : 0;
    return {
      kind: "risesSets",
      hasRise: events.rise !== null,
      hasSet: events.set !== null,
      riseInHours,
      riseAzDeg: events.rise?.azimuthDeg ?? 0,
      riseClock: clockAt(riseInHours),
      setInHours,
      setAzDeg: events.set?.azimuthDeg ?? 0,
      setClock: clockAt(setInHours),
      transitInHours,
      transitAltDeg: transit?.altitudeDeg ?? 0,
      transitClock: clockAt(transitInHours),
    };
  }

  const info = riseSetInfo(eq.raHours, eq.decDeg, lat);
  const transitInHours = solarHoursUntilLst(lst, info.transitLstHours, SIDEREAL_HOURS_PER_SOLAR_HOUR);
  if (info.band === "neverRises") {
    return { ...NO_VISIBILITY, kind: "neverRises" };
  }
  if (info.band === "circumpolar" || info.riseLstHours === null || info.setLstHours === null) {
    return {
      ...NO_VISIBILITY,
      kind: "circumpolar",
      transitInHours,
      transitAltDeg: info.transitAltitudeDeg,
      transitClock: clockAt(transitInHours),
    };
  }
  const riseInHours = solarHoursUntilLst(lst, info.riseLstHours, SIDEREAL_HOURS_PER_SOLAR_HOUR);
  const setInHours = solarHoursUntilLst(lst, info.setLstHours, SIDEREAL_HOURS_PER_SOLAR_HOUR);
  return {
    kind: "risesSets",
    hasRise: true,
    hasSet: true,
    riseInHours,
    riseAzDeg: info.riseAzimuthDeg ?? 0,
    riseClock: clockAt(riseInHours),
    setInHours,
    setAzDeg: info.setAzimuthDeg ?? 0,
    setClock: clockAt(setInHours),
    transitInHours,
    transitAltDeg: info.transitAltitudeDeg,
    transitClock: clockAt(transitInHours),
  };
};

export class SelectedObjectReadout extends Node {
  /**
   * Teardown steps for the axon graph this node builds, in the order they must
   * run: internal links first, then the Text/Checkbox subtree, then the pattern
   * Properties they read, then the DerivedProperties those patterns depend on.
   * `DerivedProperty.dispose()` throws while it still has listeners, so the order
   * matters — each stage releases the subscribers of the next.
   */
  private readonly disposers: (() => void)[] = [];

  public constructor(model: ZenithModel) {
    super();

    const stringManager = StringManager.getInstance();
    const controls = stringManager.getControlStrings();
    const a11y = stringManager.getPlanetariumA11yStrings();
    const labelFont = new PhetFont(CONTROL_FONT_SIZE);
    const maxWidth = CONTROL_PANEL_WIDTH - 40;

    const nameSourceProperty = new DerivedProperty([model.selectedObjectProperty], (selected) =>
      objectNameProperty(selected, controls.selectedNoneStringProperty),
    );
    const nameProperty = new DynamicProperty(nameSourceProperty);

    // Depends on the snapshot alone (not also latitude / LST / civil time): it
    // carries all of them for one instant, so a time step recomputes this once.
    const coordsProperty = new DerivedProperty(
      [model.selectedObjectProperty, model.skySnapshotProperty],
      (selected, snapshot) => buildCoords(model, selected, snapshot.latitudeDeg, snapshot.localSiderealTimeHours),
    );

    const magProperty = new DerivedProperty([coordsProperty], (s) => (s.kind === "none" ? "—" : formatMag(s.mag)));
    const raProperty = new DerivedProperty([coordsProperty], (s) => (s.kind === "none" ? "—" : formatHours(s.raHours)));
    const decProperty = new DerivedProperty([coordsProperty], (s) => (s.kind === "none" ? "—" : formatDeg(s.decDeg)));
    const altProperty = new DerivedProperty([coordsProperty], (s) => (s.kind === "none" ? "—" : formatDeg(s.altDeg)));
    const azProperty = new DerivedProperty([coordsProperty], (s) => (s.kind === "none" ? "—" : formatAzimuth(s.azDeg)));

    // Type: the Sun is a star, the Moon its own kind, everything else a planet.
    const typeNameProperty = new DerivedProperty(
      [
        model.selectedObjectProperty,
        controls.typeStarStringProperty,
        controls.typePlanetStringProperty,
        controls.typeMoonStringProperty,
      ],
      (selected, starLabel, planetLabel, moonLabel) => {
        if (!selected) {
          return "";
        }
        if (selected.kind === "star" || selected.id === "sun") {
          return starLabel;
        }
        if (selected.id === "moon") {
          return moonLabel;
        }
        return planetLabel;
      },
    );

    // Constellation of the current position, localized via the `constellations`
    // string group. Planets drift between constellations as time advances, so
    // this re-resolves from the live equatorial coordinates.
    const constellations = new Map(Object.entries(stringManager.getConstellationStrings()));
    // All 88 astronomy-engine names map to a `constellations` key today; this
    // owned fallback (astronomy-engine's English name) covers any future gap
    // without allocating a new, never-disposed Property on every recompute.
    const constellationFallbackProperty = new StringProperty("");
    const constellationSourceProperty = new DerivedProperty([coordsProperty], (s): TReadOnlyProperty<string> => {
      if (s.kind === "none") {
        return controls.selectedNoneStringProperty; // hidden while unselected; harmless placeholder
      }
      const j2000 = rotateEquatorial(s.raHours, s.decDeg, model.precessionMatrix, true);
      const { key, name } = constellationAt(j2000.raHours, j2000.decDeg);
      const localized = constellations.get(`${key}StringProperty`);
      if (localized) {
        return localized;
      }
      constellationFallbackProperty.value = name;
      return constellationFallbackProperty;
    });
    const constellationNameProperty = new DynamicProperty(constellationSourceProperty);

    // Elongation from the Sun (planets only, not the Sun itself). East = evening
    // side of the Sun, West = morning side, in place of a signed angle.
    // Elongation drifts by well under 0.01° a minute (the Moon is fastest), so
    // the astronomy-engine call is memoized per body per civil minute instead of
    // re-run on every frame while the clock plays.
    let elongationMemo: { key: string; value: ElongationState | null } | null = null;
    const memoizedElongation = (bodyId: PlanetBodyId, civilMs: number): ElongationState | null => {
      const minute = Math.floor(civilMs / MS_PER_MINUTE);
      const key = `${bodyId}:${minute}`;
      if (elongationMemo?.key !== key) {
        elongationMemo = { key, value: bodyElongation(bodyId, minute * MS_PER_MINUTE) };
      }
      return elongationMemo.value;
    };
    const elongationProperty = new DerivedProperty(
      [
        model.selectedObjectProperty,
        model.skySnapshotProperty,
        controls.elongationEastStringProperty,
        controls.elongationWestStringProperty,
      ],
      (selected, snapshot, eastLabel, westLabel) => {
        if (selected?.kind !== "planet") {
          return null;
        }
        const elong = memoizedElongation(selected.id, snapshot.civilTimeMs);
        if (!elong) {
          return null;
        }
        return { deg: formatDeg(elong.elongationDeg), dir: elong.direction === "east" ? eastLabel : westLabel };
      },
    );
    const elongDegProperty = new DerivedProperty([elongationProperty], (e) => (e ? e.deg : "—"));
    const elongDirProperty = new DerivedProperty([elongationProperty], (e) => (e ? e.dir : ""));

    // Pattern Properties are hoisted (rather than built inline in each Text) so
    // dispose() can release them after the Texts that read them are torn down.
    const patterns: { dispose: () => void }[] = [];
    const pattern = <T extends { dispose: () => void }>(property: T): T => {
      patterns.push(property);
      return property;
    };

    const nameText = new Text(
      pattern(new PatternStringProperty(controls.selectedObjectStringProperty, { name: nameProperty })),
      {
        font: labelFont,
        fill: ZenithColors.accentColorProperty,
        maxWidth,
        // One spoken sentence covers the name, magnitude and both coordinate lines.
        accessibleParagraph: pattern(
          new PatternStringProperty(a11y.selectedAnnouncementStringProperty, {
            name: nameProperty,
            mag: magProperty,
            ra: raProperty,
            dec: decProperty,
            alt: altProperty,
            az: azProperty,
          }),
        ),
      },
    );
    const noneText = new Text(controls.selectedNoneStringProperty, {
      accessibleParagraph: controls.selectedNoneStringProperty,
      font: labelFont,
      fill: ZenithColors.textColorProperty,
      maxWidth,
    });
    const magText = new Text(
      pattern(new PatternStringProperty(controls.selectedMagStringProperty, { mag: magProperty })),
      {
        font: labelFont,
        fill: ZenithColors.textColorProperty,
        maxWidth,
      },
    );
    const eqText = new Text(
      pattern(
        new PatternStringProperty(controls.selectedEquatorialStringProperty, {
          ra: raProperty,
          dec: decProperty,
        }),
      ),
      { font: labelFont, fill: ZenithColors.textColorProperty, maxWidth },
    );
    const hzText = new Text(
      pattern(
        new PatternStringProperty(controls.selectedHorizontalStringProperty, {
          alt: altProperty,
          az: azProperty,
        }),
      ),
      { font: labelFont, fill: ZenithColors.textColorProperty, maxWidth },
    );
    // A line whose visible wording also reads well aloud.
    const spokenText = (stringProperty: TReadOnlyProperty<string>): Text =>
      new Text(stringProperty, {
        font: labelFont,
        fill: ZenithColors.textColorProperty,
        maxWidth,
        accessibleParagraph: stringProperty,
      });
    const typeText = spokenText(
      pattern(new PatternStringProperty(controls.selectedTypeStringProperty, { type: typeNameProperty })),
    );
    const constellationText = spokenText(
      pattern(
        new PatternStringProperty(controls.selectedConstellationStringProperty, {
          constellation: constellationNameProperty,
        }),
      ),
    );
    const elongationText = spokenText(
      pattern(
        new PatternStringProperty(controls.selectedElongationStringProperty, {
          deg: elongDegProperty,
          dir: elongDirProperty,
        }),
      ),
    );

    // ── Rise / set / transit (event times relative to now, at the sidereal rate) ──
    const visibilityProperty = new DerivedProperty(
      [model.selectedObjectProperty, model.skySnapshotProperty],
      (selected, snapshot) =>
        buildVisibility(
          model,
          selected,
          snapshot.latitudeDeg,
          snapshot.localSiderealTimeHours,
          snapshot.civilTimeMs,
          snapshot.longitudeDeg,
        ),
    );

    const durationDependencies = [
      visibilityProperty,
      controls.durationHourStringProperty,
      controls.durationMinuteStringProperty,
    ] as const;
    const riseTimeProperty = new DerivedProperty(durationDependencies, (v, hour, minute) =>
      formatDuration(v.riseInHours, hour, minute),
    );
    const riseAzProperty = new DerivedProperty([visibilityProperty], (v) => formatAzimuth(v.riseAzDeg));
    const riseClockProperty = new DerivedProperty([visibilityProperty], (v) => v.riseClock);
    const setTimeProperty = new DerivedProperty(durationDependencies, (v, hour, minute) =>
      formatDuration(v.setInHours, hour, minute),
    );
    const setAzProperty = new DerivedProperty([visibilityProperty], (v) => formatAzimuth(v.setAzDeg));
    const setClockProperty = new DerivedProperty([visibilityProperty], (v) => v.setClock);
    const transitTimeProperty = new DerivedProperty(durationDependencies, (v, hour, minute) =>
      formatDuration(v.transitInHours, hour, minute),
    );
    const transitAltProperty = new DerivedProperty([visibilityProperty], (v) => formatDeg(v.transitAltDeg));
    const transitClockProperty = new DerivedProperty([visibilityProperty], (v) => v.transitClock);

    // The visible lines abbreviate ("az", a bare clock time); the spoken ones do not.
    const eventText = <Values extends Record<string, TReadOnlyProperty<string>>>(
      visiblePatternProperty: TReadOnlyProperty<string>,
      spokenPatternProperty: TReadOnlyProperty<string>,
      values: Values,
    ): Text =>
      new Text(pattern(new PatternStringProperty(visiblePatternProperty, values)), {
        font: labelFont,
        fill: ZenithColors.textColorProperty,
        maxWidth,
        accessibleParagraph: pattern(new PatternStringProperty(spokenPatternProperty, values)),
      });
    const riseText = eventText(controls.selectedRiseStringProperty, a11y.riseDescriptionStringProperty, {
      time: riseTimeProperty,
      clock: riseClockProperty,
      az: riseAzProperty,
    });
    const setText = eventText(controls.selectedSetStringProperty, a11y.setDescriptionStringProperty, {
      time: setTimeProperty,
      clock: setClockProperty,
      az: setAzProperty,
    });
    const transitText = eventText(controls.selectedTransitStringProperty, a11y.transitDescriptionStringProperty, {
      time: transitTimeProperty,
      clock: transitClockProperty,
      alt: transitAltProperty,
    });
    const circumpolarText = spokenText(controls.selectedCircumpolarStringProperty);
    const neverRisesText = spokenText(controls.selectedNeverRisesStringProperty);
    const staysUpText = spokenText(controls.selectedStaysUpStringProperty);
    const staysDownText = spokenText(controls.selectedStaysDownStringProperty);

    const onVisibility = (v: Visibility): void => {
      riseText.visible = v.hasRise;
      setText.visible = v.hasSet;
      transitText.visible = v.kind === "risesSets" || v.kind === "circumpolar" || v.kind === "staysUp";
      circumpolarText.visible = v.kind === "circumpolar";
      neverRisesText.visible = v.kind === "neverRises";
      staysUpText.visible = v.kind === "staysUp";
      staysDownText.visible = v.kind === "staysDown";
    };
    visibilityProperty.link(onVisibility);

    const onCoords = (coords: SelectionCoords): void => {
      const hasSelection = coords.kind !== "none";
      noneText.visible = !hasSelection;
      nameText.visible = hasSelection;
      typeText.visible = hasSelection;
      constellationText.visible = hasSelection;
      magText.visible = hasSelection;
      eqText.visible = hasSelection;
      hzText.visible = hasSelection;
    };
    coordsProperty.link(onCoords);

    // Elongation only applies to planets (and the Moon), never a bare star or the Sun.
    const onElongation = (elong: { deg: string; dir: string } | null): void => {
      elongationText.visible = elong !== null;
    };
    elongationProperty.link(onElongation);

    // ── Track toggle and measure button (enabled only when an object is selected) ──
    const hasSelectionProperty = new DerivedProperty([model.selectedObjectProperty], (s) => s !== null);
    const trackCheckbox = new Checkbox(
      model.trackSelectedObjectProperty,
      new Text(controls.trackSelectedStringProperty, {
        font: labelFont,
        fill: ZenithColors.textColorProperty,
        maxWidth,
      }),
      {
        ...ZENITH_CHECKBOX_OPTIONS,
        // Not owned by the Checkbox (EnabledComponent only disposes an
        // enabledProperty it created), so dispose() below releases it.
        enabledProperty: hasSelectionProperty,
        accessibleName: a11y.controls.trackSelectedStringProperty,
      },
    );
    const measureButton: RectangularPushButton = new RectangularPushButton({
      ...FLAT_RECTANGULAR_BUTTON_OPTIONS,
      content: new Text(controls.measureFromSelectionStringProperty, {
        font: labelFont,
        fill: LIGHT_SURFACE_TEXT_FILL,
        maxWidth,
      }),
      enabledProperty: hasSelectionProperty,
      accessibleName: controls.measureFromSelectionStringProperty,
      accessibleHelpText: a11y.controls.measureFromSelectionHelpStringProperty,
      listener: () => measureFromSelection(measureButton, model),
    });

    this.addChild(
      new VBox({
        spacing: 2,
        align: "left",
        children: [
          noneText,
          nameText,
          typeText,
          constellationText,
          magText,
          eqText,
          hzText,
          elongationText,
          transitText,
          riseText,
          setText,
          circumpolarText,
          neverRisesText,
          staysUpText,
          staysDownText,
          trackCheckbox,
          measureButton,
        ],
      }),
    );

    // ── Teardown, in dependency order ─────────────────────────────────────────
    // 1. Internal listeners on Properties we are about to dispose.
    this.disposers.push(() => {
      visibilityProperty.unlink(onVisibility);
      coordsProperty.unlink(onCoords);
      elongationProperty.unlink(onElongation);
    });
    // 2. Pattern Properties (their Text readers are disposed by dispose() first).
    this.disposers.push(() => {
      for (const patternProperty of patterns) {
        patternProperty.dispose();
      }
    });
    // 3. Derived Properties that fed those patterns, leaf-most first…
    this.disposers.push(() => {
      for (const property of [
        magProperty,
        raProperty,
        decProperty,
        altProperty,
        azProperty,
        typeNameProperty,
        constellationNameProperty,
        constellationSourceProperty,
        nameProperty,
        nameSourceProperty,
        elongDegProperty,
        elongDirProperty,
        riseTimeProperty,
        riseAzProperty,
        riseClockProperty,
        setTimeProperty,
        setAzProperty,
        setClockProperty,
        transitTimeProperty,
        transitAltProperty,
        transitClockProperty,
      ]) {
        property.dispose();
      }
    });
    // 4. …then the bases they derived from, and the standalone Properties.
    this.disposers.push(() => {
      coordsProperty.dispose();
      visibilityProperty.dispose();
      elongationProperty.dispose();
      hasSelectionProperty.dispose();
      constellationFallbackProperty.dispose();
    });
  }

  /**
   * Releases this panel's axon graph. `Node.dispose()` only detaches children, so
   * the readout's Texts, its pattern Properties, and the ~20 DerivedProperties
   * behind them would otherwise stay subscribed to the model and the shared
   * StringManager after the screen is torn down. Children are disposed between
   * stages 1 and 2 so no Text is still reading a pattern when it is released.
   * Idempotent — the disposer list is drained on the first call.
   */
  public override dispose(): void {
    const [detachListeners, disposePatterns, ...rest] = this.disposers.splice(0);
    detachListeners?.();

    const children = this.children;
    super.dispose();
    for (const child of children) {
      child.disposeSubtree();
    }

    disposePatterns?.();
    for (const disposeStage of rest) {
      disposeStage();
    }
  }
}
