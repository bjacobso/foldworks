import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { catalogStyles as styles } from "./catalog.styles";
import {
  applyRoot,
  applySlot,
  applyStyled,
  type Children,
  type ElementModifier,
  type StyledConfig,
  type WithSlotProps,
} from "./catalog.shared";
import { denseStyles } from "./dense.styles";
import { appendInlineStyle, applySx } from "./sx";
import { tooltipMarker } from "./tokens.stylex.js";

type DialogConfig<Message> = StyledConfig<Message> &
  Readonly<{
    id: string;
    title: string;
    description?: string;
    children: Children<Message>;
    footer?: Children<Message>;
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => Message;
    initialFocusId?: string;
  }>;

const dialogView = <Message>(
  h: Html.H<Message>,
  config: DialogConfig<Message>,
  kind: "dialog" | "alertdialog" = "dialog",
  placement: "center" | "sheet" | "drawer" = "center",
): View.Content<Message> => {
  let root = h.dialog
    .pipe(applyStyled(config, styles.dialog))
    .id(config.id)
    .open(config.isOpen)
    .attr("role", kind)
    .attr("aria-modal", "true")
    .attr("aria-labelledby", `${config.id}-title`)
    .on("cancel", config.onOpenChange(false));

  if (config.description !== undefined) {
    root = root.attr("aria-describedby", `${config.id}-description`);
  }

  let overlay = h.div.pipe(applySx(styles.overlay));
  if (placement === "sheet") {
    overlay = appendInlineStyle(overlay, { justifyContent: "flex-end", padding: "0" });
  } else if (placement === "drawer") {
    overlay = appendInlineStyle(overlay, { alignItems: "flex-end", padding: "0" });
  }

  return root.children(
    overlay.children(
      h.button
        .pipe(applySx(styles.dialogBackdrop))
        .attr("type", "button")
        .attr("aria-label", `Close ${config.title}`)
        .on("click", config.onOpenChange(false)),
      h.section
        .pipe(
          applySx(
            styles.dialogPanel,
            placement === "sheet" && styles.sheetPanel,
            placement === "drawer" && styles.drawerPanel,
          ),
        )
        .children(
          h.header
            .pipe(applySx(styles.dialogHeader))
            .children(
              h.h2.id(`${config.id}-title`).pipe(applySx(styles.title)).children(config.title),
              ...(config.description === undefined
                ? []
                : [
                    h.p
                      .id(`${config.id}-description`)
                      .pipe(applySx(styles.description))
                      .children(config.description),
                  ]),
            ),
          ...config.children,
          ...(config.footer === undefined
            ? []
            : [h.footer.pipe(applySx(styles.dialogFooter)).children(...config.footer)]),
        ),
    ),
  );
};

/** @deprecated Use Stateful.Dialog for modal focus management and cleanup. */
const dialog = <Message>(
  h: Html.H<Message>,
  config: DialogConfig<Message>,
): View.Content<Message> => dialogView(h, config);

const alertDialog = <Message>(
  h: Html.H<Message>,
  config: DialogConfig<Message>,
): View.Content<Message> => dialogView(h, config, "alertdialog");

const sheet = <Message>(h: Html.H<Message>, config: DialogConfig<Message>): View.Content<Message> =>
  dialogView(h, config, "dialog", "sheet");

const drawer = <Message>(
  h: Html.H<Message>,
  config: DialogConfig<Message>,
): View.Content<Message> => dialogView(h, config, "dialog", "drawer");

type FloatingConfig<Message> = StyledConfig<Message> &
  Readonly<{
    id: string;
    trigger: Children<Message>;
    content: Children<Message>;
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => Message;
    ariaLabel?: string;
  }>;

const popover = <Message>(
  h: Html.H<Message>,
  config: FloatingConfig<Message>,
): View.Content<Message> => {
  let panel = h.div
    .pipe(applySx(styles.floating))
    .id(`${config.id}-content`)
    .attr("role", "dialog");
  if (config.ariaLabel !== undefined) {
    panel = panel.attr("aria-label", config.ariaLabel);
  }
  return h.div.pipe(applyStyled(config)).children(
    h.button
      .pipe(applySx(styles.toggle, styles.focusable))
      .attr("type", "button")
      .attr("aria-expanded", `${config.isOpen}`)
      .attr("aria-controls", `${config.id}-content`)
      .attr("aria-haspopup", "dialog")
      .on("click", config.onOpenChange(!config.isOpen))
      .children(...config.trigger),
    ...(config.isOpen ? [panel.children(...config.content)] : []),
  );
};

const hoverCard = <Message>(
  h: Html.H<Message>,
  config: FloatingConfig<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applyStyled(config))
    .on("pointerenter", config.onOpenChange(true))
    .on("pointerleave", config.onOpenChange(false))
    .children(
      h.span
        .attr("tabindex", "0")
        .attr("aria-describedby", `${config.id}-content`)
        .children(...config.trigger),
      ...(config.isOpen
        ? [
            h.div
              .pipe(applySx(styles.floating))
              .id(`${config.id}-content`)
              .attr("role", "tooltip")
              .children(...config.content),
          ]
        : []),
    );

type TooltipContent<Message> = Readonly<{
  trigger: Children<Message>;
  /** Plain-text description. Line breaks are preserved. */
  label: string;
}>;

/** Parent-owned visibility: the application stores `isOpen` and handles `onOpenChange`. */
export type ControlledTooltipConfig<Message> = StyledConfig<Message> &
  TooltipContent<Message> &
  Readonly<{
    mode?: "controlled";
    id: string;
    isOpen?: boolean;
    onOpenChange?: (isOpen: boolean) => Message;
  }>;

export type TooltipPlacement = "top" | "bottom" | "start" | "end";

export type StatelessTooltipSlot = "root" | "trigger" | "panel";

/**
 * CSS-driven visibility for dense content: the panel shows while the root is
 * hovered or contains focus, so the model holds no tooltip state.
 */
export type StatelessTooltipConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, StatelessTooltipSlot> &
  TooltipContent<Message> &
  Readonly<{
    mode: "stateless";
    /**
     * Links the trigger to the panel with `aria-describedby`. Without an id the
     * label is exposed through `aria-description` instead.
     */
    id?: string;
    placement?: TooltipPlacement;
    /** Make the default trigger wrapper a tab stop. Defaults to `true`. */
    isFocusable?: boolean;
    /**
     * Render a custom trigger, such as a button, that owns focus. Apply the
     * modifier onto the focusable element.
     */
    renderTrigger?: (
      applyTrigger: ElementModifier<Message>,
      children: Children<Message>,
      h: Html.H<Message>,
    ) => View.Content<Message>;
  }>;

export type TooltipConfig<Message> =
  | ControlledTooltipConfig<Message>
  | StatelessTooltipConfig<Message>;

const placementStyles = {
  top: denseStyles.tooltipTop,
  bottom: denseStyles.tooltipBottom,
  start: denseStyles.tooltipStart,
  end: denseStyles.tooltipEnd,
} as const;

const statelessTooltip = <Message>(
  h: Html.H<Message>,
  config: StatelessTooltipConfig<Message>,
): View.Content<Message> => {
  const applyTrigger: ElementModifier<Message> = (builder) => {
    const styled = applySlot(
      config.slotProps?.trigger,
      denseStyles.tooltipTrigger,
      styles.focusable,
    )(builder);
    return (
      config.id === undefined
        ? styled.attr("aria-description", config.label)
        : styled.attr("aria-describedby", config.id)
    ) as typeof builder;
  };

  let defaultTrigger = h.span.pipe(applyTrigger);
  if (config.isFocusable !== false) {
    defaultTrigger = defaultTrigger.attr("tabindex", "0");
  }

  const panelBase = h.span.pipe(
    applySlot(
      config.slotProps?.panel,
      styles.tooltip,
      denseStyles.tooltipPanel,
      placementStyles[config.placement ?? "top"],
    ),
  );
  const panel =
    config.id === undefined
      ? panelBase.attr("aria-hidden", "true")
      : panelBase.id(config.id).attr("role", "tooltip");

  return h.span
    .pipe(applyRoot(config, denseStyles.tooltipRoot, tooltipMarker))
    .children(
      config.renderTrigger === undefined
        ? defaultTrigger.children(...config.trigger)
        : config.renderTrigger(applyTrigger, config.trigger, h),
      panel.children(config.label),
    );
};

const tooltip = <Message>(
  h: Html.H<Message>,
  config: TooltipConfig<Message>,
): View.Content<Message> => {
  if (config.mode === "stateless") return statelessTooltip(h, config);
  let root = h.span.pipe(applyStyled(config));
  if (config.onOpenChange !== undefined) {
    root = root
      .on("pointerenter", config.onOpenChange(true))
      .on("pointerleave", config.onOpenChange(false));
  }
  return root.children(
    h.span
      .attr("tabindex", "0")
      .attr("aria-describedby", config.id)
      .children(...config.trigger),
    ...(config.isOpen === true
      ? [
          h.span
            .pipe(applySx(styles.tooltip))
            .id(config.id)
            .attr("role", "tooltip")
            .children(config.label),
        ]
      : []),
  );
};

export const AlertDialog = { view: alertDialog } as const;
export const Dialog = { view: dialog } as const;
export const Drawer = { view: drawer } as const;
export const HoverCard = { view: hoverCard } as const;
export const Popover = { view: popover } as const;
export const Sheet = { view: sheet } as const;
export const Tooltip = { view: tooltip } as const;
