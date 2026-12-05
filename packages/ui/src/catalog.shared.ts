import type * as stylex from "@stylexjs/stylex";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { applySx, type StylableBuilder, type StyleInput } from "./sx";

export type ViewNode<Message = never, R = never> = View.Content<Message, R>;
export type Children<Message = never, R = never> = ReadonlyArray<View.Input<Message, R>>;

export type Sx = stylex.StyleXStyles;

export type ElementModifier<Message> = <B extends StylableBuilder<Message>>(builder: B) => B;

/** Styling and attributes accepted by every public component slot. */
export type SlotProps<Message> = Readonly<{
  /** Extra HTML attributes (`data-*`, `aria-*`, `id`, `title`, etc.). */
  attrs?: Readonly<Record<string, string | undefined>>;
  /** Extra CSS class tokens. */
  class?: Html.ClassToken | ReadonlyArray<Html.ClassToken>;
  /** Escape hatch to apply arbitrary builder methods (handlers, refs, keys, etc.). */
  modify?: ElementModifier<Message>;
  /** StyleX styles applied after the component's built-in recipe. */
  sx?: Sx;
}>;

/** Root-slot shorthand shared by styled component configs. */
export type StyledConfig<Message> = SlotProps<Message>;

export type WithSlotProps<Message, Slot extends string> = Readonly<{
  slotProps?: Readonly<Partial<Record<Slot, SlotProps<Message>>>>;
}>;

const applySlotProps = <Message, B extends StylableBuilder<Message>>(
  builder: B,
  slot: SlotProps<Message> | undefined,
): B => {
  if (slot === undefined) return builder;
  let out = builder;
  if (slot.attrs !== undefined) {
    for (const [name, value] of Object.entries(slot.attrs)) {
      if (value !== undefined) {
        out = out.attr(name, value) as B;
      }
    }
  }
  if (slot.class !== undefined) {
    out = (
      Array.isArray(slot.class)
        ? out.class(...slot.class)
        : out.class(slot.class as Html.ClassToken)
    ) as B;
  }
  if (slot.modify !== undefined) {
    out = slot.modify(out);
  }
  return out;
};

/** Apply built-in StyleX styles plus an optional slot's overrides (`attrs`, `class`, `modify`, `sx`). */
export const applySlot =
  <Message>(slot: SlotProps<Message> | undefined, ...styles: ReadonlyArray<StyleInput>) =>
  <B extends StylableBuilder<Message>>(builder: B): B => {
    const withProps = applySlotProps(builder, slot);
    return applySx(...styles, slot?.sx)(withProps);
  };

/** Apply built-in StyleX styles plus a `StyledConfig`'s overrides. */
export const applyStyled =
  <Message>(config: StyledConfig<Message>, ...styles: ReadonlyArray<StyleInput>) =>
  <B extends StylableBuilder<Message>>(builder: B): B =>
    applySlot(config, ...styles)(builder);

/** Merge root shorthand with `slotProps.root`; the explicit root slot wins. */
export const applyRoot =
  <Message>(
    config: StyledConfig<Message> & WithSlotProps<Message, "root">,
    ...styles: ReadonlyArray<StyleInput>
  ) =>
  <B extends StylableBuilder<Message>>(builder: B): B => {
    const root = config.slotProps?.root;
    let out = applySlotProps(builder, config);
    out = applySlotProps(out, root);
    return applySx(...styles, config.sx, root?.sx)(out);
  };

export const optional = <Value>(value: Value | undefined): ReadonlyArray<Value> =>
  value === undefined ? [] : [value];

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));
