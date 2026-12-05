import { Check, Minus } from "@lucide/icons";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Checkbox } from "effect/ui/kit";

import { applyRoot, applySlot, type StyledConfig, type WithSlotProps } from "./catalog.shared";
import * as Description from "./description";
import * as Icon from "./icon";
import type { Presentation } from "./read-only-value";
import { choiceStyles } from "./styles";

export type Slot = "root" | "control" | "content" | "label" | "description" | "hiddenInput";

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
    /** `"value"` shows the checked state as a read-only answer: full contrast, focusable, not toggleable. */
    presentation?: Presentation;
    isIndeterminate?: boolean;
    name?: string;
    value?: string;
  }>;

export const view = <Message>(
  config: ViewConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const isReadOnly = config.presentation === "value" || config.isReadOnly === true;
  const labelId = `${config.id}-label`;
  const descriptionId = `${config.id}-description`;
  return Checkbox(h, {
    key: config.id,
    props: {
      id: config.id,
      checked: config.isChecked,
      ...(config.isDisabled === undefined ? {} : { disabled: config.isDisabled }),
      readOnly: isReadOnly,
      ...(config.isIndeterminate === undefined ? {} : { indeterminate: config.isIndeterminate }),
      ...(config.name === undefined ? {} : { name: config.name }),
      ...(config.value === undefined ? {} : { value: config.value }),
    },
    onEmit: {
      Toggled: ({ checked }) => config.onToggle(checked),
    },
    view: (checkbox) => {
      let control = checkbox
        .root(
          h.button.pipe(
            applySlot(
              config.slotProps?.control,
              choiceStyles.control,
              isReadOnly && choiceStyles.readOnly,
              config.isChecked && choiceStyles.checked,
              config.isIndeterminate === true && choiceStyles.indeterminate,
            ),
          ),
        )
        .attr("aria-labelledby", labelId);
      if (config.description !== undefined) {
        control = control.attr("aria-describedby", descriptionId);
      }
      return h.div
        .pipe(
          applyRoot(
            config,
            choiceStyles.root,
            config.isDisabled === true && choiceStyles.disabled,
            isReadOnly && choiceStyles.readOnly,
          ),
        )
        .children(
          control.children(
            ...(config.isChecked || config.isIndeterminate === true
              ? [
                  checkbox.indicator(h.span).children(
                    Icon.view(
                      {
                        icon: config.isIndeterminate === true ? Minus : Check,
                        size: 13,
                        strokeWidth: 2.5,
                      },
                      h,
                    ),
                  ),
                ]
              : []),
          ),
          h.div.pipe(applySlot(config.slotProps?.content, choiceStyles.content)).children(
            h.label
              .attr("id", labelId)
              .attr("for", config.id)
              .pipe(
                applySlot(
                  config.slotProps?.label,
                  choiceStyles.label,
                  isReadOnly && choiceStyles.readOnly,
                ),
              )
              .children(config.label),
            Description.view(
              config.description,
              (el) => el.attr("id", descriptionId),
              applySlot(config.slotProps?.description, choiceStyles.description),
              h,
            ),
          ),
        );
    },
  });
};
