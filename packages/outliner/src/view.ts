import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import {
  Completion,
  CompletionPopup,
  HoverPopup,
  diagnosticsAt,
  optionId,
  mostSevere,
  segments,
  type CompletionItem,
  type Diagnostic,
  type Hover,
  type HoverSource,
} from "@foldworks/text-intelligence";

import { Message } from "./message";
import { domIds, type Model } from "./model";
import { INDENT, MODEL_PROPERTY, POLICY_PROPERTY, Surface } from "./mount";
import type { Policy } from "./policy";
import { ancestors, find, walk, type Item, type Row } from "./outline";
import { rowsOf, selectedIds } from "./selectors";

export type ViewInputs = Policy &
  Readonly<{
    /** Accessible name for the tree. Defaults to "Outline". */
    label?: string;
    /** Shows a checkbox before each item. Items can be marked done either way. */
    showCheckboxes?: boolean;
    /** Shows the breadcrumb trail and title while an item is hoisted. Defaults to true. */
    showBreadcrumbs?: boolean;
    /** Label for the button shown when the outline is empty. */
    emptyLabel?: string;
    /** Spell-checks item text. Defaults to true; turn it off for code. */
    spellcheck?: boolean;
    /** Per-item styling, keyed by item id. */
    decorations?: Readonly<Record<string, RowDecoration>>;
    /** Trailing content for a row, such as a value or a status. Built in the host's boundary. */
    rowAccessory?: (row: Row) => View.Content<Message> | null;
    /**
     * Information about the text under the pointer, or at the caret after
     * Ctrl+Shift+Space. Return the range it describes and content built in the
     * host's boundary, or `null` for nothing. Row diagnostics at the offset are
     * shown with it.
     */
    hover?: (request: HoverRequest) => Hover<Message> | null;
    /**
     * Ghost children for a parent, or for the top level when `parentId` is the
     * hoisted item or `null`. They are not part of the document; choosing or
     * typing into one creates a real item.
     */
    placeholders?: (parentId: string | null) => ReadonlyArray<Placeholder>;
    /**
     * A view of a folded item's children, such as a diagram or a summary, shown
     * under its row instead of nothing. Unfolding the item edits the children
     * as rows again. Built in the host's boundary.
     */
    foldedView?: (row: Row) => FoldedView | null;
  }>;

/** A host's view of a folded item's children. `label` names its group for assistive technology. */
export type FoldedView = Readonly<{ label: string; content: View.Content<Message> }>;

/** A ghost child that is not part of the document, such as “add step”. */
export type Placeholder = Readonly<{
  /** Identifies the placeholder among its parent's, and comes back in `FilledPlaceholder`. */
  key: string;
  /** Shown in place of text, after a “+”. */
  label: string;
  /** The text a new item starts with. Defaults to empty. */
  text?: string;
  /** Where the caret lands in `text`. Defaults to its end. */
  caret?: number;
  /** Position among the parent's children. Defaults to after the last one. */
  index?: number;
}>;

type Entry =
  | Readonly<{ _tag: "Row"; row: Row; first: boolean }>
  | Readonly<{
      _tag: "Placeholder";
      parentId: string | null;
      depth: number;
      index: number;
      placeholder: Placeholder;
    }>;

/** Visible rows in order, with each parent's placeholders among or after its children. */
const entriesOf = (
  scopeId: string | null,
  rows: ReadonlyArray<Row>,
  placeholders: ViewInputs["placeholders"],
): ReadonlyArray<Entry> => {
  const first = rows[0]?.id;
  if (placeholders === undefined) {
    return rows.map((row) => ({ _tag: "Row", row, first: row.id === first }));
  }
  const children = new Map<string | null, Row[]>();
  for (const row of rows) children.set(row.parentId, [...(children.get(row.parentId) ?? []), row]);
  const result: Entry[] = [];
  const emit = (parentId: string | null, depth: number) => {
    const kids = children.get(parentId) ?? [];
    const ghosts = placeholders(parentId).map((placeholder) => ({
      placeholder,
      index: Math.max(0, Math.min(placeholder.index ?? kids.length, kids.length)),
    }));
    const place = (index: number) => {
      for (const ghost of ghosts) {
        if (ghost.index === index) result.push({ _tag: "Placeholder", parentId, depth, ...ghost });
      }
    };
    kids.forEach((row, index) => {
      place(index);
      result.push({ _tag: "Row", row, first: row.id === first });
      if (!(row.hasChildren && row.collapsed)) emit(row.id, depth + 1);
    });
    place(kids.length);
  };
  emit(scopeId, 0);
  return result;
};

/** What a hover asks about: a character of an item's text. */
export type HoverRequest = Readonly<{
  id: string;
  offset: number;
  text: string;
  source: HoverSource;
}>;

/** A run of an item's text, painted with `data-kind` so a stylesheet can color it. */
export type TextSpan = Readonly<{ text: string; kind?: string }>;

export type RowDecoration = Readonly<{
  /**
   * Styled runs that spell the item's text exactly. They are painted beneath
   * the editable text, which keeps native caret, selection, and input. Spans
   * that no longer match the text, for example mid-keystroke, are ignored.
   */
  spans?: ReadonlyArray<TextSpan>;
  /** Exposed as `data-tone` on the row, for marking errors, changes, and the like. */
  tone?: string;
  /** Text shown in place of the bullet. The bullet still drags and hoists. */
  marker?: string;
  /** Styled runs painted after the text, outside the editable value. Shown with `spans`. */
  suffix?: ReadonlyArray<TextSpan>;
  /** Problems with ranges of the text, underlined and shown on hover. */
  diagnostics?: ReadonlyArray<Diagnostic>;
}>;

/** The hover being shown: its row, the range it describes, and what to say. */
type ShownHover = Readonly<{
  id: string;
  from: number;
  to: number;
  diagnostics: ReadonlyArray<Diagnostic>;
  content: View.Content<Message> | null;
}>;

const quoted = (value: string): string => `"${value.replace(/["\\]/g, "\\$&")}"`;

/** Finds an item's painted text, for anchoring popups to it. */
export const mirrorSelector = (modelId: string, id: string): string =>
  `[data-outliner=${quoted(modelId)}] [data-outline-mirror=${quoted(id)}]`;

const validDiagnostics = (
  text: string,
  diagnostics: ReadonlyArray<Diagnostic> | undefined,
): ReadonlyArray<Diagnostic> =>
  (diagnostics ?? []).filter(
    (diagnostic) =>
      diagnostic.from >= 0 && diagnostic.from <= diagnostic.to && diagnostic.to <= text.length,
  );

const shownHover = (model: Model, inputs: ViewInputs): ShownHover | undefined => {
  const target = model.hover;
  if (target === null) return undefined;
  const node = find(model.items, target.id);
  if (node === undefined || target.offset > node.text.length) return undefined;
  const answer = inputs.hover?.({ ...target, text: node.text }) ?? null;
  const diagnostics = diagnosticsAt(
    validDiagnostics(node.text, inputs.decorations?.[target.id]?.diagnostics),
    target.offset,
  );
  const worst = mostSevere(diagnostics);
  const range = answer ?? worst;
  // Nothing to say is no popup, even for a range the host claimed.
  if (range === undefined || (answer?.content === null && diagnostics.length === 0)) {
    return undefined;
  }
  const from = Math.max(0, Math.min(range.from, node.text.length));
  const to = Math.max(from, Math.min(range.to, node.text.length));
  return { id: target.id, from, to, diagnostics, content: answer?.content ?? null };
};

const untitled = (text: string): string => text.split("\n")[0]?.trim() || "Untitled";

const triangle = (h: Html.H<Message>): View.Content<Message> =>
  h.svg
    .class("fw-outliner__triangle")
    .attr("viewBox", "0 0 10 10")
    .attr("aria-hidden", "true")
    .children(h.el("path").attr("d", "M3 1.5 L8 5 L3 8.5 Z"));

/** Suggestions being shown: the open list narrowed by what was typed. */
type ShownCompletion = Readonly<{
  id: string;
  from: number;
  items: ReadonlyArray<CompletionItem>;
  index: number;
  query: string;
}>;

const shownCompletion = (model: Model): ShownCompletion | undefined => {
  const list = model.completion;
  const node = list === null ? undefined : find(model.items, list.id);
  if (list === null || node === undefined) return undefined;
  const caret = model.focus?.id === list.id ? model.focus.end : list.to;
  const items = Completion.visible(list, node.text, caret);
  return items.length === 0
    ? undefined
    : {
        id: list.id,
        from: list.from,
        items,
        index: Math.min(list.index, items.length - 1),
        query: Completion.query(list, node.text, caret),
      };
};

/** An item's text as styled pieces: token kinds, problem underlines, and the hovered range. */
const paint = (
  text: string,
  spans: ReadonlyArray<TextSpan> | undefined,
  diagnostics: ReadonlyArray<Diagnostic>,
  hovered: ShownHover | undefined,
  h: Html.H<Message>,
): ReadonlyArray<View.Content<Message>> => {
  let at = 0;
  const tokens = (spans ?? []).map((span) => {
    const token = { from: at, to: at + span.text.length, kind: span.kind };
    at = token.to;
    return token;
  });
  return segments(text, {
    tokens,
    diagnostics,
    hovered: hovered === undefined ? [] : [hovered],
  }).map((piece) => {
    const kind = piece.covering.tokens[0]?.kind;
    const problem = mostSevere(piece.covering.diagnostics);
    const classes = [
      "fw-outliner__span",
      ...(problem === undefined ? [] : ["fw-text-diagnostic"]),
      ...(piece.covering.hovered.length > 0 ? ["fw-text-hovered"] : []),
    ];
    let el = h.span.class(classes.join(" "));
    if (kind !== undefined) el = el.attr("data-kind", kind);
    if (problem !== undefined) el = el.attr("data-severity", problem.severity);
    return el.children(piece.text);
  });
};

const rowView = (
  model: Model,
  row: Row,
  selected: ReadonlySet<string>,
  dragged: ReadonlySet<string>,
  isFirst: boolean,
  inputs: ViewInputs,
  hover: ShownHover | undefined,
  suggestions: ShownCompletion | undefined,
  readOnly: boolean,
  h: Html.H<Message>,
): View.Content<Message> => {
  const ids = domIds(model.id);
  const isSelected = selected.has(row.id);
  const target = model.drag?.target;
  const indicator =
    target === null || target === undefined
      ? undefined
      : target.afterRowId === row.id
        ? "After"
        : target.afterRowId === null && isFirst
          ? "Before"
          : undefined;
  const label = untitled(row.text);
  const decoration = inputs.decorations?.[row.id];
  const spans =
    decoration?.spans !== undefined &&
    decoration.spans.map((span) => span.text).join("") === row.text
      ? decoration.spans
      : undefined;
  const diagnostics = validDiagnostics(row.text, decoration?.diagnostics);
  const hovered = hover?.id === row.id && hover.to > hover.from ? hover : undefined;
  const painted = spans !== undefined || diagnostics.length > 0 || hovered !== undefined;
  const accessory = inputs.rowAccessory?.(row) ?? null;
  const folded = row.hasChildren && row.collapsed ? (inputs.foldedView?.(row) ?? null) : null;

  let root = h.div
    .key(row.id)
    .id(ids.row(row.id))
    .class("fw-outliner__row")
    .attr("role", "treeitem")
    .attr("tabindex", "-1")
    .attr("aria-level", String(row.depth + 1))
    .attr("aria-setsize", String(row.setSize))
    .attr("aria-posinset", String(row.index + 1))
    .attr("aria-selected", isSelected ? "true" : "false")
    .attr("aria-label", label)
    .attr("data-outline-row", row.id)
    .attr("data-selected", String(isSelected))
    .attr("data-checked", String(row.checked))
    .attr("data-dragging", String(dragged.has(row.id)))
    .style({ "--fw-outliner-depth": String(row.depth) });

  if (row.hasChildren) root = root.attr("aria-expanded", !row.collapsed ? "true" : "false");
  if (readOnly) root = root.attr("data-readonly", "true");
  if (decoration?.tone !== undefined) root = root.attr("data-tone", decoration.tone);

  let textarea = h.textarea
    .id(ids.text(row.id))
    .class("fw-outliner__text")
    .attr("rows", "1")
    .prop("defaultValue", row.text)
    .attr("aria-label", `Item text, level ${row.depth + 1}`)
    .attr("spellcheck", String(inputs.spellcheck ?? true))
    .attr("data-outline-text", "true");

  if (readOnly) textarea = textarea.attr("readonly", "");
  if (hover?.id === row.id) textarea = textarea.attr("aria-describedby", ids.hover);
  if (suggestions?.id === row.id) {
    textarea = textarea
      .attr("aria-autocomplete", "list")
      .attr("aria-controls", ids.completion)
      .attr("aria-activedescendant", optionId(ids.completion, suggestions.index));
  }

  return root.children(
    h.button
      .class("fw-outliner__toggle")
      .attr("type", "button")
      .attr("tabindex", "-1")
      .attr("aria-label", `${row.collapsed ? "Expand" : "Collapse"} ${label}`)
      .attr(
        "title",
        `${row.collapsed ? "Expand" : "Collapse"} · Option- or Alt-click for every level`,
      )
      .attr("data-outline-toggle", row.id)
      .attr("data-outline-control", "true")
      .attr("data-state", !row.hasChildren ? "leaf" : row.collapsed ? "collapsed" : "expanded")
      .disabled(!row.hasChildren)
      .children(triangle(h)),
    h.span
      .class("fw-outliner__handle")
      .attr("aria-hidden", "true")
      .attr("title", "Drag to move · click to hoist")
      .attr("data-outline-handle", "true")
      .attr("data-folded", String(row.hasChildren && row.collapsed))
      .children(
        decoration?.marker === undefined
          ? h.span.class("fw-outliner__dot")
          : h.span.class("fw-outliner__marker").children(decoration.marker),
      ),
    inputs.showCheckboxes === true
      ? h.button
          .class("fw-outliner__check")
          .attr("type", "button")
          .attr("role", "checkbox")
          .attr("tabindex", "-1")
          .attr("aria-checked", row.checked ? "true" : "false")
          .attr("aria-label", `Done: ${label}`)
          .disabled(readOnly)
          .attr("data-outline-control", "true")
          .on("click", Message.ToggledChecked({ id: row.id }))
          .children(
            row.checked
              ? h.svg
                  .attr("viewBox", "0 0 10 10")
                  .attr("aria-hidden", "true")
                  .children(h.el("path").attr("d", "M2 5.2 4.1 7.3 8 2.8"))
              : null,
          )
      : null,
    h.div
      .class("fw-outliner__cell")
      .attr("data-decorated", String(painted))
      .children(
        textarea,
        h.div
          .class("fw-outliner__mirror")
          .attr("aria-hidden", "true")
          .attr("data-outline-mirror", row.id)
          .children(
            ...(painted ? paint(row.text, spans, diagnostics, hovered, h) : [row.text]),
            ...(spans === undefined ? [] : (decoration?.suffix ?? [])).map((span) => {
              let el = h.span
                .class("fw-outliner__span fw-outliner__suffix")
                .attr("data-text-skip", "true");
              if (span.kind !== undefined) el = el.attr("data-kind", span.kind);
              return el.children(span.text);
            }),
            h.span.attr("data-text-skip", "true").children("\u200b"),
          ),
      ),
    accessory === null ? null : h.div.class("fw-outliner__accessory").children(accessory),
    indicator === undefined
      ? null
      : h.div
          .class("fw-outliner__drop")
          .attr("data-position", indicator)
          .attr("data-refused", String(target?.refused === true))
          .attr("aria-hidden", "true")
          .style({ "--fw-outliner-drop-depth": String(target?.depth ?? 0) }),
    folded === null
      ? null
      : h.div
          .class("fw-outliner__view")
          .attr("role", "group")
          .attr("aria-label", folded.label)
          .attr("tabindex", "-1")
          .attr("data-outline-view", row.id)
          .children(folded.content),
  );
};

const placeholderView = (
  entry: Extract<Entry, { _tag: "Placeholder" }>,
  inputs: ViewInputs,
  h: Html.H<Message>,
): View.Content<Message> => {
  const { parentId, depth, index, placeholder } = entry;
  const text = placeholder.text ?? "";
  const caret = Math.max(0, Math.min(placeholder.caret ?? text.length, text.length));
  const name = `Add ${placeholder.label}`;
  let root = h.div
    .key(`placeholder:${parentId ?? ""}:${placeholder.key}`)
    .class("fw-outliner__row fw-outliner__placeholder")
    .attr("role", "treeitem")
    .attr("tabindex", "-1")
    .attr("aria-level", String(depth + 1))
    .attr("aria-label", name)
    .attr("data-outline-placeholder", placeholder.key)
    .attr("data-index", String(index))
    .attr("data-text", text)
    .attr("data-caret", String(caret))
    .style({ "--fw-outliner-depth": String(depth) });

  if (parentId !== null) root = root.attr("data-parent", parentId);

  return root.children(
    h.span.class("fw-outliner__toggle").attr("data-state", "leaf").attr("aria-hidden", "true"),
    h.button
      .class("fw-outliner__handle fw-outliner__plus")
      .attr("type", "button")
      .attr("tabindex", "-1")
      .attr("aria-label", name)
      .attr("title", name)
      .attr("data-outline-control", "true")
      .on(
        "click",
        Message.FilledPlaceholder({
          parentId,
          index,
          key: placeholder.key,
          text,
          offset: caret,
        }),
      )
      .children("+"),
    h.div.class("fw-outliner__cell").children(
      h.textarea
        .class("fw-outliner__text")
        .attr("rows", "1")
        .prop("defaultValue", "")
        .attr("placeholder", placeholder.label)
        .attr("aria-label", name)
        .attr("spellcheck", String(inputs.spellcheck ?? true))
        .attr("data-placeholder-text", "true"),
    ),
  );
};

const breadcrumbs = (model: Model, h: Html.H<Message>): ReadonlyArray<View.Content<Message>> => {
  if (model.scopeId === null) return [];
  const scope = find(model.items, model.scopeId);
  if (scope === undefined) return [];
  const trail = ancestors(model.items, model.scopeId);
  const crumb = (id: string | null, text: string) =>
    h.li.children(
      h.button
        .class("fw-outliner__crumb")
        .attr("type", "button")
        .on("click", Message.Hoisted({ id }))
        .children(text),
    );
  return [
    h.nav
      .class("fw-outliner__crumbs")
      .attr("aria-label", "Hoisted item path")
      .children(
        h.ol.children(
          crumb(null, "Outline"),
          ...trail.map((id) => crumb(id, untitled(find(model.items, id)?.text ?? ""))),
        ),
      ),
    h.h2.class("fw-outliner__title").children(untitled(scope.text)),
  ];
};

export const view = (
  model: Model,
  inputs: ViewInputs,
  h: Html.H<Message>,
): View.Content<Message> => {
  const ids = domIds(model.id);
  const rows = rowsOf(model);
  const hover = rows.some((row) => row.id === model.hover?.id)
    ? shownHover(model, inputs)
    : undefined;
  const suggestions = rows.some((row) => row.id === model.completion?.id)
    ? shownCompletion(model)
    : undefined;
  const selected = new Set(model.mode === "Rows" ? selectedIds(model, rows) : []);
  const isReadOnly = inputs.isReadOnly;
  const locked = new Set<string>(
    isReadOnly === undefined
      ? []
      : walk(model.items)
          .filter((node: Item) => isReadOnly(node))
          .map((node) => node.id),
  );
  // Rows inside a dragged item travel with it, so they dim with it too.
  const dragged = new Set(model.drag?.ids ?? []);
  for (const row of rows) {
    if (row.parentId !== null && dragged.has(row.parentId)) dragged.add(row.id);
  }
  return h.div
    .class("fw-outliner")
    .attr("data-outliner", model.id)
    .attr("data-mode", model.mode)
    .attr("data-dragging", String(model.drag !== null))
    .style({ "--fw-outliner-indent": `${INDENT}px` })
    .prop(MODEL_PROPERTY, model)
    .prop(POLICY_PROPERTY, { canMove: inputs.canMove, isReadOnly: inputs.isReadOnly })
    .onMount(Surface())
    .children(
      ...(inputs.showBreadcrumbs === false ? [] : breadcrumbs(model, h)),
      h.div
        .id(ids.tree)
        .class("fw-outliner__tree")
        .attr("role", "tree")
        .attr("aria-label", inputs.label ?? "Outline")
        .attr("aria-multiselectable", "true")
        .attr("tabindex", "-1")
        .children(
          ...entriesOf(model.scopeId, rows, inputs.placeholders).map((entry) =>
            entry._tag === "Placeholder"
              ? placeholderView(entry, inputs, h)
              : rowView(
                  model,
                  entry.row,
                  selected,
                  dragged,
                  entry.first,
                  inputs,
                  hover,
                  suggestions,
                  locked.has(entry.row.id),
                  h,
                ),
          ),
        ),
      rows.length === 0
        ? h.button
            .id(ids.add)
            .class("fw-outliner__add")
            .attr("type", "button")
            .on("click", Message.ClickedAdd())
            .children(
              inputs.emptyLabel ?? (model.scopeId === null ? "Start an outline" : "Add an item"),
            )
        : null,
      suggestions === undefined
        ? null
        : CompletionPopup.view(
            {
              id: ids.completion,
              items: suggestions.items,
              index: suggestions.index,
              query: suggestions.query,
              anchor: {
                selector: mirrorSelector(model.id, suggestions.id),
                offset: suggestions.from,
              },
              onChoose: (index) => Message.AcceptedCompletion({ index }),
            },
            h,
          ),
      hover === undefined
        ? null
        : HoverPopup.view(
            {
              id: ids.hover,
              anchor: { selector: mirrorSelector(model.id, hover.id), offset: hover.from },
              diagnostics: hover.diagnostics,
              content: hover.content,
            },
            h,
          ),
      h.div.class("fw-outliner__live").attr("aria-live", "polite").children(model.announcement),
    );
};
