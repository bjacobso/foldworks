import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { segments } from "./segments";
import type { TextRange } from "./vocabulary";

export type HighlightTone = "neutral" | "info" | "success" | "warning" | "danger" | "muted";

/** UTF-16 offsets into the original text; keys must be unique within a view. */
export type HighlightRange<Message> = TextRange &
  Readonly<{
    key: string;
    tone?: HighlightTone;
    label?: string;
    onClick?: Message;
    tooltip?: string;
  }>;

export type HighlightedTextConfig<Message> = Readonly<{
  text: string;
  ranges?: ReadonlyArray<HighlightRange<Message>>;
  selectedKey?: string;
  label?: string;
}>;

const validRanges = <Message>(text: string, ranges: ReadonlyArray<HighlightRange<Message>>) =>
  ranges
    .filter(
      (range) =>
        Number.isFinite(range.from) &&
        Number.isFinite(range.to) &&
        range.to > range.from &&
        range.to > 0 &&
        range.from < text.length,
    )
    .map((range) => ({
      ...range,
      from: Math.max(0, Math.floor(range.from)),
      to: Math.min(text.length, Math.ceil(range.to)),
    }));

/** Narrowest covering range wins; ties use input order. */
export const innermostRange = <Message>(ranges: ReadonlyArray<HighlightRange<Message>>) =>
  ranges.reduce<HighlightRange<Message> | undefined>(
    (best, range) =>
      best === undefined || range.to - range.from < best.to - best.from ? range : best,
    undefined,
  );

/** Overlap-safe read-only text. Each actionable range has one keyboard stop. */
export const HighlightedText = {
  view: <Message>(
    config: HighlightedTextConfig<Message>,
    h: Html.H<Message>,
  ): View.Content<Message> => {
    const ranges = validRanges(config.text, config.ranges ?? []);
    const pieces = segments(config.text, { ranges });
    const first = new Map<string, number>();
    for (const piece of pieces) {
      const range = innermostRange(piece.covering.ranges);
      if (range !== undefined && !first.has(range.key)) first.set(range.key, piece.from);
    }
    const controls = ranges.filter((range) => range.onClick !== undefined && !first.has(range.key));
    let root = h.div.class("fw-highlighted-text");
    if (config.label !== undefined) {
      root = root.attr("aria-label", config.label);
    }
    return root.children(
      ...pieces.flatMap((piece): ReadonlyArray<View.Content<Message>> => {
        const range = innermostRange(piece.covering.ranges);
        const hidden = controls
          .filter((control) => Math.max(0, control.from) === piece.from)
          .map((control) =>
            h.button
              .attr("type", "button")
              .class("fw-highlighted-text__hidden-control")
              .attr("data-highlight-key", control.key)
              .on("click", control.onClick!)
              .attr(
                "aria-label",
                control.label ?? config.text.slice(Math.max(0, control.from), control.to),
              )
              .children(control.label ?? control.key),
          );
        if (range === undefined) return [...hidden, h.span.children(piece.text)];
        const selected = piece.covering.ranges.some((item) => item.key === config.selectedKey)
          ? "true"
          : "false";
        const buildMark = () => {
          let el = h.mark
            .class("fw-highlighted-text__range")
            .attr("data-highlight-key", range.key)
            .attr("data-tone", range.tone ?? "info")
            .attr("data-depth", String(piece.covering.ranges.length))
            .attr("data-selected", selected);
          if (range.tooltip !== undefined) {
            el = el.attr("aria-description", range.tooltip);
          }
          return el.children(piece.text);
        };
        const buildButton = () => {
          let el = h.span
            .class("fw-highlighted-text__range")
            .attr("data-highlight-key", range.key)
            .attr("data-tone", range.tone ?? "info")
            .attr("data-depth", String(piece.covering.ranges.length))
            .attr("data-selected", selected)
            .attr("role", "button")
            .attr("tabindex", first.get(range.key) === piece.from ? "0" : "-1")
            .attr("aria-label", range.label ?? config.text.slice(range.from, range.to))
            .attr("aria-pressed", range.key === config.selectedKey ? "true" : "false")
            .on("click", range.onClick!)
            .on(
              "keydown",
              ({ key }) => (key === "Enter" || key === " " ? range.onClick! : undefined),
              { preventDefault: true },
            );
          if (range.tooltip !== undefined) {
            el = el.attr("aria-description", range.tooltip);
          }
          return el.children(piece.text);
        };
        const paintedNode = range.onClick === undefined ? buildMark() : buildButton();
        return [
          ...hidden,
          range.tooltip === undefined
            ? paintedNode
            : h.span
                .class("fw-highlighted-text__group")
                .children(
                  paintedNode,
                  h.span
                    .class("fw-highlighted-text__tooltip")
                    .attr("role", "tooltip")
                    .attr("data-text-skip", "true")
                    .children(range.tooltip),
                ),
        ];
      }),
    );
  },
};

export type TextSnippet = Readonly<{
  from: number;
  to: number;
  text: string;
  leadingEllipsis: boolean;
  trailingEllipsis: boolean;
  /** Clipped ranges, still in original source coordinates (use `segments`' offset). */
  ranges: ReadonlyArray<TextRange>;
}>;

/** Keyword-in-context windows, merging touching neighbors. Context is in UTF-16 units. */
export const snippets = (
  text: string,
  ranges: ReadonlyArray<TextRange>,
  context = 40,
): ReadonlyArray<TextSnippet> => {
  const padding = Number.isFinite(context) ? Math.max(0, Math.floor(context)) : 40;
  const clipped = ranges
    .filter(
      (range) =>
        Number.isFinite(range.from) &&
        Number.isFinite(range.to) &&
        range.to > range.from &&
        range.from < text.length &&
        range.to > 0,
    )
    .map((range) => ({
      from: Math.max(0, Math.floor(range.from)),
      to: Math.min(text.length, Math.ceil(range.to)),
    }));
  const windows: Array<{ from: number; to: number }> = [];
  for (const range of [...clipped].sort((a, b) => a.from - b.from)) {
    const from = Math.max(0, range.from - padding);
    const to = Math.min(text.length, range.to + padding);
    const previous = windows.at(-1);
    if (previous !== undefined && from <= previous.to) previous.to = Math.max(previous.to, to);
    else windows.push({ from, to });
  }
  return windows.map(({ from, to }) => ({
    from,
    to,
    text: text.slice(from, to),
    leadingEllipsis: from > 0,
    trailingEllipsis: to < text.length,
    ranges: clipped.filter((range) => range.from < to && range.to > from),
  }));
};
