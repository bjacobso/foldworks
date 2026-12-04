import type * as stylex from "@stylexjs/stylex";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { catalogStyles as styles } from "./catalog.styles";
import { applySlot, type Children, type SlotProps } from "./catalog.shared";
import { contentStyles } from "./primitive.styles";

/** A compact count shown after a label. `label` replaces the number for assistive technology. */
export const countView = <Message>(
  count: number | string,
  label: string | undefined,
  slot: SlotProps<Message> | undefined,
  h: Html.H<Message>,
  ...extra: ReadonlyArray<stylex.StyleXStyles>
): View.Content<Message> =>
  h.span
    .pipe(applySlot(slot, styles.count, ...extra))
    .attr("data-count", String(count))
    .children(
      ...(label === undefined
        ? [String(count)]
        : [
            h.span.attr("aria-hidden", "true").children(String(count)),
            h.span.pipe(applySlot(undefined, contentStyles.visuallyHidden)).children(label),
          ]),
    );

/** A decorative attention dot with a visually hidden explanation. */
export const attentionView = <Message>(
  label: string,
  slot: SlotProps<Message> | undefined,
  h: Html.H<Message>,
): ReadonlyArray<View.Content<Message>> => [
  h.span.pipe(applySlot(slot, styles.attentionDot)).attr("aria-hidden", "true"),
  h.span.pipe(applySlot(undefined, contentStyles.visuallyHidden)).children(label),
];

/** Optional trailing content shared by segmented, toggle-group, and toggle options. */
export type AdornedOption<Message = never> = Readonly<{
  /** Trailing count, such as hidden fields on a page or matching rows for a filter. */
  count?: number | string;
  /** Accessible replacement for the visible count, for example "2 hidden fields". */
  countLabel?: string;
  /** Content after the label, such as a `Badge`. */
  badge?: Children<Message>;
  /** Marks the option as needing a look, for example because a linked field is there. */
  needsAttention?: boolean;
  /** Announced when `needsAttention` is set. Defaults to "Needs attention". */
  attentionLabel?: string;
}>;

export type AdornmentSlot = "count" | "badge" | "attention";

export const hasAdornments = <Message>(option: AdornedOption<Message>): boolean =>
  option.count !== undefined || option.badge !== undefined || option.needsAttention === true;

export const optionAdornments = <Message>(
  option: AdornedOption<Message>,
  slots: Readonly<Partial<Record<AdornmentSlot, SlotProps<Message>>>> | undefined,
  h: Html.H<Message>,
): ReadonlyArray<View.Content<Message>> => [
  ...(option.count === undefined
    ? []
    : [countView<Message>(option.count, option.countLabel, slots?.count, h)]),
  ...(option.badge === undefined
    ? []
    : [h.span.pipe(applySlot(slots?.badge, styles.withAdornments)).children(...option.badge)]),
  ...(option.needsAttention === true
    ? attentionView<Message>(option.attentionLabel ?? "Needs attention", slots?.attention, h)
    : []),
];
