import type { Component, View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Tooltip as KitTooltip } from "effect/ui/kit";

import {
  applyRoot,
  applySlot,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "../catalog.shared";
import { catalogStyles } from "../catalog.styles";
import { statefulStyles as styles } from "../stateful.styles";
import * as Layer from "./layer";

export { Tooltip as Headless, TooltipProvider } from "effect/ui/kit";
export type {
  TooltipAlign as Align,
  TooltipEvents as Events,
  TooltipProps as Props,
  TooltipProviderProps as ProviderProps,
  TooltipSide as Side,
} from "effect/ui/kit";

export type Parts = Component.Headless.Parts<typeof KitTooltip>;
export type Slot = "root" | "trigger" | "panel" | "arrow";

export type ViewConfig<Message, R = never> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    key?: string;
    open: boolean;
    trigger: Children<Message, R>;
    label: string | Children<Message, R>;
    ariaLabel?: string;
    isDisabled?: boolean;
    delay?: number;
    closeDelay?: number;
    closeOnClick?: boolean;
    disableHoverablePopup?: boolean;
    describesTrigger?: boolean;
    showArrow?: boolean;
    anchor?: Layer.PositionerOptions;
    /** Replace the default trigger button while retaining the headless tooltip trigger part. */
    renderTrigger?: (
      triggerPart: Parts["trigger"],
      children: Children<Message, R>,
      h: Html.H<Message>,
    ) => View.Content<Message, R>;
    onOpen?: () => Message | undefined;
    onClose?: () => Message | undefined;
  }>;

/** Styled tooltip backed by `effect/ui/kit`'s headless `Tooltip`. */
export const view = <Message, R = never>(
  h: Html.H<Message>,
  config: ViewConfig<Message, R>,
): View.Content<Message, R> => {
  const position = Layer.anchor({ side: "top", align: "center", sideOffset: 6, ...config.anchor });
  return KitTooltip(h, {
    ...(config.key === undefined ? {} : { key: config.key }),
    props: {
      ...position,
      open: config.open,
      ...(config.isDisabled === undefined ? {} : { disabled: config.isDisabled }),
      ...(config.delay === undefined ? {} : { delay: config.delay }),
      ...(config.closeDelay === undefined ? {} : { closeDelay: config.closeDelay }),
      ...(config.closeOnClick === undefined ? {} : { closeOnClick: config.closeOnClick }),
      ...(config.disableHoverablePopup === undefined
        ? {}
        : { disableHoverablePopup: config.disableHoverablePopup }),
      ...(config.describesTrigger === undefined
        ? {}
        : { describesTrigger: config.describesTrigger }),
    },
    onEmit: {
      RequestedOpen: () => config.onOpen?.(),
      RequestedClose: () => config.onClose?.(),
    },
    view: (parts) => {
      const triggerEl =
        config.renderTrigger === undefined
          ? parts
              .trigger(h.button)
              .pipe(
                applySlot(config.slotProps?.trigger, catalogStyles.toggle, catalogStyles.focusable),
              )
              .children(...config.trigger)
          : config.renderTrigger(parts.trigger, config.trigger, h);

      let popup = parts
        .popup(h.div)
        .pipe(applySlot(config.slotProps?.panel, catalogStyles.tooltip, styles.tooltipPanel));
      if (config.ariaLabel !== undefined) {
        popup = popup.attr("aria-label", config.ariaLabel);
      }

      return h.span
        .pipe(applyRoot(config, styles.layerRoot))
        .children(
          triggerEl,
          parts
            .positioner(h.div)
            .children(
              popup.children(
                ...(typeof config.label === "string" ? [config.label] : config.label),
                ...(config.showArrow === true
                  ? [parts.arrow(h.div).pipe(applySlot(config.slotProps?.arrow, styles.layerArrow))]
                  : []),
              ),
            ),
        );
    },
  });
};
