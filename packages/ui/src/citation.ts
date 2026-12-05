import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { applySlot, type Children, type StyledConfig, type WithSlotProps } from "./catalog.shared";
import { citationStyles } from "./citation.styles";
import type * as Layer from "./stateful/layer";
import * as Popover from "./stateful/popover";
import * as Tooltip from "./stateful/tooltip";
import { applySx } from "./sx";

export type Slot = Tooltip.Slot;

export type ViewConfig<Message, R = never> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    key?: string;
    open: boolean;
    label: string | number;
    preview: string | Children<Message, R>;
    ariaLabel?: string;
    variant?: "superscript" | "chip";
    delay?: number;
    closeDelay?: number;
    onActivate: Message;
    onOpen?: () => Message | undefined;
    onClose?: () => Message | undefined;
    anchor?: Layer.PositionerOptions;
  }>;

/** Citation marker with a hover/focus preview backed by `Stateful.Tooltip`. */
export const view = <Message, R = never>(
  config: ViewConfig<Message, R>,
  h: Html.H<Message>,
): View.Content<Message, R> => {
  const { ariaLabel, label, preview, variant, onActivate, ...rest } = config;
  return Tooltip.view(
    {
      ...rest,
      describesTrigger: true,
      trigger: [String(label)],
      label: preview,
      renderTrigger: (triggerPart, children, h) =>
        triggerPart(h.button)
          .attr("type", "button")
          .attr("aria-label", ariaLabel ?? `Open citation ${label}`)
          .attr("data-citation", String(label))
          .on("click", onActivate)
          .pipe(
            applySlot(
              config.slotProps?.trigger,
              citationStyles.marker,
              variant === "chip" ? citationStyles.chip : citationStyles.superscript,
            ),
          )
          .children(...children),
    },
    h,
  );
};

export type PopoverConfig<Message, R = never> = StyledConfig<Message> &
  WithSlotProps<Message, Popover.Slot> &
  Readonly<{
    key?: string;
    open: boolean;
    label: string | number;
    preview: Children<Message, R>;
    ariaLabel?: string;
    variant?: "superscript" | "chip";
    onActivate: Message;
    activateLabel?: string;
    onOpen?: (triggerId: string | null, reason: Popover.OpenReason) => Message | undefined;
    onClose?: (reason: Popover.DismissReason) => Message | undefined;
    anchor?: Layer.PositionerOptions;
  }>;

/** Interactive preview backed by `Stateful.Popover`; activation is a separate source button. */
export const popoverView = <Message, R = never>(
  config: PopoverConfig<Message, R>,
  h: Html.H<Message>,
): View.Content<Message, R> => {
  const { label, preview, ariaLabel, variant, onActivate, activateLabel, ...rest } = config;
  return Popover.view(
    {
      ...rest,
      trigger: [String(label)],
      ariaLabel: ariaLabel ?? `Citation ${label}`,
      slotProps: {
        ...config.slotProps,
        trigger: {
          ...config.slotProps?.trigger,
          attrs: {
            "data-citation": String(label),
            ...config.slotProps?.trigger?.attrs,
          },
          sx: [
            citationStyles.marker,
            variant === "chip" ? citationStyles.chip : citationStyles.superscript,
            config.slotProps?.trigger?.sx,
          ],
        },
      },
      content: [
        ...preview,
        h.button
          .attr("type", "button")
          .on("click", onActivate)
          .pipe(applySx(citationStyles.marker))
          .children(activateLabel ?? "Open source"),
      ],
    },
    h,
  );
};
