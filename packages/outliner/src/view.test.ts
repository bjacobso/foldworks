import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { describe, expect, it } from "vitest";

import type { Message } from "./message";
import { init, type Model } from "./model";
import { item } from "./outline";
import { view, type ViewInputs } from "./view";

const model = (overrides: Partial<Model> = {}): Model => ({
  ...init({ id: "o", items: [item("a", "total 21"), item("b", "plain")] }),
  ...overrides,
});

const render = (
  state: Model,
  inputs: ViewInputs | ((h: Html.H<Message>) => ViewInputs) = {},
): Locator.Node => {
  const Component = Html.component({
    name: "TestOutlinerView",
    model: Schema.Struct({}),
    message: Schema.Any as Schema.Codec<Message, any>,
  }).make({
    init: () => ({}),
    update: ($) => $.model,
    view: (h) => view(state, typeof inputs === "function" ? inputs(h) : inputs, h),
  });
  return HtmlScene.start(Component, {}).view as Locator.Node;
};

const textOf = (root: Locator.Node, locator: Locator.Locator): string | undefined => {
  const node = locator.all(root)[0];
  return node === undefined ? undefined : Locator.textOf(node);
};

describe("view", () => {
  it("underlines row diagnostics in the painted text", () => {
    const root = render(model(), {
      decorations: {
        a: {
          spans: [{ text: "total", kind: "function" }, { text: " 21" }],
          diagnostics: [{ from: 3, to: 7, severity: "error", message: "Nope" }],
        },
      },
    });
    const mirrorA = Locator.attr("data-outline-mirror", "a");
    const pieces = Locator.className("fw-outliner__span").pipe(Locator.inside(mirrorA)).all(root);
    expect(pieces.map((piece) => Locator.textOf(piece))).toEqual(["tot", "al", " 2", "1"]);
    expect(
      Locator.className("fw-text-diagnostic").pipe(Locator.inside(mirrorA)).all(root),
    ).toHaveLength(2);
    // Rows without decorations keep their plain, hidden mirror.
    expect(textOf(root, Locator.attr("data-outline-mirror", "b"))).toBe("plain\u200b");
  });

  it("shows hover content for the hovered range, with problems first", () => {
    const hovered = model({ hover: { id: "a", offset: 1, source: "Pointer" } });
    const inputs = (h: Html.H<Message>): ViewInputs => ({
      decorations: {
        a: { diagnostics: [{ from: 0, to: 5, severity: "warning", message: "Slow" }] },
      },
      hover: ({ id, offset, text: value }) =>
        id === "a" && offset < 5
          ? { from: 0, to: 5, content: h.p.children(`About ${value.slice(0, 5)}`) }
          : null,
    });
    const root = render(hovered, inputs);
    expect(textOf(root, Locator.attr("id", "o-hover"))).toBe("Warning SlowAbout total");
    expect(
      textOf(
        root,
        Locator.className("fw-text-hovered").pipe(
          Locator.inside(Locator.attr("data-outline-mirror", "a")),
        ),
      ),
    ).toBe("total");
    const textarea = Locator.attr("id", "o-text-a").all(root)[0];
    expect(textarea?.attrs?.["aria-describedby"]).toBe("o-hover");
    expect(
      textOf(
        render(model({ hover: { id: "a", offset: 6, source: "Pointer" } }), inputs),
        Locator.attr("id", "o-hover"),
      ),
    ).toBeUndefined();
  });

  it("shows suggestions narrowed by what was typed and points the text at the active one", () => {
    const root = render(
      model({
        focus: { id: "a", start: 3, end: 3 },
        completion: {
          id: "a",
          from: 0,
          to: 3,
          items: [{ label: "total" }, { label: "tax" }, { label: "totem", detail: "pole" }],
          index: 1,
        },
      }),
    );
    expect(
      Locator.attr("role", "option")
        .all(root)
        .map((node) => Locator.textOf(node)),
    ).toEqual(["total", "totempole"]);
    const textarea = Locator.attr("id", "o-text-a").all(root)[0];
    if (textarea === undefined) throw new Error("Expected the item text");
    expect(textarea.attrs?.["aria-activedescendant"]).toBe("o-completion-option-1");
    expect(textarea.attrs?.["aria-autocomplete"]).toBe("list");
  });

  it("places placeholders among and after children, under leaves, but not under folded items", () => {
    const state = init({
      id: "o",
      items: [
        item("a", "Alpha", [item("a1", "One"), item("a2", "Two")]),
        item("b", "Beta"),
        item("c", "Gamma", [item("c1", "Hidden")], { collapsed: true }),
      ],
    });
    const root = render(state, {
      placeholders: (parentId) =>
        parentId === "a"
          ? [
              { key: "first", label: "first step", index: 0 },
              { key: "more", label: "add step", text: "step " },
            ]
          : parentId === null || parentId === "b" || parentId === "c"
            ? [{ key: "more", label: `add to ${parentId ?? "top"}` }]
            : [],
    });
    const rows = Locator.attr("role", "treeitem")
      .all(root)
      .map((node) => node.attrs?.["aria-label"] ?? "");
    expect(rows).toEqual([
      "Alpha",
      "Add first step",
      "One",
      "Two",
      "Add add step",
      "Beta",
      "Add add to b",
      "Gamma",
      "Add add to top",
    ]);
    const more = Locator.and(
      Locator.attr("data-parent", "a"),
      Locator.attr("data-outline-placeholder", "more"),
    ).all(root)[0];
    if (more === undefined) throw new Error("Expected the placeholder");
    expect(more.attrs?.["data-index"]).toBe("2");
    expect(more.attrs?.["data-text"]).toBe("step ");
  });

  it("shows a host's view under folded items only", () => {
    const state = init({
      id: "o",
      items: [
        item("open", "Open", [item("o1", "Child")]),
        item("shut", "Shut", [item("s1", "Hidden")], { collapsed: true }),
        item("leaf", "Leaf"),
      ],
    });
    const root = render(state, (h) => ({
      foldedView: (row) => ({
        label: `${row.text} summary`,
        content: h.p.children(`${row.id} has children`),
      }),
    }));
    const views = Locator.attr("data-outline-view").all(root);
    expect(views.map((node) => node.attrs?.["aria-label"])).toEqual(["Shut summary"]);
    expect(Locator.textOf(views[0]!)).toBe("shut has children");
  });
});
