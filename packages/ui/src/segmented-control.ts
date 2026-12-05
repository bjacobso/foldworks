import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { hasAdornments, optionAdornments, type AdornedOption } from "./adornments";
import { catalogStyles } from "./catalog.styles";
import { applyRoot, applySlot, type StyledConfig, type WithSlotProps } from "./catalog.shared";
import { segmentedStyles } from "./styles";

export type Slot = "root" | "item" | "count" | "badge" | "attention";

export type Option<Value extends string> = AdornedOption &
  Readonly<{
    value: Value;
    label: string;
    isDisabled?: boolean;
  }>;

export type ViewConfig<Message, Value extends string> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    value: Value;
    options: ReadonlyArray<Option<Value>>;
    onChange: (value: Value) => Message;
    ariaLabel: string;
  }>;

export const view = <Message, Value extends string>(
  h: Html.H<Message>,
  config: ViewConfig<Message, Value>,
): View.Content<Message> =>
  h.div
    .pipe(applyRoot(config, segmentedStyles.root))
    .attr("role", "group")
    .attr("aria-label", config.ariaLabel)
    .children(
      ...config.options.map((option) => {
        let button = h.button
          .attr("type", "button")
          .pipe(
            applySlot(
              config.slotProps?.item,
              segmentedStyles.item,
              hasAdornments(option) && catalogStyles.withAdornments,
              option.value === config.value && segmentedStyles.active,
              option.needsAttention === true && segmentedStyles.attention,
              option.isDisabled === true && segmentedStyles.disabled,
            ),
          )
          .attr("aria-pressed", option.value === config.value ? "true" : "false");
        if (option.needsAttention === true) {
          button = button.attr("data-attention", "true");
        }
        if (option.isDisabled === true) {
          button = button.disabled(true);
        } else {
          button = button.on("click", config.onChange(option.value));
        }
        return button.children(
          option.label,
          ...optionAdornments<Message>(h, option, config.slotProps),
        );
      }),
    );
