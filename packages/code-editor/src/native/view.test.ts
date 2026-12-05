import { Schema as S } from "effect";
import { Html } from "effect/ui/html";
import { HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { describe, expect, it } from "vitest";
import { init } from "./model";
import { Message } from "./message";
import { view } from "./view";

const reference = () =>
  init({ id: "reference", text: "const value = 1;", languageId: "typescript", readOnly: true });
const render = (
  model: ReturnType<typeof reference>,
  options: { meta?: string | null; showToolbar?: boolean } = {},
) => {
  const Component = Html.component({
    name: "NativeEditorViewTest",
    model: S.Struct({}),
    message: Message,
  }).make({
    init: () => ({}),
    update: ($) => $.model,
    view: (h) =>
      view(
        {
          model,
          label: "Reference",
          toParentMessage: (message) => message,
          ...options,
        },
        h,
      ),
  });
  return HtmlScene.start(Component, {});
};
const text = (s: ReturnType<typeof render>, className: string) =>
  Locator.textOf(Locator.get(s.view as Locator.Node, Locator.className(className)));

describe("native editor chrome", () => {
  it("shows useful default metadata and only navigation in read-only mode", () => {
    const s = render(reference());
    expect(text(s, "native-editor__heading")).toBe("ReferenceTypeScript · Read only");
    expect(text(s, "native-editor__tools")).toBe("FindLine Go");
    expect(text(s, "native-editor__status")).not.toContain("Line Go");
  });

  it("lets hosts replace or remove metadata and hide the toolbar", () => {
    expect(
      text(render(reference(), { meta: "YAML · converted from JSON" }), "native-editor__heading"),
    ).toBe("ReferenceYAML · converted from JSON");
    const hidden = render(reference(), { meta: null, showToolbar: false });
    expect(text(hidden, "native-editor__heading")).toBe("Reference");
    hidden.expect(Locator.className("native-editor__tools")).toHaveCount(0);
    expect(text(hidden, "native-editor__status")).toContain("Line Go");
  });

  it("omits replacement controls from read-only search", () => {
    const s = render({
      ...reference(),
      search: { open: true, query: "value", replacement: "", caseSensitive: true },
    });
    expect(text(s, "native-editor__search")).not.toContain("Replace");
    expect(text(s, "native-editor__search")).toContain("PreviousNext");
    s.expect(
      Locator.inside(Locator.className("native-editor__search"), Locator.tag("input")),
    ).toHaveCount(1);
  });
});
