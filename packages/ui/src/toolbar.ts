import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import {
  applyRoot,
  applySlot,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "./catalog.shared";
import { toolbarStyles } from "./styles";

export type Slot = "root" | "copy" | "title" | "description" | "actions";

export type ViewConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    title: string;
    description?: string;
    leading?: Children<Message>;
    actions?: Children<Message>;
  }>;

export const view = <Message>(
  config: ViewConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.header
    .pipe(applyRoot(config, toolbarStyles.root))
    .children(
      h.div
        .pipe(applySlot(config.slotProps?.copy, toolbarStyles.copy))
        .children(
          ...(config.leading ?? []),
          h.h1.pipe(applySlot(config.slotProps?.title, toolbarStyles.title)).children(config.title),
          config.description === undefined
            ? null
            : h.p
                .pipe(applySlot(config.slotProps?.description, toolbarStyles.description))
                .children(config.description),
        ),
      h.div
        .pipe(applySlot(config.slotProps?.actions, toolbarStyles.actions))
        .children(...(config.actions ?? [])),
    );
