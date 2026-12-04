import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import {
  adjacentSelectableLine,
  normalizeSelection,
  selectionContains,
  splitRows,
  type DiffFile,
  type DiffLine,
  type DiffSelection,
  type DiffSelectionRange,
  type DiffSide,
  type DiffThreadMarker,
  type DiffViewMode,
} from "./core";

export type ViewConfig<Message> = Readonly<{
  file: DiffFile;
  mode?: DiffViewMode;
  selectedRange?: DiffSelectionRange;
  threads?: readonly DiffThreadMarker[];
  reviewed?: boolean;
  onSelectLine?: (selection: DiffSelection) => Message;
  onStartSelection?: (selection: DiffSelection) => Message;
  onExtendSelection?: (selection: DiffSelection, method: "Pointer" | "Keyboard") => Message;
  onEndSelection?: () => Message;
  onCancelSelection?: () => Message;
  onReviewedChange?: (reviewed: boolean) => Message;
}>;

const tokenPattern =
  /(\/\/.*$|\/\*.*?\*\/|`(?:\\.|[^`])*`|'(?:\\.|[^'])*'|"(?:\\.|[^"])*"|\b(?:const|let|var|function|return|if|else|for|while|type|interface|export|import|from|async|await|new|class|extends|true|false|null|undefined)\b|\b\d+(?:\.\d+)?\b|\b[A-Z][A-Za-z0-9_]*\b)/gm;

const highlighted = <Message>(
  content: string,
  h: Html.H<Message>,
): readonly View.Content<Message>[] => {
  const result: View.Content<Message>[] = [];
  let cursor = 0;
  for (const match of content.matchAll(tokenPattern)) {
    const index = match.index;
    if (index > cursor) result.push(h.span.children(content.slice(cursor, index)));
    const value = match[0];
    const kind =
      value.startsWith("//") || value.startsWith("/*")
        ? "comment"
        : value.startsWith("'") || value.startsWith('"') || value.startsWith("`")
          ? "string"
          : /^\d/.test(value)
            ? "number"
            : /^[A-Z]/.test(value)
              ? "type"
              : "keyword";
    result.push(
      h.span.class(`fk-diff-viewer__token fk-diff-viewer__token--${kind}`).children(value),
    );
    cursor = index + value.length;
  }
  if (cursor < content.length) result.push(h.span.children(content.slice(cursor)));
  return result.length === 0 ? [h.span.children(content || " ")] : result;
};

const markerCount = (
  markers: readonly DiffThreadMarker[],
  path: string,
  side: DiffSide,
  line: number,
): number =>
  markers
    .filter((marker) => {
      const range = normalizeSelection(marker);
      return (
        range.path === path &&
        range.side === side &&
        range.endLine === line &&
        marker.resolved !== true
      );
    })
    .reduce((sum, marker) => sum + marker.count, 0);

const gutter = <Message>(
  config: ViewConfig<Message>,
  side: DiffSide,
  line: number | null,
  h: Html.H<Message>,
): View.Content<Message> => {
  if (line === null) return h.span.class("fk-diff-viewer__gutter fk-diff-viewer__gutter--empty");
  const selection = { path: config.file.path, side, line } as const;
  const selected = selectionContains(config.selectedRange, selection.path, side, line);
  const count = markerCount(config.threads ?? [], config.file.path, side, line);
  const selectionEnd =
    config.selectedRange?.path === selection.path && config.selectedRange.side === side
      ? config.selectedRange.endLine
      : line;

  let button = h.button
    .attr("type", "button")
    .class("fk-diff-viewer__gutter")
    .attr("data-selected", selected ? "true" : "false")
    .attr(
      "aria-label",
      `${selected ? "Selected" : "Comment on"} ${side === "old" ? "old" : "new"} line ${line}`,
    );

  if (config.onSelectLine === undefined && config.onStartSelection === undefined) {
    button = button.attr("disabled", "");
  } else {
    if (config.onSelectLine !== undefined) {
      button = button.on("click", config.onSelectLine(selection));
    }
    if (config.onStartSelection !== undefined) {
      button = button.on("mousedown", config.onStartSelection(selection));
    }
    if (config.onExtendSelection !== undefined) {
      const onExtend = config.onExtendSelection;
      button = button.on("pointermove", onExtend(selection, "Pointer")).on(
        "keydown",
        ({ key, shift }) => {
          if (key === "Escape" && config.onCancelSelection !== undefined) {
            return config.onCancelSelection();
          }
          if (!shift || (key !== "ArrowUp" && key !== "ArrowDown")) return undefined;
          const target = adjacentSelectableLine(
            config.file,
            side,
            selectionEnd,
            key === "ArrowUp" ? "Previous" : "Next",
          );
          return target === undefined
            ? undefined
            : onExtend({ ...selection, line: target }, "Keyboard");
        },
        { preventDefault: true },
      );
    }
  }

  return button.children(
    h.span.class("fk-diff-viewer__add-comment").attr("aria-hidden", "true").children("+"),
    h.span.class("fk-diff-viewer__line-number").children(String(line)),
    count > 0 &&
      h.span
        .class("fk-diff-viewer__thread-count")
        .attr("aria-label", `${count} open comments`)
        .children(String(count)),
  );
};

const unifiedLine = <Message>(
  config: ViewConfig<Message>,
  line: DiffLine,
  h: Html.H<Message>,
): View.Content<Message> => {
  const side: DiffSide = line.kind === "deletion" ? "old" : "new";
  const number = side === "old" ? line.oldLine : line.newLine;
  return h.div
    .class(`fk-diff-viewer__line fk-diff-viewer__line--${line.kind}`)
    .attr("data-line-kind", line.kind)
    .attr(
      "data-selected",
      number !== null && selectionContains(config.selectedRange, config.file.path, side, number)
        ? "true"
        : "false",
    )
    .children(
      gutter(config, "old", line.oldLine, h),
      gutter(config, "new", line.newLine, h),
      h.span
        .class("fk-diff-viewer__prefix")
        .attr("aria-hidden", "true")
        .children(line.kind === "addition" ? "+" : line.kind === "deletion" ? "−" : " "),
      h.code.class("fk-diff-viewer__code").children(highlighted(line.content, h)),
      number !== null && h.span.class("fk-diff-viewer__sr-only").children(`${side} line ${number}`),
    );
};

const splitCell = <Message>(
  config: ViewConfig<Message>,
  line: DiffLine | undefined,
  side: DiffSide,
  h: Html.H<Message>,
): View.Content<Message> => {
  if (line === undefined) {
    return h.div
      .class("fk-diff-viewer__split-cell fk-diff-viewer__split-cell--empty")
      .children(gutter(config, side, null, h));
  }
  const number = side === "old" ? line.oldLine : line.newLine;
  return h.div
    .class(`fk-diff-viewer__split-cell fk-diff-viewer__split-cell--${line.kind}`)
    .attr(
      "data-selected",
      number !== null && selectionContains(config.selectedRange, config.file.path, side, number)
        ? "true"
        : "false",
    )
    .children(
      gutter(config, side, number, h),
      h.span
        .class("fk-diff-viewer__prefix")
        .attr("aria-hidden", "true")
        .children(line.kind === "addition" ? "+" : line.kind === "deletion" ? "−" : " "),
      h.code.class("fk-diff-viewer__code").children(highlighted(line.content, h)),
    );
};

const hiddenLinesBefore = (file: DiffFile, hunkIndex: number): number => {
  const current = file.hunks[hunkIndex];
  if (current === undefined) return 0;
  if (hunkIndex === 0) return Math.max(0, Math.min(current.oldStart, current.newStart) - 1);
  const previous = file.hunks[hunkIndex - 1]!;
  return Math.max(
    0,
    Math.min(
      current.oldStart - (previous.oldStart + previous.oldCount),
      current.newStart - (previous.newStart + previous.newCount),
    ),
  );
};

export const view = <Message>(
  config: ViewConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const mode = config.mode ?? "Unified";
  const markers = config.threads ?? [];

  let section = h.section
    .class("fk-diff-viewer")
    .attr("data-mode", mode.toLowerCase())
    .attr("aria-label", `Changes in ${config.file.path}`);

  if (config.onEndSelection !== undefined) {
    section = section
      .on("mouseup", config.onEndSelection())
      .on("pointerleave", config.onEndSelection());
  }

  return section.children(
    h.header.class("fk-diff-viewer__header").children(
      h.div.class("fk-diff-viewer__file").children(
        h.span
          .class("fk-diff-viewer__status")
          .attr("data-status", config.file.status)
          .children(
            config.file.status === "added"
              ? "A"
              : config.file.status === "deleted"
                ? "D"
                : config.file.status === "renamed"
                  ? "R"
                  : "M",
          ),
        h.strong.children(config.file.path.split("/").pop() ?? config.file.path),
        h.span
          .class("fk-diff-viewer__path")
          .children(
            config.file.path.includes("/")
              ? config.file.path.slice(0, config.file.path.lastIndexOf("/"))
              : "Repository root",
          ),
      ),
      h.div.class("fk-diff-viewer__meta").children(
        h.span.class("fk-diff-viewer__additions").children(`+${config.file.additions}`),
        h.span.class("fk-diff-viewer__deletions").children(`−${config.file.deletions}`),
        config.onReviewedChange !== undefined &&
          h.button
            .attr("type", "button")
            .class("fk-diff-viewer__reviewed")
            .attr("data-checked", config.reviewed === true ? "true" : "false")
            .on("click", config.onReviewedChange(config.reviewed !== true))
            .attr(
              "aria-label",
              `${config.reviewed === true ? "Unmark" : "Mark"} ${config.file.path} as viewed`,
            )
            .children(config.reviewed === true ? "✓ Viewed" : "Mark viewed"),
      ),
    ),
    config.file.status === "binary"
      ? h.div
          .class("fk-diff-viewer__empty")
          .children("Binary file changed. Preview is not available.")
      : config.file.hunks.flatMap((hunk, hunkIndex) => {
          const hidden = hiddenLinesBefore(config.file, hunkIndex);
          const gap =
            hidden > 0
              ? [
                  h.div
                    .class("fk-diff-viewer__gap")
                    .children(`⋯ ${hidden} unchanged ${hidden === 1 ? "line" : "lines"}`),
                ]
              : [];
          const header = h.div
            .class("fk-diff-viewer__hunk-header")
            .children(
              h.code.children(hunk.header.replace(/\s+@@.*$/, " @@")),
              h.span.children(hunk.label || "Changed block"),
            );
          const content =
            mode === "Unified"
              ? hunk.lines.map((line) => unifiedLine({ ...config, threads: markers }, line, h))
              : splitRows(hunk).map((row) =>
                  h.div
                    .class("fk-diff-viewer__split-row")
                    .children(
                      splitCell({ ...config, threads: markers }, row.left, "old", h),
                      splitCell({ ...config, threads: markers }, row.right, "new", h),
                    ),
                );
          return [...gap, header, ...content];
        }),
  );
};
