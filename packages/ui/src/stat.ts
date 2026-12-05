import { ArrowDown, ArrowUp, Minus } from "@lucide/icons";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import type { Tone } from "./badge";
import {
  applyRoot,
  applySlot,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "./catalog.shared";
import { contentStyles } from "./primitive.styles";
import { statStyles as styles, toneColorStyles } from "./details.styles";
import * as Icon from "./icon";
import { applySx } from "./sx";

export type { Tone };
export type Trend = "up" | "down" | "flat";
/** `tile` draws its own tinted surface; `plain` is for stats inside a Card or grid cell. */
export type Variant = "tile" | "plain";
export type Slot = "root" | "label" | "value" | "delta" | "description";

export type Delta = Readonly<{
  /** Formatted change, such as `"+12%"` or `"3"`. */
  value: string;
  trend: Trend;
  /** Defaults to `success` for up, `danger` for down, and `neutral` for flat. Override when down is good. */
  tone?: Tone;
  /** Visible context after the change, such as `"vs last release"`. */
  label?: string;
  /** Screen-reader prefix. Defaults to "Up", "Down", or "No change". */
  trendLabel?: string;
}>;

export type ViewConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    label: string;
    value: string;
    tone?: Tone;
    variant?: Variant;
    size?: "sm" | "md";
    description?: string;
    delta?: Delta;
    /** Decorative media before the label, usually an Icon. */
    media?: View.Input<Message>;
    /** Extra content below the value, such as a Progress meter. */
    children?: Children<Message>;
  }>;

const tileTones = {
  neutral: undefined,
  muted: undefined,
  accent: styles.tileAccent,
  success: styles.tileSuccess,
  warning: styles.tileWarning,
  danger: styles.tileDanger,
  info: styles.tileInfo,
} as const;

const valueTones = {
  neutral: undefined,
  muted: styles.valueMuted,
  accent: toneColorStyles.accent,
  success: toneColorStyles.success,
  warning: toneColorStyles.warning,
  danger: toneColorStyles.danger,
  info: toneColorStyles.info,
} as const;

const trendIcons = { up: ArrowUp, down: ArrowDown, flat: Minus } as const;
const trendLabels = { up: "Up", down: "Down", flat: "No change" } as const;
const trendTones = { up: "success", down: "danger", flat: "neutral" } as const satisfies Record<
  Trend,
  Tone
>;

const deltaView = <Message>(
  delta: Delta,
  config: ViewConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const tone = delta.tone ?? trendTones[delta.trend];
  return h.span
    .pipe(
      applySlot(
        config.slotProps?.delta,
        styles.delta,
        tone === "neutral" ? styles.valueMuted : valueTones[tone],
      ),
    )
    .children(
      Icon.view({ icon: trendIcons[delta.trend], size: 12, strokeWidth: 2.25 }, h),
      h.span
        .pipe(applySx(contentStyles.visuallyHidden))
        .children(`${delta.trendLabel ?? trendLabels[delta.trend]} `),
      delta.value,
      ...(delta.label === undefined
        ? []
        : [h.span.pipe(applySx(styles.deltaLabel)).children(` ${delta.label}`)]),
    );
};

export const view = <Message>(
  config: ViewConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const tone = config.tone ?? "neutral";
  const isTile = (config.variant ?? "tile") === "tile";
  const isSmall = config.size === "sm";
  return h.dl
    .pipe(
      applyRoot(
        config,
        styles.root,
        isTile && styles.tile,
        isTile && isSmall && styles.tileSm,
        isTile && tileTones[tone],
      ),
    )
    .children(
      h.dt
        .pipe(applySlot(config.slotProps?.label, styles.label))
        .children(...(config.media === undefined ? [] : [config.media]), config.label),
      h.dd
        .pipe(applySx(styles.valueRow))
        .children(
          h.span
            .pipe(
              applySlot(
                config.slotProps?.value,
                styles.value,
                isSmall && styles.valueSm,
                valueTones[tone],
              ),
            )
            .children(config.value),
          ...(config.delta === undefined ? [] : [deltaView(config.delta, config, h)]),
        ),
      ...(config.description === undefined
        ? []
        : [
            h.dd
              .pipe(applySlot(config.slotProps?.description, styles.description))
              .children(config.description),
          ]),
      ...(config.children === undefined
        ? []
        : [h.dd.pipe(applySx(styles.extra)).children(...config.children)]),
    );
};
