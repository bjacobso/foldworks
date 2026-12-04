import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Fieldset } from "effect/ui/kit";

import {
  applyRoot,
  applySlot,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "./catalog.shared";
import * as Description from "./description";
import { fieldsetStyles } from "./styles";

export type Slot = "root" | "legend" | "description" | "content";

export type ViewConfig<Message = never> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    id: string;
    legend: string;
    description?: string;
    children: Children<Message>;
    isDisabled?: boolean;
  }>;

export const view = <Message>(
  config: ViewConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> =>
  Fieldset(h, {
    key: config.id,
    props: {
      ...(config.isDisabled === undefined ? {} : { disabled: config.isDisabled }),
    },
    view: (fieldset) =>
      fieldset
        .root(
          h.fieldset
            .attr("id", config.id)
            .attr(
              "aria-describedby",
              config.description === undefined ? undefined : `${config.id}-description`,
            )
            .pipe(
              applyRoot(
                config,
                fieldsetStyles.root,
                config.isDisabled === true && fieldsetStyles.disabled,
              ),
            ),
        )
        .children(
          fieldset
            .legend(h.legend.pipe(applySlot(config.slotProps?.legend, fieldsetStyles.legend)))
            .children(config.legend),
          Description.view(
            config.description,
            (el) => el.attr("id", `${config.id}-description`),
            applySlot(config.slotProps?.description, fieldsetStyles.description),
            h,
          ),
          h.div
            .pipe(applySlot(config.slotProps?.content, fieldsetStyles.content))
            .children(...config.children),
        ),
  });
