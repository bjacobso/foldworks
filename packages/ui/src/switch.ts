import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Switch } from "effect/ui/kit";

import { applyRoot, applySlot, type StyledConfig, type WithSlotProps } from "./catalog.shared";
import { switchStyles } from "./styles";

export type Slot = "root" | "copy" | "label" | "description" | "control" | "thumb" | "hiddenInput";

export type ViewConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    id: string;
    label: string;
    description?: string;
    isChecked: boolean;
    onToggle: (isChecked: boolean) => Message;
    isDisabled?: boolean;
    isReadOnly?: boolean;
    name?: string;
    value?: string;
  }>;

export const view = <Message>(
  h: Html.H<Message>,
  config: ViewConfig<Message>,
): View.Content<Message> => {
  const labelId = `${config.id}-label`;
  const descriptionId = `${config.id}-description`;
  return Switch(h, {
    props: {
      checked: config.isChecked,
      ...(config.isDisabled === undefined ? {} : { disabled: config.isDisabled }),
      ...(config.isReadOnly === undefined ? {} : { readOnly: config.isReadOnly }),
      ...(config.name === undefined ? {} : { name: config.name }),
      ...(config.value === undefined ? {} : { value: config.value }),
    },
    onToggle: ({ checked }) => config.onToggle(checked),
    view: (parts) =>
      h.div
        .pipe(
          applyRoot(config, switchStyles.root, config.isDisabled === true && switchStyles.disabled),
        )
        .children(
          h.div
            .pipe(applySlot(config.slotProps?.copy, switchStyles.copy))
            .children(
              h.label
                .id(labelId)
                .attr("for", config.id)
                .pipe(applySlot(config.slotProps?.label, switchStyles.label))
                .children(config.label),
              config.description === undefined
                ? null
                : h.p
                    .id(descriptionId)
                    .pipe(applySlot(config.slotProps?.description, switchStyles.description))
                    .children(config.description),
            ),
          parts
            .root(
              h.button
                .id(config.id)
                .attr("aria-labelledby", labelId)
                .attr(
                  "aria-describedby",
                  config.description === undefined ? undefined : descriptionId,
                )
                .pipe(
                  applySlot(
                    config.slotProps?.control,
                    switchStyles.control,
                    config.isChecked && switchStyles.checked,
                  ),
                ),
            )
            .children(
              parts.thumb(
                h.span.pipe(
                  applySlot(
                    config.slotProps?.thumb,
                    switchStyles.thumb,
                    config.isChecked && switchStyles.thumbChecked,
                  ),
                ),
              ),
            ),
        ),
  });
};
