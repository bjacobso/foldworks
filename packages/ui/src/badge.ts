import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { applyRoot, applySlot, type StyledConfig, type WithSlotProps } from "./catalog.shared";
import { badgeStyles } from "./styles";

/** Seven generic tones shared by Badge, Tag, Stat, and Legend markers. */
export type Tone = "neutral" | "muted" | "accent" | "success" | "warning" | "danger" | "info";
/** `subtle` is the tinted default; `outline` keeps the tone on a transparent fill. */
export type Variant = "subtle" | "outline";
export type Slot = "root" | "dot";

export type ViewConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    label: string;
    tone?: Tone;
    variant?: Variant;
    /** Monospace text for identifiers, codes, and field types. */
    mono?: boolean;
    dot?: boolean;
  }>;

export const view = <Message>(
  h: Html.H<Message>,
  config: ViewConfig<Message>,
): View.Content<Message> => {
  const tone = config.tone ?? "neutral";
  const isOutline = config.variant === "outline";
  return h.span
    .pipe(
      applyRoot(
        config,
        badgeStyles.base,
        badgeStyles[tone],
        isOutline && badgeStyles.outline,
        isOutline && tone === "neutral" && badgeStyles.outlineNeutral,
        isOutline && tone === "muted" && badgeStyles.outlineMuted,
        config.mono === true && badgeStyles.mono,
      ),
    )
    .children(
      ...(config.dot === true
        ? [
            h.span
              .pipe(applySlot(config.slotProps?.dot, badgeStyles.dot))
              .attr("aria-hidden", "true"),
          ]
        : []),
      config.label,
    );
};
