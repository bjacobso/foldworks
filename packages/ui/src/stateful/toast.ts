import type { Component, View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { ToastProvider as KitToastProvider, type ToastItem } from "effect/ui/kit";

import { applySlot, type Children, type SlotProps, type WithSlotProps } from "../catalog.shared";
import { primitiveStyles } from "../primitive.styles";
import { statefulStyles } from "../stateful.styles";

export { ToastProvider as Headless, Toaster, ToasterRelay } from "effect/ui/kit";
export type {
  ToastData as Data,
  ToastItem as Item,
  ToastProviderEvents as Events,
  ToastProviderProps as Props,
  ToastRequest as Request,
} from "effect/ui/kit";

export type Parts = Component.Headless.Parts<typeof KitToastProvider>;
export type Position =
  | "TopLeft"
  | "TopCenter"
  | "TopRight"
  | "BottomLeft"
  | "BottomCenter"
  | "BottomRight";
export type Variant = "info" | "success" | "warning" | "error";
export type Slot = "viewport" | "toast" | "title" | "description" | "dismiss";

export type ViewConfig<Message, R = never> = WithSlotProps<Message, Slot> &
  Readonly<{
    key?: string;
    children?: Children<Message, R>;
    position?: Position;
    ariaLabel?: string;
    timeout?: number;
    limit?: number;
    topLayer?: boolean;
    swipeDirections?: ReadonlyArray<"up" | "down" | "left" | "right">;
    swipeDistance?: number;
    swipeVelocity?: number;
    dismissLabel?: string;
    onDismiss?: (id: string) => Message | undefined;
    renderToast?: (toast: ToastItem, parts: Parts, h: Html.H<Message>) => View.Content<Message, R>;
  }>;

const positionStyle = (position: Position) =>
  ({
    TopLeft: statefulStyles.toastTopLeft,
    TopCenter: statefulStyles.toastTopCenter,
    TopRight: statefulStyles.toastTopRight,
    BottomLeft: statefulStyles.toastBottomLeft,
    BottomCenter: statefulStyles.toastBottomCenter,
    BottomRight: statefulStyles.toastBottomRight,
  })[position];

const variantStyle = (type: string | undefined) => {
  switch (type?.toLowerCase()) {
    case "success":
      return primitiveStyles.toastSuccess;
    case "warning":
      return primitiveStyles.toastWarning;
    case "error":
      return primitiveStyles.toastError;
    default:
      return primitiveStyles.toastInfo;
  }
};

const defaultToastView = <Message>(
  toast: ToastItem,
  parts: Parts,
  slotProps: Readonly<Partial<Record<Slot, SlotProps<Message>>>> | undefined,
  dismissLabel: string,
  h: Html.H<Message>,
): View.Content<Message> =>
  parts
    .root({ element: h.div, toast })
    .attr("data-toast-id", toast.id)
    .pipe(
      applySlot(
        slotProps?.toast,
        primitiveStyles.toast,
        variantStyle(toast.type),
        (toast.transitionStatus === "starting" || toast.transitionStatus === "ending") &&
          primitiveStyles.toastClosed,
      ),
    )
    .children(
      parts.content({ element: h.div, toast }).children(
        ...(toast.title === undefined
          ? []
          : [
              parts
                .title({ element: h.div, toast })
                .pipe(applySlot(slotProps?.title, primitiveStyles.toastTitle))
                .children(toast.title),
            ]),
        ...(toast.description === undefined
          ? []
          : [
              parts
                .description({ element: h.p, toast })
                .pipe(applySlot(slotProps?.description, primitiveStyles.toastDescription))
                .children(toast.description),
            ]),
        parts
          .close({ element: h.button, toast })
          .attr("aria-label", `Dismiss ${toast.title ?? "notification"}`)
          .pipe(applySlot(slotProps?.dismiss, primitiveStyles.toastDismiss))
          .children(dismissLabel),
      ),
    );

/** Styled toast provider & viewport backed by `effect/ui/kit`'s headless `ToastProvider`. */
export const view = <Message, R = never>(
  config: ViewConfig<Message, R>,
  h: Html.H<Message>,
): View.Content<Message, Exclude<R, Component.Shared<"ToastProvider">>> => {
  const position = config.position ?? "BottomRight";
  const dismissLabel = config.dismissLabel ?? "Dismiss";
  return KitToastProvider(h, {
    ...(config.key === undefined ? {} : { key: config.key }),
    props: {
      ...(config.timeout === undefined ? {} : { timeout: config.timeout }),
      ...(config.limit === undefined ? {} : { limit: config.limit }),
      ...(config.topLayer === undefined ? {} : { topLayer: config.topLayer }),
      ...(config.swipeDirections === undefined ? {} : { swipeDirections: config.swipeDirections }),
      ...(config.swipeDistance === undefined ? {} : { swipeDistance: config.swipeDistance }),
      ...(config.swipeVelocity === undefined ? {} : { swipeVelocity: config.swipeVelocity }),
    },
    onEmit: {
      Dismissed: ({ id }) => config.onDismiss?.(id),
    },
    view: (parts) => {
      let viewport = parts
        .viewport(h.div)
        .style({
          border: "none",
          margin: "0",
          padding: "0",
          background: "transparent",
          overflow: "visible",
        })
        .pipe(
          applySlot(
            config.slotProps?.viewport,
            primitiveStyles.toastViewport,
            positionStyle(position),
          ),
        );
      if (config.ariaLabel !== undefined) {
        viewport = viewport.attr("aria-label", config.ariaLabel);
      }

      return h.div.children(
        ...(config.children ?? []),
        viewport.children(
          ...parts.toasts.map((toast) =>
            config.renderToast === undefined
              ? defaultToastView(toast, parts, config.slotProps, dismissLabel, h)
              : config.renderToast(toast, parts, h),
          ),
        ),
      );
    },
  });
};
