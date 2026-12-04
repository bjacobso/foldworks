import { Mount, type View } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { Model } from "./model";
import { Message, type Action } from "./message";
import { ObserveInput } from "./mount";
import { completions, findMatches } from "./operations";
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

const paintedLine = <ParentMessage>(
  line: Line,
  start: number,
  issues: readonly { from: number; to: number; severity: string }[],
  matches: readonly { from: number; to: number }[],
  h: Html.H<ParentMessage>,
): readonly View.Content<ParentMessage>[] => {
  const ends = new Set([0, line.text.length]);
  for (const token of line.tokens) {
    ends.add(token.from);
    ends.add(token.to);
  }
  for (const range of [...issues, ...matches]) {
    if (range.to >= start && range.from <= start + line.text.length) {
      ends.add(Math.max(0, range.from - start));
      ends.add(Math.min(line.text.length, range.to - start));
    }
  }
  const positions = [...ends].sort((a, b) => a - b);
  const spans: View.Content<ParentMessage>[] = [];
  positions.forEach((from, index) => {
    if (issues.some((issue) => issue.from === issue.to && issue.from === start + from)) {
      spans.push(h.span.class("native-token--point-issue").children("\u200b"));
    }
    if (index === positions.length - 1) return;
    const to = positions[index + 1]!;
    const token = line.tokens.find((token) => token.from <= from && token.to > from);
    const issue = issues.find((issue) => issue.from < start + to && issue.to > start + from);
    const match = matches.some((match) => match.from < start + to && match.to > start + from);
    const classes = [
      `native-token--${token?.kind ?? "plain"}`,
      ...(issue ? ["native-token--issue", `native-token--${issue.severity}`] : []),
      ...(match ? ["native-token--match"] : []),
    ];
    spans.push(h.span.class(classes.join(" ")).children(line.text.slice(from, to)));
  });
  if (!line.text.length) spans.push(h.span.children("\u200b"));
  return spans;
};

export const view = <ParentMessage>(
  { model, label, toParentMessage, showInspector = true }: ViewConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const { from, to } = visibleLines(model);
  const activeLine = lineAt(model.starts, model.selection.head);
  const issues = model.diagnostics.flatMap((batch) =>
    batch.diagnostics.map((issue) => ({ ...issue, source: batch.source })),
  );
  const matches = model.search.open
    ? findMatches(model.document.text, model.search.query, model.search.caseSensitive)
    : [];
  const choices = model.completion.open
    ? completions(model.document.text, model.selection)
    : { from: 0, items: [] };
  const button = (text: string, message: Message, disabled = false): View.Content<ParentMessage> =>
    h.button
      .attr("type", "button")
      .class("native-editor__button")
      .on("click", toParentMessage(message))
      .attr("disabled", disabled ? "" : undefined)
      .children(text);
  const action = (text: string, act: Action, disabled = false) =>
    button(text, Message.Run({ action: act }), disabled);

  let textarea = h.textarea
    .attr("id", model.id)
    .class("native-editor__input")
    .attr("aria-label", label)
    .attr("aria-describedby", `${model.id}-help`)
    .attr("spellcheck", "false")
    .attr("autocapitalize", "off")
    .attr("autocomplete", "off")
    .attr("wrap", model.options.lineWrapping ? "soft" : "off")
    .attr("readonly", model.options.readOnly ? "" : undefined);

  if (model.completion.open && choices.items.length) {
    textarea = textarea
      .attr("aria-controls", `${model.id}-completions`)
      .attr("aria-activedescendant", `${model.id}-choice-${model.completion.index}`);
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
          h.span.children(
            `${model.document.languageId} · Effect UI native${model.options.readOnly ? " · Read only" : ""}`,
          ),
        ),
      h.div
        .class("native-editor__tools")
        .attr("role", "group")
        .attr("aria-label", `${label} tools`)
        .children(
          action("Undo", "undo", !model.past.length || model.options.readOnly),
          action("Redo", "redo", !model.future.length || model.options.readOnly),
          action("Indent", "indent", model.options.readOnly),
          action("Outdent", "outdent", model.options.readOnly),
          action(
            "Toggle comment",
            "comment",
            model.options.readOnly || model.document.languageId === "json",
          ),
          action("Duplicate", "duplicate", model.options.readOnly),
          button("Find / replace", Message.OpenSearch({ open: !model.search.open })),
          button(
            "Suggest",
            Message.OpenCompletion({ open: !model.completion.open }),
            model.options.readOnly,
          ),
          model.document.languageId === "json" &&
            action("Format JSON", "format", model.options.readOnly),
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
            h.input
              .attr("type", "text")
              .attr("aria-label", `${label} replace with`)
              .attr("placeholder", "Replace with")
              .value(model.search.replacement)
              .on("input", ({ value }) =>
                toParentMessage(Message.SearchReplacement({ replacement: value })),
              ),
            button(
              model.search.caseSensitive ? "Match case: on" : "Match case: off",
              Message.ToggleCase(),
            ),
            action("Previous", "findPrevious"),
            action("Next", "findNext"),
            action("Replace", "replace", model.options.readOnly),
            action("Replace all", "replaceAll", model.options.readOnly),
            h.span
              .attr("aria-live", "polite")
              .children(`${matches.length}${matches.length === 1000 ? "+" : ""} matches`),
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
                  return h.div
                    .attr("data-native-line", String(row))
                    .class(
                      "native-editor__line",
                      row === activeLine && "native-editor__line--active",
                    )
                    .children(
                      paintedLine(
                        line,
                        model.starts[row]!,
                        issues,
                        model.search.open ? matches : [],
                        h,
                      ),
                    );
                }),
              ),
            textarea,
          ),
        ),
      model.completion.open &&
        h.div
          .key(`${model.id}-completion`)
          .class("native-editor__completion")
          .children(
            h.span.children("Suggestions · Ctrl+Space · arrows + Enter"),
            h.ul
              .attr("id", `${model.id}-completions`)
              .attr("role", "listbox")
              .attr("aria-label", `${label} suggestions`)
              .children(
                choices.items.map((choice, index) =>
                  h.li
                    .attr("id", `${model.id}-choice-${index}`)
                    .attr("role", "option")
                    .attr("aria-selected", index === model.completion.index ? "true" : "false")
                    .children(button(choice, Message.ChooseCompletion({ index }))),
                ),
              ),
            !choices.items.length && h.span.children("No matching words."),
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
            .children(
              model.options.readOnly ? "Read only" : "Tab moves focus · Ctrl/Cmd + ] indents",
            ),
          h.span
            .attr("aria-live", "polite")
            .children(model.composing ? "Composing…" : `${issues.length} problems`),
          h.label.children(
            "Line ",
            h.input
              .attr("type", "number")
              .attr("min", "1")
              .attr("max", String(model.lines.length))
              .attr("aria-label", `${label} go to line`)
              .value(model.goToLine)
              .on("input", ({ value }) => toParentMessage(Message.GoToLine({ value }))),
            action("Go", "goToLine"),
          ),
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
