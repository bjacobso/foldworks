import { ChevronDown } from "@lucide/icons";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Collapsible } from "effect/ui/kit";

import {
  applyRoot,
  applySlot,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "./catalog.shared";
import * as Icon from "./icon";
import { disclosureStyles } from "./styles";

export type Slot = "root" | "trigger" | "icon" | "panel" | "panelInner";

export type ViewConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    id: string;
    label: string;
    isOpen: boolean;
    onToggle: (isOpen: boolean) => Message;
    children: Children<Message>;
    isDisabled?: boolean;
  }>;

export const view = <Message>(
  config: ViewConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> =>
  Collapsible(h, {
    key: config.id,
    props: {
      open: config.isOpen,
      ...(config.isDisabled === undefined ? {} : { disabled: config.isDisabled }),
      keepMounted: "css",
    },
    onEmit: {
      Toggled: ({ open }) => config.onToggle(open),
      Settled: () => undefined,
    },
    view: (collapsible) =>
      collapsible
        .root(h.div.pipe(applyRoot(config, disclosureStyles.root)))
        .children(
          collapsible
            .trigger(h.button.pipe(applySlot(config.slotProps?.trigger, disclosureStyles.trigger)))
            .children(
              config.label,
              h.span
                .pipe(
                  applySlot(
                    config.slotProps?.icon,
                    disclosureStyles.icon,
                    config.isOpen && disclosureStyles.iconOpen,
                  ),
                )
                .children(Icon.view({ icon: ChevronDown, size: 16 }, h)),
            ),
          collapsible
            .panel(
              h.div
                .attr("id", `${config.id}-panel`)
                .pipe(applySlot(config.slotProps?.panel, disclosureStyles.panel)),
            )
            ?.children(
              h.div
                .pipe(applySlot(config.slotProps?.panelInner, disclosureStyles.panelInner))
                .children(...config.children),
            ),
        ),
  });
