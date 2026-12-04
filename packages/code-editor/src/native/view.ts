import {
  Completion,
  CompletionPopup,
  HoverPopup,
  diagnosticsAt,
  mostSevere,
  optionId,
  segments,
  type Diagnostic,
  type SemanticToken,
  type TextRange,
} from "@foldworks/text-intelligence";
import { Mount, type View } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { Highlight } from "../contracts";
import type { Model } from "./model";
import { Message, type Action } from "./message";
import { ObserveInput } from "./mount";
import { findMatches } from "./operations";
import { lineAt, type Line } from "./tokenize";

export const visibleLines = (model: Model): Readonly<{ from: number; to: number }> =>
  model.options.lineWrapping
    ? { from: 0, to: model.lines.length }
    : {
        from: Math.min(
          model.lines.length - 1,
          Math.max(0, Math.floor((model.viewport.top - 12) / 22) - 8),
        ),
        to: Math.min(
          model.lines.length,
          Math.ceil((model.viewport.top + model.viewport.height) / 22) + 8,
        ),
      };

export type ViewConfig<ParentMessage> = import("../contracts").ViewConfig<
  Model,
  Message,
  ParentMessage
>;

type Layers = Readonly<{
  semantic: readonly SemanticToken[];
  issues: readonly Diagnostic[];
  matches: readonly TextRange[];
  highlights: readonly Highlight[];
  hovered: readonly TextRange[];
}>;

const touching = <Range extends TextRange>(
  ranges: readonly Range[],
  from: number,
  to: number,
): readonly Range[] => ranges.filter((range) => range.to >= from && range.from <= to);

/** One line as styled pieces: lexical and host token kinds, problems, matches, highlights, and the hovered range. */
const paintedLine = <ParentMessage>(
  line: Line,
  start: number,
  layers: Layers,
  h: Html.H<ParentMessage>,
): readonly View.Content<ParentMessage>[] => {
  const end = start + line.text.length;
  const issues = touching(layers.issues, start, end);
  const pieces = segments(
    line.text,
    {
      lexical: line.tokens.map((token) => ({
        from: start + token.from,
        to: start + token.to,
        kind: token.kind,
      })),
      semantic: touching(layers.semantic, start, end),
      issues,
      matches: touching(layers.matches, start, end),
      highlights: touching(layers.highlights, start, end),
      hovered: touching(layers.hovered, start, end),
    },
    start,
  );
  // An empty range marks a point, such as a missing token, with a caret-sized mark.
  const point = (at: number): readonly View.Content<ParentMessage>[] =>
    issues.some((issue) => issue.from === issue.to && issue.from === at)
      ? [
          h.span
            .class("native-token--point-issue")
            .attr("data-text-skip", "true")
            .children("\u200b"),
        ]
      : [];
  const spans = pieces.flatMap((piece): readonly View.Content<ParentMessage>[] => {
    const semantic = piece.covering.semantic.at(-1);
    const issue = mostSevere(piece.covering.issues);
    const highlight = piece.covering.highlights[0];
    const classes = [
      `native-token--${piece.covering.lexical[0]?.kind ?? "plain"}`,
      ...(semantic === undefined ? [] : ["native-token--semantic"]),
      ...(issue === undefined ? [] : ["native-token--issue", `native-token--${issue.severity}`]),
      ...(piece.covering.matches.length > 0 ? ["native-token--match"] : []),
      ...(highlight === undefined ? [] : ["native-token--highlight"]),
      ...(piece.covering.hovered.length > 0 ? ["fw-text-hovered"] : []),
    ];
    let el = h.span.class(classes.join(" "));
    if (semantic !== undefined) {
      el = el.attr("data-kind", semantic.kind);
    }
    if (highlight?.kind !== undefined) {
      el = el.attr("data-highlight", highlight.kind);
    }
    return [...point(start + piece.from), el.children(piece.text)];
  });
  return [
    ...spans,
    ...point(end),
    ...(line.text.length ? [] : [h.span.attr("data-text-skip", "true").children("\u200b")]),
  ];
};

const quoted = (value: string): string => `"${value.replace(/["\\]/g, "\\$&")}"`;

const languageLabel = (languageId: string): string =>
  ({ json: "JSON", yaml: "YAML", typescript: "TypeScript", text: "Plain text" })[languageId] ??
  languageId;

export const view = <ParentMessage>(
  config: ViewConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const { model, label, toParentMessage, meta, showToolbar = true, showInspector = true } = config;
  const { from, to } = visibleLines(model);
  const activeLine = lineAt(model.starts, model.selection.head);
  const issues = model.diagnostics.flatMap((batch) =>
    batch.diagnostics.map((issue) => ({ ...issue, source: batch.source })),
  );
  const matches = model.search.open
    ? findMatches(model.document.text, model.search.query, model.search.caseSensitive)
    : [];
  const text = model.document.text;
  const caret = model.selection.head;
  const suggestions =
    model.completion === null ? [] : Completion.visible(model.completion, text, caret);
  const visibleRow = (offset: number): number | undefined => {
    const row = lineAt(model.starts, offset);
    return row >= from && row < to ? row : undefined;
  };
  const anchorAt = (offset: number, row: number) => ({
    selector: `[data-native-editor=${quoted(model.id)}] [data-native-line="${row}"]`,
    offset: offset - model.starts[row]!,
  });
  const completionRow = model.completion === null ? undefined : visibleRow(model.completion.from);
  const showsCompletion = suggestions.length > 0 && completionRow !== undefined;
  const hoverAnswer =
    model.hover === null
      ? null
      : (config.hover?.({
          offset: model.hover.offset,
          document: model.document,
          source: model.hover.source,
        }) ?? null);
  const hoverIssues = model.hover === null ? [] : diagnosticsAt(issues, model.hover.offset);
  // Nothing to say is no popup, even for a range the host claimed.
  const hoverRange =
    hoverAnswer?.content === null && hoverIssues.length === 0
      ? undefined
      : (hoverAnswer ?? mostSevere(hoverIssues));
  const hoverRow = hoverRange === undefined ? undefined : visibleRow(hoverRange.from);
  const highlights = config.highlights ?? [];
  const layers: Layers = {
    semantic: model.tokens,
    issues,
    matches: model.search.open ? matches : [],
    highlights,
    hovered: hoverRange === undefined || hoverRange.to <= hoverRange.from ? [] : [hoverRange],
  };
  const button = (text: string, message: Message, disabled = false): View.Content<ParentMessage> =>
    h.button
      .attr("type", "button")
      .class("native-editor__button")
      .on("click", toParentMessage(message))
      .attr("disabled", disabled ? "" : undefined)
      .children(text);
  const action = (text: string, act: Action, disabled = false) =>
    button(text, Message.Run({ action: act }), disabled);
  const headerMeta =
    meta === undefined
      ? `${languageLabel(model.document.languageId)}${model.options.readOnly ? " · Read only" : ""}`
      : meta;
  const goToLine = (): View.Content<ParentMessage> =>
    h.div.class("native-editor__go-to-line").children(
      "Line ",
      h.input
        .attr("type", "number")
        .attr("min", "1")
        .attr("max", String(model.lines.length))
        .attr("aria-label", `${label} go to line`)
        .value(model.goToLine)
        .on("input", ({ value }) => toParentMessage(Message.GoToLine({ value }))),
      action("Go", "goToLine"),
    );

  let textarea = h.textarea
    .attr("id", model.id)
    .class("native-editor__input")
    .attr("aria-label", label)
    .attr(
      "aria-describedby",
      `${model.id}-help${hoverRow === undefined ? "" : ` ${model.id}-hover`}`,
    )
    .attr("spellcheck", "false")
    .attr("autocapitalize", "off")
    .attr("autocomplete", "off")
    .attr("wrap", model.options.lineWrapping ? "soft" : "off")
    .attr("readonly", model.options.readOnly ? "" : undefined);

  if (showsCompletion) {
    textarea = textarea
      .attr("aria-autocomplete", "list")
      .attr("aria-controls", `${model.id}-completions`)
      .attr(
        "aria-activedescendant",
        optionId(
          `${model.id}-completions`,
          Math.min(model.completion!.index, suggestions.length - 1),
        ),
      );
  }

  textarea = textarea.onMount(ObserveInput({ model }).pipe(Mount.map(toParentMessage)));

  return h.section
    .key(model.id)
    .class("native-editor")
    .attr("data-native-editor", model.id)
    .attr("data-mode", model.options.theme)
    .style({ "--native-tab-size": String(model.options.tabSize) })
    .children(
      h.div
        .class("native-editor__heading")
        .children(
          h.strong.children(label),
          headerMeta === null ? null : h.span.children(headerMeta),
        ),
      showToolbar &&
        h.div
          .class("native-editor__tools")
          .attr("role", "group")
          .attr("aria-label", `${label} tools`)
          .children(
            ...(model.options.readOnly
              ? [button("Find", Message.OpenSearch({ open: !model.search.open })), goToLine()]
              : [
                  action("Undo", "undo", !model.past.length),
                  action("Redo", "redo", !model.future.length),
                  action("Indent", "indent"),
                  action("Outdent", "outdent"),
                  action("Toggle comment", "comment", model.document.languageId === "json"),
                  action("Duplicate", "duplicate"),
                  button("Find / replace", Message.OpenSearch({ open: !model.search.open })),
                  button("Suggest", Message.OpenCompletion({ open: model.completion === null })),
                  model.document.languageId === "json" ? action("Format JSON", "format") : null,
                ]),
          ),
      model.search.open &&
        h.div
          .key(`${model.id}-search`)
          .class("native-editor__search")
          .attr("role", "group")
          .attr("aria-label", `${label} search`)
          .children(
            h.input
              .attr("id", `${model.id}-find`)
              .attr("type", "text")
              .attr("aria-label", `${label} find`)
              .attr("placeholder", "Find text")
              .value(model.search.query)
              .on("input", ({ value }) => toParentMessage(Message.SearchQuery({ query: value }))),
            !model.options.readOnly &&
              h.input
                .attr("type", "text")
                .attr("aria-label", `${label} replace with`)
                .attr("placeholder", "Replace with")
                .value(model.search.replacement)
                .on("input", ({ value }) =>
                  toParentMessage(Message.SearchReplacement({ replacement: value })),
                ),
            h.span
              .attr("aria-live", "polite")
              .children(`${matches.length}${matches.length === 1000 ? "+" : ""} matches`),
            button(
              model.search.caseSensitive ? "Match case: on" : "Match case: off",
              Message.ToggleCase(),
            ),
            action("Previous", "findPrevious"),
            action("Next", "findNext"),
            !model.options.readOnly && action("Replace", "replace"),
            !model.options.readOnly && action("Replace all", "replaceAll"),
            button("Close search", Message.OpenSearch({ open: false })),
          ),
      h.div
        .key(`${model.id}-surface`)
        .class(
          "native-editor__surface",
          model.options.lineWrapping && "native-editor__surface--wrap",
        )
        .children(
          h.div
            .class("native-editor__gutter")
            .attr("aria-hidden", "true")
            .style(!model.options.lineNumbers ? { display: "none" } : {})
            .children(
              h.div
                .class("native-editor__gutter-lines")
                .style({ paddingTop: `${12 + from * 22}px` })
                .children(
                  model.lines.slice(from, to).map((_, index) => {
                    const row = from + index;
                    const hasIssue = issues.some(
                      (issue) => lineAt(model.starts, issue.from) === row,
                    );
                    return h.div
                      .attr("data-native-number", String(row))
                      .class(
                        row === activeLine && "native-editor__active-number",
                        hasIssue && "native-editor__issue-number",
                      )
                      .children(String(row + 1));
                  }),
                ),
            ),
          h.div.class("native-editor__text").children(
            h.div
              .class("native-editor__mirror")
              .attr("aria-hidden", "true")
              .children(
                h.div.style({ height: `${from * 22}px` }),
                ...model.lines.slice(from, to).map((line, index) => {
                  const row = from + index;
                  const lineStart = model.starts[row]!;
                  const highlight = touching(
                    highlights,
                    lineStart,
                    lineStart + line.text.length,
                  )[0];
                  let lineEl = h.div
                    .attr("data-native-line", String(row))
                    .class(
                      "native-editor__line",
                      row === activeLine && "native-editor__line--active",
                      highlight !== undefined && "native-editor__line--highlighted",
                    );
                  if (highlight?.kind !== undefined) {
                    lineEl = lineEl.attr("data-highlight", highlight.kind);
                  }
                  return lineEl.children(...paintedLine(line, lineStart, layers, h));
                }),
              ),
            textarea,
          ),
        ),
      showsCompletion &&
        CompletionPopup.view(
          {
            id: `${model.id}-completions`,
            items: suggestions,
            index: Math.min(model.completion!.index, suggestions.length - 1),
            query: Completion.query(model.completion!, text, caret),
            label: `${label} suggestions`,
            anchor: anchorAt(model.completion!.from, completionRow!),
            onChoose: (index) => toParentMessage(Message.ChooseCompletion({ index })),
          },
          h,
        ),
      hoverRange !== undefined &&
        hoverRow !== undefined &&
        HoverPopup.view(
          {
            id: `${model.id}-hover`,
            anchor: anchorAt(hoverRange.from, hoverRow),
            diagnostics: hoverIssues,
            content: hoverAnswer?.content ?? null,
          },
          h,
        ),
      h.div
        .key(`${model.id}-status`)
        .class("native-editor__status")
        .children(
          h.span.children(
            `Ln ${activeLine + 1}, Col ${model.selection.head - model.starts[activeLine]! + 1}`,
          ),
          h.span
            .attr("id", `${model.id}-help`)
            .class("native-editor__help")
            .children(
              model.options.readOnly ? "Read only" : "Tab moves focus · Ctrl/Cmd + ] indents",
            ),
          (!showToolbar || !model.options.readOnly) && goToLine(),
          h.span
            .attr("aria-live", "polite")
            .children(model.composing ? "Composing…" : `${issues.length} problems`),
        ),
      issues.length > 0 &&
        h.ul
          .class("native-editor__problems")
          .attr("aria-label", `${label} problems`)
          .children(
            issues.map((issue) =>
              h.li.children(
                button(
                  `${issue.severity} · ${lineAt(model.starts, issue.from) + 1}:${issue.from - model.starts[lineAt(model.starts, issue.from)]! + 1} · ${issue.message}`,
                  Message.Reveal({ selection: { anchor: issue.from, head: issue.to } }),
                ),
              ),
            ),
          ),
      Boolean(model.error) &&
        h.p.class("native-editor__error").attr("role", "alert").children(model.error),
      showInspector &&
        h.details
          .class("native-editor__inspector")
          .children(
            h.summary.children("Explore editor state"),
            h.dl.children(
              h.dt.children("Document"),
              h.dd.children(
                `${model.document.text.length.toLocaleString()} UTF-16 units · revision ${model.document.revision}`,
              ),
              h.dt.children("Selection"),
              h.dd.children(`anchor ${model.selection.anchor} → head ${model.selection.head}`),
              h.dt.children("Renderer"),
              h.dd.children(
                `${to - from} of ${model.lines.length} lines · ${model.options.lineWrapping ? "wrapped layout" : "visible lines + overscan"}`,
              ),
              h.dt.children("Undo / redo"),
              h.dd.children(
                `${model.past.length} / ${model.future.length} groups · reversible range edits`,
              ),
              h.dt.children("Highlighting"),
              h.dd.children("Incremental line lexer · cached until lexical state changes"),
            ),
          ),
    );
};
