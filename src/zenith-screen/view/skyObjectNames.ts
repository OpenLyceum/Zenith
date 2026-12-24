/** Live localized names for the fixed stars and constellation figure catalog. */
import type { TReadOnlyProperty } from "scenerystack/axon";
import { bodyNameProperty } from "../../common/bodyName.js";
import { StringManager } from "../../i18n/StringManager.js";
import type { ConstellationId } from "../model/ConstellationLines.js";
import type { NamedStarId } from "../model/NamedBrightStars.js";
import type { SelectedSkyObject } from "../model/SelectedSkyObject.js";

export function starNameProperty(id: NamedStarId): TReadOnlyProperty<string> {
  return StringManager.getInstance().getStarStrings()[`${id}StringProperty`];
}

/**
 * The localized name Property of the selection (or the empty-selection label).
 * Readouts follow this Property itself, so a language change updates the name
 * whatever order the string Properties change in.
 */
export function objectNameProperty(
  selected: SelectedSkyObject | null,
  noneLabelProperty: TReadOnlyProperty<string>,
): TReadOnlyProperty<string> {
  if (!selected) {
    return noneLabelProperty;
  }
  return selected.kind === "star" ? starNameProperty(selected.id) : bodyNameProperty(selected.id);
}

export function constellationNameProperty(id: ConstellationId): TReadOnlyProperty<string> {
  return StringManager.getInstance().getConstellationStrings()[`${id}StringProperty`];
}
