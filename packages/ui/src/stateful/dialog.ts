import type { Component, View } from "effect/ui";
import type { Html } from "effect/ui/html";
import {
  Dialog as KitDialog,
  type DialogDismissReason,
  type DialogInteraction,
  type DialogModal,
} from "effect/ui/kit";

import { animationStyles } from "../animation.styles";
import {
  applyRoot,
  applySlot,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "../catalog.shared";
import { catalogStyles as styles } from "../catalog.styles";
import { statefulStyles } from "../stateful.styles";
import { applySx } from "../sx";

export { Dialog as Headless, DialogTrigger } from "effect/ui/kit";
export type {
  DialogDismissReason as DismissReason,
  DialogEvents as Events,
  DialogInteraction as Interaction,
  DialogModal as Modal,
  DialogProps as Props,
  DialogTransitionStatus as TransitionStatus,
  DialogTriggerElement as TriggerElement,
  DialogTriggerPress as TriggerPress,
  DialogTriggerProps as TriggerProps,
} from "effect/ui/kit";

export type Parts = Component.Headless.Parts<typeof KitDialog>;
export type ContentParts = Pick<Parts, "close" | "initialFocus" | "finalFocus">;
export type Title<Message = never, R = never> = string | Children<Message, R>;
export type Size = "sm" | "md";
export type Placement = "center" | "left" | "right" | "bottom";
export type Slot =
  | "root"
  | "trigger"
  | "backdrop"
  | "layout"
  | "panel"
  | "header"
  | "title"
  | "description"
  | "headerActions"
  | "content"
  | "footer";

export type ViewConfig<Message, R = never> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    key?: string;
    open: boolean;
    trigger?: Children<Message, R>;
    /** Heading rendered in the dialog header. Omit when `labelledBy` points to a heading inside `content`. */
    title?: Title<Message, R>;
    /** ID of a heading inside `content` that labels the dialog popup (`aria-labelledby`). */
    labelledBy?: string;
    description?: string;
    headerActions?: (parts: ContentParts, h: Html.H<Message>) => Children<Message, R>;
    content: (parts: ContentParts, h: Html.H<Message>) => Children<Message, R>;
    footer?: (parts: ContentParts, h: Html.H<Message>) => Children<Message, R>;
    size?: Size;
    dividers?: boolean;
    placement?: Placement;
    modal?: DialogModal;
    disablePointerDismissal?: boolean;
    triggerId?: string | null;
    keepMounted?: boolean;
    forceRenderBackdrop?: boolean;
    nested?: boolean;
    initialFocus?: boolean;
    finalFocus?: boolean;
    id?: string;
    openMethod?: DialogInteraction | null;
    holdExit?: boolean;
    topLayer?: boolean;
    onOpen?: (triggerId: string | null) => Message | undefined;
    onClose?: (reason: DialogDismissReason) => Message | undefined;
    onSettled?: (open: boolean) => Message | undefined;
  }>;

const titleContent = <Message, R>(title: Title<Message, R>): Children<Message, R> =>
  typeof title === "string" ? [title] : title;

const panelMotion = (placement: Placement | undefined) =>
  placement === "left"
    ? animationStyles.slideRight
    : placement === "right"
      ? animationStyles.slideLeft
      : animationStyles.slideUp;

export type RenderConfig<Message, R = never> = Omit<
  ViewConfig<Message, R>,
  "onOpen" | "onClose" | "onSettled"
>;

/** Shared styled renderer for `Dialog`, `AlertDialog`, `Sheet`, and `Drawer` parts. */
export const renderParts = <Message, R = never>(
  h: Html.H<Message>,
  parts: Pick<
    Parts,
    | "trigger"
    | "portal"
    | "backdrop"
    | "viewport"
    | "popup"
    | "title"
    | "description"
    | "close"
    | "initialFocus"
    | "finalFocus"
  >,
  config: RenderConfig<Message, R>,
): View.Content<Message, R> => {
  const contentParts: ContentParts = {
    close: parts.close,
    initialFocus: parts.initialFocus,
    finalFocus: parts.finalFocus,
  };

  let popup = parts
    .popup(h.div)
    .attr("data-size", config.size ?? "default")
    .pipe(
      applySlot(
        config.slotProps?.panel,
        styles.dialogPanel,
        statefulStyles.panel,
        animationStyles.fade,
        panelMotion(config.placement),
        config.size === "sm" && statefulStyles.dialogSm,
        config.size === "md" && statefulStyles.dialogMd,
      ),
    );

  if (config.labelledBy !== undefined) {
    popup = popup.attr("aria-labelledby", config.labelledBy);
  }

  if (config.placement !== undefined && config.placement !== "center") {
    popup = popup.style({
      width: config.placement === "bottom" ? "100%" : "min(420px, 100%)",
      height: config.placement === "bottom" ? "auto" : "calc(100dvh - 32px)",
      maxWidth: config.placement === "bottom" ? "100%" : "420px",
    });
  }

  let descriptionEl = parts
    .description(h.p)
    .pipe(applySlot(config.slotProps?.description, styles.description));
  if (config.description === undefined) {
    descriptionEl = descriptionEl.attr("hidden", "");
  }

  const hasHeader =
    config.title !== undefined ||
    config.headerActions !== undefined ||
    config.description !== undefined;

  const header = hasHeader
    ? [
        h.header.pipe(applySlot(config.slotProps?.header, styles.dialogHeader)).children(
          ...(config.title !== undefined || config.headerActions !== undefined
            ? [
                h.div.pipe(applySx(statefulStyles.dialogHeading)).children(
                  ...(config.title === undefined
                    ? []
                    : [
                        parts
                          .title(h.h2)
                          .pipe(applySlot(config.slotProps?.title, styles.title))
                          .children(...titleContent(config.title)),
                      ]),
                  ...(config.headerActions === undefined
                    ? []
                    : [
                        h.div
                          .pipe(
                            applySlot(
                              config.slotProps?.headerActions,
                              statefulStyles.dialogHeaderActions,
                            ),
                          )
                          .children(...config.headerActions(contentParts, h)),
                      ]),
                ),
              ]
            : []),
          descriptionEl.children(...(config.description === undefined ? [] : [config.description])),
        ),
      ]
    : [];

  const portal = parts
    .portal(
      h.div.style({
        border: "none",
        padding: "0",
        margin: "0",
        background: "transparent",
        overflow: "visible",
      }),
    )
    ?.children(
      parts
        .backdrop(h.div)
        ?.pipe(
          applySlot(config.slotProps?.backdrop, statefulStyles.backdrop, animationStyles.fade),
        ),
      parts
        .viewport(h.div)
        .pipe(applySlot(config.slotProps?.layout, statefulStyles.dialogLayout))
        .style({
          justifyContent:
            config.placement === "left"
              ? "flex-start"
              : config.placement === "right"
                ? "flex-end"
                : "center",
          alignItems: config.placement === "bottom" ? "flex-end" : "center",
        })
        .children(
          popup.children(
            ...header,
            h.div
              .attr("data-dividers", config.dividers === true ? "true" : "false")
              .pipe(
                applySlot(
                  config.slotProps?.content,
                  config.dividers === true && statefulStyles.dialogDividedContent,
                ),
              )
              .children(...config.content(contentParts, h)),
            ...(config.footer === undefined
              ? []
              : [
                  h.footer
                    .pipe(applySlot(config.slotProps?.footer, styles.dialogFooter))
                    .children(...config.footer(contentParts, h)),
                ]),
          ),
        ),
    );

  if (config.trigger === undefined) {
    return portal === undefined ? h.text("") : portal.pipe(applyRoot(config));
  }

  return h.div.pipe(applyRoot(config)).children(
    parts
      .trigger(h.button)
      .pipe(applySlot(config.slotProps?.trigger, styles.toggle, styles.focusable))
      .children(...config.trigger),
    portal,
  );
};

/** Styled dialog backed by `effect/ui/kit`'s headless `Dialog`. */
export const view = <Message, R = never>(
  h: Html.H<Message>,
  config: ViewConfig<Message, R>,
): View.Content<Message, R> =>
  KitDialog(h, {
    ...(config.key === undefined ? {} : { key: config.key }),
    props: {
      open: config.open,
      ...(config.modal === undefined ? {} : { modal: config.modal }),
      ...(config.disablePointerDismissal === undefined
        ? {}
        : { disablePointerDismissal: config.disablePointerDismissal }),
      ...(config.triggerId === undefined ? {} : { triggerId: config.triggerId }),
      ...(config.keepMounted === undefined ? {} : { keepMounted: config.keepMounted }),
      ...(config.forceRenderBackdrop === undefined
        ? {}
        : { forceRenderBackdrop: config.forceRenderBackdrop }),
      ...(config.nested === undefined ? {} : { nested: config.nested }),
      ...(config.initialFocus === undefined ? {} : { initialFocus: config.initialFocus }),
      ...(config.finalFocus === undefined ? {} : { finalFocus: config.finalFocus }),
      ...(config.id === undefined ? {} : { id: config.id }),
      ...(config.openMethod === undefined ? {} : { openMethod: config.openMethod }),
      ...(config.holdExit === undefined ? {} : { holdExit: config.holdExit }),
      ...(config.topLayer === undefined ? {} : { topLayer: config.topLayer }),
    },
    onEmit: {
      RequestedOpen: ({ triggerId }) => config.onOpen?.(triggerId),
      RequestedClose: ({ reason }) => config.onClose?.(reason),
      Settled: ({ open }) => config.onSettled?.(open),
    },
    view: (parts) => renderParts(h, parts, config),
  });
