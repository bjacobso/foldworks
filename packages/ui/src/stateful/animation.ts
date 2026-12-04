import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { animationStyles } from "../animation.styles";
import { applyRoot, applySlot, type StyledConfig, type WithSlotProps } from "../catalog.shared";
import type { StyleInput } from "../sx";

export type Effect = "fade" | "collapse" | "slideUp" | "slideDown" | "slideLeft" | "slideRight";
export type Slot = "root" | "content";

export type ViewConfig<Message, R = never> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    open: boolean;
    content: View.Input<Message, R>;
    effect?: Effect;
    id?: string;
    keepMounted?: boolean;
  }>;

const effectStyles = (effect: Effect): ReadonlyArray<StyleInput> => {
  switch (effect) {
    case "fade":
      return [animationStyles.fade];
    case "collapse":
      return [animationStyles.collapse];
    case "slideUp":
      return [animationStyles.fade, animationStyles.slideUp];
    case "slideDown":
      return [animationStyles.fade, animationStyles.slideDown];
    case "slideLeft":
      return [animationStyles.fade, animationStyles.slideLeft];
    case "slideRight":
      return [animationStyles.fade, animationStyles.slideRight];
  }
};

/** Styled presence wrapper driven by `data-open` / `data-closed` CSS transitions.
 * Collapse keeps its content mounted so intrinsic height can animate without measuring. */
export const view = <Message, R = never>(
  config: ViewConfig<Message, R>,
  h: Html.H<Message>,
): View.Content<Message, R> | null => {
  const effect = config.effect ?? "fade";
  if (!config.open && effect !== "collapse" && config.keepMounted !== true) {
    return null;
  }

  let root = h.div.pipe(applyRoot(config, ...effectStyles(effect)));
  if (config.id !== undefined) {
    root = root.id(config.id).key(config.id);
  }
  root = config.open ? root.attr("data-open", "") : root.attr("data-closed", "");
  if (effect === "collapse" && !config.open) {
    root = root.attr("inert", "").attr("aria-hidden", "true");
  }

  if (effect === "collapse") {
    return root.children(
      h.div
        .style({ minHeight: "0px", overflow: "hidden" })
        .pipe(applySlot(config.slotProps?.content))
        .children(config.content),
    );
  }

  return root.children(config.content);
};
