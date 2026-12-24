/**
 * accessibleResponses.ts
 *
 * Screen-reader wording shared by more than one view: the measure tool (hotkey,
 * Shift-click and button) and the playback rate (shortcuts and screen summary).
 */

import { StringUtils } from "scenerystack/phetcommon";
import type { Node } from "scenerystack/scenery";
import { formatDeg } from "../../common/format.js";
import { StringManager } from "../../i18n/StringManager.js";
import type { ZenithModel } from "../model/ZenithModel.js";

/** Announces the current measure-tool state to assistive tech. */
export const announceMeasurement = (target: Node, model: ZenithModel): void => {
  const a11y = StringManager.getInstance().getPlanetariumA11yStrings();
  const separation = model.measureSeparationDegProperty.value;
  if (separation !== null) {
    target.addAccessibleResponse(
      StringUtils.fillIn(a11y.measureResultStringProperty.value, { deg: formatDeg(separation) }),
    );
  } else if (model.measureStartProperty.value) {
    target.addAccessibleResponse(a11y.measureFirstPointStringProperty);
  } else {
    target.addAccessibleResponse(a11y.measureClearedStringProperty);
  }
};

/** Places a measure endpoint on the selection and announces the result, or says that nothing is selected. */
export const measureFromSelection = (target: Node, model: ZenithModel): void => {
  if (model.measureFromSelection()) {
    announceMeasurement(target, model);
  } else {
    target.addAccessibleResponse(
      StringManager.getInstance().getPlanetariumA11yStrings().measureNoSelectionStringProperty,
    );
  }
};

/** Signed playback rate in words, e.g. "backward at 30 times normal speed". */
export const describeTimeRate = (rate: number, forwardPattern: string, backwardPattern: string): string =>
  StringUtils.fillIn(rate < 0 ? backwardPattern : forwardPattern, { rate: Math.abs(rate) });
