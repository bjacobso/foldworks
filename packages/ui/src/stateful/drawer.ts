import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import {
  Drawer as KitDrawer,
  type DrawerDismissReason,
  type DrawerOpenReason,
  type DrawerSnapPoint,
  type DrawerSwipeDirection,
} from "effect/ui/kit";

import * as Dialog from "./dialog";

export { Drawer as Headless, DrawerProvider } from "effect/ui/kit";
export type {
  DrawerDismissReason as DismissReason,
  DrawerEvents as Events,
  DrawerOpenReason as OpenReason,
  DrawerProps as Props,
  DrawerProviderProps as ProviderProps,
  DrawerSnapPoint as SnapPoint,
  DrawerSwipeDirection as SwipeDirection,
} from "effect/ui/kit";
export type { ContentParts, Placement, Size, Slot, Title } from "./dialog";

export type ViewConfig<Message, R = never> = Omit<
  Dialog.ViewConfig<Message, R>,
  "onOpen" | "onClose"
> &
  Readonly<{
    swipeDirection?: DrawerSwipeDirection;
    snapPoints?: ReadonlyArray<DrawerSnapPoint>;
    snapPoint?: DrawerSnapPoint | null;
    snapToSequentialPoints?: boolean;
    virtualKeyboard?: boolean;
    onOpen?: (triggerId: string | null, reason: DrawerOpenReason) => Message | undefined;
    onClose?: (reason: DrawerDismissReason) => Message | undefined;
    onSnap?: (snapPoint: DrawerSnapPoint) => Message | undefined;
  }>;

const defaultSwipeDirection = (placement: Dialog.Placement | undefined): DrawerSwipeDirection => {
  switch (placement) {
    case "left":
      return "left";
    case "right":
      return "right";
    default:
      return "down";
  }
};

/** Styled swipeable drawer backed by `effect/ui/kit`'s headless `Drawer`. */
export const view = <Message, R = never>(
  h: Html.H<Message>,
  config: ViewConfig<Message, R>,
): View.Content<Message, R> => {
  const placement = config.placement ?? "bottom";
  return KitDrawer(h, {
    ...(config.key === undefined ? {} : { key: config.key }),
    props: {
      open: config.open,
      swipeDirection: config.swipeDirection ?? defaultSwipeDirection(placement),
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
      ...(config.snapPoints === undefined ? {} : { snapPoints: config.snapPoints }),
      ...(config.snapPoint === undefined ? {} : { snapPoint: config.snapPoint }),
      ...(config.snapToSequentialPoints === undefined
        ? {}
        : { snapToSequentialPoints: config.snapToSequentialPoints }),
      ...(config.virtualKeyboard === undefined ? {} : { virtualKeyboard: config.virtualKeyboard }),
    },
    onEmit: {
      RequestedOpen: ({ triggerId, reason }) => config.onOpen?.(triggerId, reason),
      RequestedClose: ({ reason }) => config.onClose?.(reason),
      Settled: ({ open }) => config.onSettled?.(open),
      Snapped: ({ snapPoint }) => config.onSnap?.(snapPoint),
    },
    view: (parts) => Dialog.renderParts(h, parts, { ...config, placement }),
  });
};
