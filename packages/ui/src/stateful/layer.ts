import type { Positioning } from "effect/ui/kit";

import { catalogStyles } from "../catalog.styles";
import { statefulStyles } from "../stateful.styles";
import { sxProps } from "../sx";

export type PositionerOptions = Positioning.PositionerOptions;
export type AnchorConfig = Positioning.PositionerOptions;
export type Side = Positioning.Side;
export type Align = Positioning.Align;
export type Placement = Positioning.Placement;

export const anchor = (config: PositionerOptions = {}): PositionerOptions => ({
  ...config,
  side: config.side ?? "bottom",
  align: config.align ?? "start",
  sideOffset: config.sideOffset ?? 6,
  collisionPadding: config.collisionPadding ?? 8,
});

export const classNames = {
  root: sxProps(statefulStyles.layerRoot).className ?? "",
  panel: sxProps(statefulStyles.layerPanel, statefulStyles.transition).className ?? "",
  backdrop: sxProps(statefulStyles.layerBackdrop).className ?? "",
  arrow: sxProps(statefulStyles.layerArrow).className ?? "",
  trigger: sxProps(catalogStyles.toggle, catalogStyles.focusable).className ?? "",
} as const;

export const placement = (side: Side, align?: Align): PositionerOptions =>
  anchor({
    side,
    ...(align === undefined ? {} : { align }),
  });
