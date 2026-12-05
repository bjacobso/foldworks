import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

export type TextDiffPart = Readonly<{
  kind: "equal" | "addition" | "removal";
  text: string;
  /** UTF-16 offsets at the start of this part in each source. */
  oldFrom: number;
  newFrom: number;
}>;

export type DiffTextOptions = Readonly<{
  granularity?: "word" | "sentence";
  locale?: string;
  /** Bounds Myers' search memory/work. Larger changes fall back to a replacement. */
  maxSearchCells?: number;
}>;

import { myers } from "./myers";
type Edit = Readonly<{ kind: TextDiffPart["kind"]; text: string }>;
const tokenize = (text: string, options: DiffTextOptions): string[] =>
  options.granularity === "sentence"
    ? [
        ...new Intl.Segmenter(options.locale ?? "en", { granularity: "sentence" }).segment(text),
      ].map((part) => part.segment)
    : (text.match(/[\p{L}\p{N}\p{M}_]+|\s+|[^\p{L}\p{N}\p{M}_\s]/gu) ?? []);

/** Exact, whitespace-preserving prose diff. No inference of moved sentences. */
export const diffText = (
  oldText: string,
  newText: string,
  options: DiffTextOptions = {},
): readonly TextDiffPart[] => {
  const old = tokenize(oldText, options);
  const next = tokenize(newText, options);
  let start = 0;
  while (start < Math.min(old.length, next.length) && old[start] === next[start]) start++;
  let end = 0;
  while (
    end < Math.min(old.length, next.length) - start &&
    old[old.length - 1 - end] === next[next.length - 1 - end]
  )
    end++;
  const budget =
    options.maxSearchCells !== undefined && Number.isFinite(options.maxSearchCells)
      ? Math.max(0, Math.floor(options.maxSearchCells))
      : 1_000_000;
  const edits: Edit[] = [
    ...old.slice(0, start).map((text): Edit => ({ kind: "equal", text })),
    ...myers(old.slice(start, old.length - end), next.slice(start, next.length - end), budget),
    ...old.slice(old.length - end).map((text): Edit => ({ kind: "equal", text })),
  ];
  const parts: Array<{
    kind: TextDiffPart["kind"];
    text: string;
    oldFrom: number;
    newFrom: number;
  }> = [];
  let oldFrom = 0;
  let newFrom = 0;
  for (const edit of edits) {
    const previous = parts.at(-1);
    if (previous?.kind === edit.kind) previous.text += edit.text;
    else parts.push({ ...edit, oldFrom, newFrom });
    if (edit.kind !== "addition") oldFrom += edit.text.length;
    if (edit.kind !== "removal") newFrom += edit.text.length;
  }
  return parts;
};

export type ProseDiffConfig = Readonly<{
  oldText: string;
  newText: string;
  mode?: "inline" | "split";
  options?: DiffTextOptions;
  label?: string;
  oldLabel?: string;
  newLabel?: string;
}>;

export const ProseDiff = {
  view: <Message>(config: ProseDiffConfig, h: Html.H<Message>): View.Content<Message> => {
    const parts = diffText(config.oldText, config.newText, config.options);
    const content = (side?: "old" | "new"): ReadonlyArray<View.Content<Message>> =>
      parts
        .filter((part) =>
          side === "old"
            ? part.kind !== "addition"
            : side === "new"
              ? part.kind !== "removal"
              : true,
        )
        .map((part) =>
          part.kind === "addition"
            ? h.ins.class("fk-prose-diff__part").attr("data-kind", part.kind).children(part.text)
            : part.kind === "removal"
              ? h.del.class("fk-prose-diff__part").attr("data-kind", part.kind).children(part.text)
              : h.span
                  .class("fk-prose-diff__part")
                  .attr("data-kind", part.kind)
                  .children(part.text),
        );
    return h.section
      .class("fk-prose-diff")
      .attr("data-mode", config.mode ?? "inline")
      .attr("aria-label", config.label ?? "Text comparison")
      .children(
        ...(config.mode === "split"
          ? [
              h.div
                .class("fk-prose-diff__column")
                .children(
                  h.h3.children(config.oldLabel ?? "Original"),
                  h.div.class("fk-prose-diff__text").children(...content("old")),
                ),
              h.div
                .class("fk-prose-diff__column")
                .children(
                  h.h3.children(config.newLabel ?? "Revised"),
                  h.div.class("fk-prose-diff__text").children(...content("new")),
                ),
            ]
          : [h.div.class("fk-prose-diff__text").children(...content())]),
      );
  },
};
