import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import type { Tone } from "./badge";
import { applyRoot, applySlot, type StyledConfig, type WithSlotProps } from "./catalog.shared";
import { legendStyles as styles, toneColorStyles } from "./details.styles";
import * as Icon from "./icon";
import { appendInlineStyle, applySx } from "./sx";

export type { Tone };
export type SwatchShape = "square" | "circle" | "line";
/** `soft` pairs a tinted fill with a solid edge, matching highlighted regions and overlays. */
export type SwatchFill = "solid" | "soft" | "outline" | "dashed";
export type Slot = "root" | "item" | "marker" | "label" | "value" | "description";

/** Marker colors come from `tone` or any CSS color, such as `colors.success` or `"var(--chart-2)"`. */
type MarkerColor = Readonly<{ tone?: Tone; color?: string }>;

export type Marker =
  | (MarkerColor & Readonly<{ kind: "swatch"; shape?: SwatchShape; fill?: SwatchFill }>)
  | (MarkerColor & Readonly<{ kind: "symbol"; symbol: string }>)
  | (MarkerColor & Readonly<{ kind: "icon"; icon: Icon.IconData }>);

export type Item = Readonly<{
  label: string;
  marker: Marker;
  /** A count or measure shown after the label. */
  value?: string;
  description?: string;
}>;

export type ViewConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    items: ReadonlyArray<Item>;
    orientation?: "horizontal" | "vertical";
    /** Accessible name for the list. Defaults to "Legend". */
    ariaLabel?: string;
  }>;

const swatchStyles = (shape: SwatchShape, fill: SwatchFill) =>
  shape === "line"
    ? [
        styles.swatch,
        styles.line,
        fill === "dashed" || fill === "outline" ? styles.lineDashed : styles.solid,
      ]
    : [styles.swatch, styles[shape], styles[fill]];

const markerView = <Message>(
  h: Html.H<Message>,
  marker: Marker,
  config: ViewConfig<Message>,
): View.Content<Message> => {
  let wrapper = h.span
    .pipe(
      applySlot(config.slotProps?.marker, styles.marker, toneColorStyles[marker.tone ?? "neutral"]),
    )
    .attr("aria-hidden", "true");
  if (marker.color !== undefined) {
    wrapper = appendInlineStyle(wrapper, { color: marker.color });
  }
  switch (marker.kind) {
    case "swatch":
      return wrapper.children(
        h.span.pipe(applySx(...swatchStyles(marker.shape ?? "square", marker.fill ?? "solid"))),
      );
    case "symbol":
      return wrapper.children(h.span.pipe(applySx(styles.symbol)).children(marker.symbol));
    case "icon":
      return wrapper.children(Icon.view(h, { icon: marker.icon, size: 14 }));
  }
};

export const view = <Message>(
  h: Html.H<Message>,
  config: ViewConfig<Message>,
): View.Content<Message> =>
  h.ul
    .pipe(
      applyRoot(
        config,
        styles.root,
        config.orientation === "vertical" ? styles.vertical : styles.horizontal,
      ),
    )
    .attr("role", "list")
    .attr("aria-label", config.ariaLabel ?? "Legend")
    .children(
      ...config.items.map((item) =>
        h.li
          .pipe(
            applySlot(
              config.slotProps?.item,
              styles.item,
              item.description !== undefined && styles.itemWithDescription,
            ),
          )
          .children(
            markerView(h, item.marker, config),
            h.span
              .pipe(applySx(styles.copy))
              .children(
                h.span
                  .pipe(applySx(styles.labelRow))
                  .children(
                    h.span.pipe(applySlot(config.slotProps?.label)).children(item.label),
                    ...(item.value === undefined
                      ? []
                      : [
                          h.span
                            .pipe(applySlot(config.slotProps?.value, styles.value))
                            .children(item.value),
                        ]),
                  ),
                ...(item.description === undefined
                  ? []
                  : [
                      h.span
                        .pipe(applySlot(config.slotProps?.description, styles.description))
                        .children(item.description),
                    ]),
              ),
          ),
      ),
    );
