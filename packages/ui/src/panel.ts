import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import {
  applyRoot,
  applySlot,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "./catalog.shared";
import { panelStyles } from "./styles";

export type Slot = "root" | "header" | "title" | "description" | "body";

export type ViewConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    title?: string;
    description?: string;
    children: Children<Message>;
  }>;

export const view = <Message>(
  config: ViewConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.section
    .pipe(applyRoot(config, panelStyles.root))
    .children(
      ...(config.title === undefined && config.description === undefined
        ? []
        : [
            h.header
              .pipe(applySlot(config.slotProps?.header, panelStyles.header))
              .children(
                ...(config.title === undefined
                  ? []
                  : [
                      h.h2
                        .pipe(applySlot(config.slotProps?.title, panelStyles.title))
                        .children(config.title),
                    ]),
                ...(config.description === undefined
                  ? []
                  : [
                      h.p
                        .pipe(applySlot(config.slotProps?.description, panelStyles.description))
                        .children(config.description),
                    ]),
              ),
          ]),
      h.div.pipe(applySlot(config.slotProps?.body, panelStyles.body)).children(...config.children),
    );
