import type { SemanticToken } from "@foldworks/text-intelligence";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { contextGaps, type DiffGap } from "./anchors";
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
import { diffText } from "./prose";

export type DiffLineRef = DiffSelection;
export type Highlight = SemanticToken;
export type DiffAnnotation = DiffSelectionRange &
  Readonly<{ tone: "info" | "warning" | "danger" | "success"; label: string; message?: string }>;

export type ViewConfig<Message> = Readonly<{
  file: DiffFile;
  onExpandGap?: (gap: DiffGap) => Message;
  lineWidgets?: (line: DiffLineRef) => View.Content<Message> | undefined;
  annotations?: readonly DiffAnnotation[];
  highlight?: (content: string, language: string) => readonly Highlight[];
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
  config?: ViewConfig<Message>,
): readonly View.Content<Message>[] => {
  if (config?.highlight) {
    const result: View.Content<Message>[] = [];
    let cursor = 0;
    for (const token of [...config.highlight(content, config.file.language)].sort(
      (a, b) => a.from - b.from,
    )) {
      if (
        !Number.isInteger(token.from) ||
        !Number.isInteger(token.to) ||
        token.from < cursor ||
        token.to <= token.from ||
        token.to > content.length
      )
        continue;
      result.push(h.span.children(content.slice(cursor, token.from)));
      result.push(
        h.span
          .class(`fk-diff-viewer__token fk-diff-viewer__token--${token.kind}`)
          .children(content.slice(token.from, token.to)),
      );
      cursor = token.to;
    }
    result.push(h.span.children(content.slice(cursor)));
    return result;
  }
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

export const lineGutterId = (ref: DiffLineRef): string =>
  `diff-${encodeURIComponent(ref.path)}-${ref.side}-${ref.line}`;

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
  const annotations = (config.annotations ?? []).filter((a) =>
    selectionContains(a, config.file.path, side, line),
  );

  let button = h.button
    .id(lineGutterId(selection))
    .attr("data-annotation-tone", annotations[0]?.tone ?? "")
    .attr("type", "button")
    .class("fk-diff-viewer__gutter")
    .attr("data-selected", selected ? "true" : "false")
    .attr(
      "aria-label",
      `${selected ? "Selected" : "Comment on"} ${side === "old" ? "old" : "new"} line ${line}${annotations.map((a) => `, ${a.label}`).join("")}`,
    );

  const lastAnnotation = annotations.at(-1);
  if (lastAnnotation !== undefined) {
    button = button.attr(
      "title",
      `${lastAnnotation.label}${lastAnnotation.message ? `: ${lastAnnotation.message}` : ""}`,
    );
  }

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

const lineContent = <Message>(
  config: ViewConfig<Message>,
  line: DiffLine,
  h: Html.H<Message>,
  paired?: DiffLine,
): readonly View.Content<Message>[] => {
  if (line.kind === "context" || !paired) return highlighted(line.content, h, config);
  const tokens = config.highlight?.(line.content, config.file.language);
  return diffText(
    line.kind === "deletion" ? line.content : paired.content,
    line.kind === "addition" ? line.content : paired.content,
  )
    .filter((part) =>
      line.kind === "deletion" ? part.kind !== "addition" : part.kind !== "removal",
    )
    .map((part) => {
      const from = line.kind === "deletion" ? part.oldFrom : part.newFrom;
      const fragmentConfig = tokens
        ? {
            ...config,
            highlight: () =>
              tokens
                .filter((token) => token.to > from && token.from < from + part.text.length)
                .map((token) => ({
                  ...token,
                  from: Math.max(0, token.from - from),
                  to: Math.min(part.text.length, token.to - from),
                })),
          }
        : config;
      return part.kind === "equal"
        ? h.span.children(...highlighted(part.text, h, fragmentConfig))
        : part.kind === "addition"
          ? h.ins.children(part.text)
          : h.del.children(part.text);
    });
};

const widgets = <Message>(
  config: ViewConfig<Message>,
  line: DiffLine,
  h: Html.H<Message>,
  side?: DiffSide,
): readonly View.Content<Message>[] => {
  const refs = [
    ...(side !== "new" && line.oldLine !== null
      ? [{ path: config.file.path, side: "old" as const, line: line.oldLine }]
      : []),
    ...(side !== "old" && line.newLine !== null
      ? [{ path: config.file.path, side: "new" as const, line: line.newLine }]
      : []),
  ];
  return refs.flatMap((ref): ReadonlyArray<View.Content<Message>> => {
    const widget = config.lineWidgets?.(ref);
    const annotations = (config.annotations ?? []).filter(
      (a) => a.path === ref.path && a.side === ref.side && a.endLine === ref.line,
    );
    return [
      ...annotations.map((a) =>
        h.div
          .class("fk-diff-viewer__annotation")
          .attr("data-tone", a.tone)
          .children(a.label, a.message ? `: ${a.message}` : null),
      ),
      ...(widget !== undefined ? [h.div.class("fk-diff-viewer__widget").children(widget)] : []),
    ];
  });
};

const unifiedLine = <Message>(
  config: ViewConfig<Message>,
  line: DiffLine,
  h: Html.H<Message>,
  paired?: DiffLine,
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
      h.code.class("fk-diff-viewer__code").children(...lineContent(config, line, h, paired)),
      number !== null && h.span.class("fk-diff-viewer__sr-only").children(`${side} line ${number}`),
    );
};

const splitCell = <Message>(
  config: ViewConfig<Message>,
  line: DiffLine | undefined,
  side: DiffSide,
  h: Html.H<Message>,
  paired?: DiffLine,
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
      h.code.class("fk-diff-viewer__code").children(...lineContent(config, line, h, paired)),
    );
};

export const view = <Message>(
  config: ViewConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const pairs = new Map<DiffLine, DiffLine>();
  for (const hunk of config.file.hunks) {
    for (const row of splitRows(hunk)) {
      if (row.left?.kind === "deletion" && row.right?.kind === "addition") {
        pairs.set(row.left, row.right);
        pairs.set(row.right, row.left);
      }
    }
  }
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
      : config.file.hunks.flatMap((hunk) => {
          const expandable = contextGaps(config.file).find((g) => g.beforeHunkId === hunk.id);
          const hidden = expandable?.count ?? 0;
          const gap =
            hidden > 0
              ? [
                  h.div
                    .class("fk-diff-viewer__gap")
                    .children(
                      config.onExpandGap && expandable
                        ? h.button
                            .attr("type", "button")
                            .on("click", config.onExpandGap(expandable))
                            .children(`Expand ${hidden} unchanged lines`)
                        : `⋯ ${hidden} unchanged ${hidden === 1 ? "line" : "lines"}`,
                    ),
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
              ? hunk.lines.flatMap((line) => [
                  unifiedLine({ ...config, threads: markers }, line, h, pairs.get(line)),
                  ...widgets(config, line, h),
                ])
              : splitRows(hunk).flatMap((row) => [
                  h.div
                    .class("fk-diff-viewer__split-row")
                    .children(
                      splitCell(
                        { ...config, threads: markers },
                        row.left,
                        "old",
                        h,
                        row.left ? pairs.get(row.left) : undefined,
                      ),
                      splitCell(
                        { ...config, threads: markers },
                        row.right,
                        "new",
                        h,
                        row.right ? pairs.get(row.right) : undefined,
                      ),
                    ),
                  ...(row.left ? widgets(config, row.left, h, "old") : []),
                  ...(row.right ? widgets(config, row.right, h, "new") : []),
                ]);
          return [...gap, header, ...content];
        }),
  );
};
