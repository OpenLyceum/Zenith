/**
 * ZenithScreenSummaryContent.ts
 *
 * Accessible screen summary with a live current-details paragraph over
 * observer location, date and time, look direction, field of view, playback, and
 * the selected object.
 */
import { DerivedProperty, DynamicProperty, PatternStringProperty, type TReadOnlyProperty } from "scenerystack/axon";
import { toFixed } from "scenerystack/dot";
import { ScreenSummaryContent } from "scenerystack/sim";
import { formatAzimuth, formatDeg, formatHours } from "../../common/format.js";
import { formatCivilTimeUtc } from "../../common/sky/civilDateTime.js";
import { StringManager } from "../../i18n/StringManager.js";
import type { ZenithModel } from "../model/ZenithModel.js";
import { describeTimeRate } from "./accessibleResponses.js";
import { objectNameProperty } from "./skyObjectNames.js";

export class ZenithScreenSummaryContent extends ScreenSummaryContent {
  private readonly disposeProperties: () => void;

  public constructor(model: ZenithModel) {
    const a11y = StringManager.getInstance().getPlanetariumA11yStrings();

    const playStateProperty = new DerivedProperty(
      [model.timer.isPlayingProperty, a11y.playStatePlayingStringProperty, a11y.playStatePausedStringProperty],
      (isPlaying, playing, paused) => (isPlaying ? playing : paused),
    );

    const rateProperty = new DerivedProperty(
      [model.timeRateProperty, a11y.timeRateForwardStringProperty, a11y.timeRateBackwardStringProperty],
      describeTimeRate,
    );
    const selectedSourceProperty = new DerivedProperty([model.selectedObjectProperty], (selected) =>
      objectNameProperty(selected, a11y.nothingSelectedStringProperty),
    );
    const selectedProperty: TReadOnlyProperty<string> = new DynamicProperty(selectedSourceProperty);

    const currentDetails = new PatternStringProperty(
      a11y.currentDetailsStringProperty,
      {
        latitude: model.latitudeProperty,
        longitude: model.longitudeProperty,
        time: model.civilTimeMsProperty,
        lst: model.localSiderealTimeHoursProperty,
        azimuth: model.lookAzimuthDegProperty,
        altitude: model.lookAltitudeDegProperty,
        fov: model.fieldOfViewDegProperty,
        playState: playStateProperty,
        rate: rateProperty,
        selected: selectedProperty,
      },
      {
        maps: {
          latitude: formatDeg,
          longitude: formatDeg,
          time: formatCivilTimeUtc,
          lst: (hours) => formatHours(hours, 1),
          azimuth: (deg) => formatAzimuth(deg, 0),
          altitude: (deg) => toFixed(deg, 0),
          fov: (deg) => toFixed(deg, 0),
        },
      },
    );

    super({
      playAreaContent: a11y.screenSummary.playAreaStringProperty,
      controlAreaContent: a11y.screenSummary.controlAreaStringProperty,
      currentDetailsContent: currentDetails,
      interactionHintContent: a11y.screenSummary.interactionHintStringProperty,
    });

    this.disposeProperties = () => {
      currentDetails.dispose();
      playStateProperty.dispose();
      rateProperty.dispose();
      selectedProperty.dispose();
      selectedSourceProperty.dispose();
    };
  }

  public override dispose(): void {
    if (this.isDisposed) {
      return;
    }
    const children = this.children;
    super.dispose();
    for (const child of children) {
      child.disposeSubtree();
    }
    this.disposeProperties();
  }
}
