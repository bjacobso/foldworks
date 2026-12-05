import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import type { ElementModifier } from "./catalog.shared";
import type { StylableBuilder } from "./sx";

const applyOptional =
  <Message>(modifier: ElementModifier<Message> | undefined) =>
  <B extends StylableBuilder<Message>>(builder: B): B =>
    modifier === undefined ? builder : modifier(builder);

export const view = <Message>(
  h: Html.H<Message>,
  description: string | undefined,
  baseModifier: ElementModifier<Message> | undefined,
  visibleModifier: ElementModifier<Message>,
): View.Content<Message> => {
  if (description === undefined) {
    return h.span
      .style({
        clip: "rect(0 0 0 0)",
        clipPath: "inset(50%)",
        height: "1px",
        overflow: "hidden",
        position: "absolute",
        whiteSpace: "nowrap",
        width: "1px",
      })
      .pipe(applyOptional(baseModifier));
  }
  return h.p.pipe(applyOptional(baseModifier), visibleModifier).children(description);
};
