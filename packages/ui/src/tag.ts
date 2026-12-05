import { X } from "@lucide/icons";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import * as Icon from "./icon";
import {
  applyRoot,
  applySlot,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "./catalog.shared";
import type { Tone } from "./badge";
import { primitiveStyles as styles } from "./primitive.styles";

/** Tag shares Badge's tones. Use Badge for read-only labels and Tag when the chip is selectable or removable. */
export type { Tone };
export type Slot = "root" | "label" | "remove";

export type ViewConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    label: string;
    media?: Children<Message>;
    tone?: Tone;
    /** Monospace text for identifiers and codes. */
    mono?: boolean;
    isSelected?: boolean;
    isDisabled?: boolean;
    onSelect?: Message;
    onRemove?: Message;
    removeLabel?: string;
  }>;

const toneStyles = {
  muted: styles.tagMuted,
  accent: styles.tagAccent,
  success: styles.tagSuccess,
  warning: styles.tagWarning,
  danger: styles.tagDanger,
  info: styles.tagInfo,
} as const;

export const view = <Message>(
  h: Html.H<Message>,
  config: ViewConfig<Message>,
): View.Content<Message> => {
  const label =
    config.onSelect === undefined
      ? h.span.pipe(applySlot(config.slotProps?.label)).children(config.label)
      : h.button
          .pipe(applySlot(config.slotProps?.label, styles.tagButton))
          .attr("type", "button")
          .attr("aria-pressed", `${config.isSelected === true}`)
          .disabled(config.isDisabled === true)
          .on("click", config.onSelect)
          .children(config.label);
  return h.span
    .pipe(
      applyRoot(
        config,
        styles.tag,
        config.isSelected === true && styles.tagSelected,
        config.tone === undefined || config.tone === "neutral" ? null : toneStyles[config.tone],
        config.mono === true && styles.tagMono,
      ),
    )
    .children(
      ...(config.media ?? []),
      label,
      config.onRemove === undefined
        ? null
        : h.button
            .pipe(applySlot(config.slotProps?.remove, styles.tagRemove))
            .attr("type", "button")
            .disabled(config.isDisabled === true)
            .attr("aria-label", config.removeLabel ?? `Remove ${config.label}`)
            .on("click", config.onRemove)
            .children(Icon.view(h, { icon: X, size: 12 })),
    );
};

export const Tag = { view } as const;
