import type { Component, View } from "effect/ui";
import type { Html } from "effect/ui/html";
import {
  Popover as KitPopover,
  type DialogModal,
  type PopoverDismissReason,
  type PopoverOpenReason,
} from "effect/ui/kit";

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

export { Popover as Headless, PopoverTrigger } from "effect/ui/kit";
export type {
  PopoverAlign as Align,
  PopoverDismissReason as DismissReason,
  PopoverEvents as Events,
  PopoverInstant as Instant,
  PopoverOpenReason as OpenReason,
  PopoverProps as Props,
  PopoverSide as Side,
  PopoverTriggerProps as TriggerProps,
} from "effect/ui/kit";

export type Parts = Component.Headless.Parts<typeof KitPopover>;
export type Slot = "root" | "trigger" | "backdrop" | "panel" | "arrow";

export type ViewConfig<Message, R = never> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    key?: string;
    open: boolean;
    trigger: Children<Message, R>;
    content: Children<Message, R>;
    ariaLabel?: string;
    isDisabled?: boolean;
    modal?: DialogModal;
    openOnHover?: boolean;
    delay?: number;
    closeDelay?: number;
    keepMounted?: boolean;
    initialFocus?: boolean;
    finalFocus?: boolean;
    id?: string;
    showArrow?: boolean;
    anchor?: Layer.PositionerOptions;
    onOpen?: (triggerId: string | null, reason: PopoverOpenReason) => Message | undefined;
    onClose?: (reason: PopoverDismissReason) => Message | undefined;
    onSettled?: (open: boolean) => Message | undefined;
  }>;

/** Styled popover backed by `effect/ui/kit`'s headless `Popover`. */
export const view = <Message, R = never>(
  h: Html.H<Message>,
  config: ViewConfig<Message, R>,
): View.Content<Message, R> => {
  const position = Layer.anchor({
    ...(config.showArrow === true ? { arrowPadding: 8 } : {}),
    ...config.anchor,
  });

  return KitPopover(h, {
    ...(config.key === undefined ? {} : { key: config.key }),
    props: {
      ...position,
      open: config.open,
      ...(config.modal === undefined ? {} : { modal: config.modal }),
      ...(config.keepMounted === undefined ? {} : { keepMounted: config.keepMounted }),
      ...(config.initialFocus === undefined ? {} : { initialFocus: config.initialFocus }),
      ...(config.finalFocus === undefined ? {} : { finalFocus: config.finalFocus }),
      ...(config.id === undefined ? {} : { id: config.id }),
    },
    onEmit: {
      RequestedOpen: ({ triggerId, reason }) => config.onOpen?.(triggerId, reason),
      RequestedClose: ({ reason }) => config.onClose?.(reason),
      Settled: ({ open }) => config.onSettled?.(open),
    },
    view: (parts) =>
      h.span.pipe(applyRoot(config, styles.layerRoot)).children(
        parts
          .trigger({
            element: h.button,
            ...(config.openOnHover === undefined ? {} : { openOnHover: config.openOnHover }),
            ...(config.delay === undefined ? {} : { delay: config.delay }),
            ...(config.closeDelay === undefined ? {} : { closeDelay: config.closeDelay }),
            ...(config.isDisabled === undefined ? {} : { disabled: config.isDisabled }),
          })
          .pipe(applySlot(config.slotProps?.trigger, catalogStyles.toggle, catalogStyles.focusable))
          .children(...config.trigger),
        parts.portal(h.div)?.children(
          parts.backdrop(h.div)?.pipe(applySlot(config.slotProps?.backdrop, styles.layerBackdrop)),
          parts.positioner(h.div).children(
            parts
              .popup(h.div)
              .attr("aria-label", config.ariaLabel ?? "Popover")
              .pipe(applySlot(config.slotProps?.panel, styles.layerPanel, styles.transition))
              .children(
                ...config.content,
                ...(config.showArrow === true
                  ? [parts.arrow(h.div).pipe(applySlot(config.slotProps?.arrow, styles.layerArrow))]
                  : []),
              ),
          ),
        ),
      ),
  });
};
