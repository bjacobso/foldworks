import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { AlertDialog as KitAlertDialog } from "effect/ui/kit";

import * as Dialog from "./dialog";

export { AlertDialog as Headless } from "effect/ui/kit";
export type { AlertDialogParts as Parts, AlertDialogProps as Props } from "effect/ui/kit";
export type {
  ContentParts,
  DismissReason,
  Events,
  Interaction,
  Placement,
  Size,
  Slot,
  Title,
  TransitionStatus,
} from "./dialog";

export type ViewConfig<Message, R = never> = Omit<
  Dialog.ViewConfig<Message, R>,
  "modal" | "disablePointerDismissal" | "topLayer"
>;

/** Styled alert dialog backed by `effect/ui/kit`'s headless `AlertDialog`. */
export const view = <Message, R = never>(
  config: ViewConfig<Message, R>,
  h: Html.H<Message>,
): View.Content<Message, R> =>
  KitAlertDialog(h, {
    ...(config.key === undefined ? {} : { key: config.key }),
    props: {
      open: config.open,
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
    },
    onEmit: {
      RequestedOpen: ({ triggerId }) => config.onOpen?.(triggerId),
      RequestedClose: ({ reason }) => config.onClose?.(reason),
      Settled: ({ open }) => config.onSettled?.(open),
    },
    view: (parts) =>
      Dialog.renderParts(parts, { ...config, placement: config.placement ?? "center" }, h),
  });
