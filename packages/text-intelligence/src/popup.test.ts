import { Schema as S } from "effect";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { describe, expect, it } from "vitest";

import { CompletionPopup, HoverPopup, optionId } from "./popup";

type Message = Readonly<{ chose: number }>;

const renderScene = (render: (h: Html.H<Message>) => View.Content<Message>) => {
  const Component = Html.component({
    name: "PopupTest",
    model: S.Struct({}),
    message: S.Any as S.Codec<Message, any>,
  }).make({
    init: () => ({}),
    update: ($) => $.model,
    view: (h) => render(h),
  });
  return HtmlScene.start(Component, {});
};

describe("popups", () => {
  it("renders completion options with the active one selected and the query emphasized", () => {
    const s = renderScene((h) =>
      CompletionPopup.view(
        {
          id: "names",
          items: [{ label: "invoice-total", detail: "fn", kind: "function" }, { label: "in" }],
          index: 1,
          query: "in",
          anchor: { selector: "#text", offset: 3 },
          onChoose: (index) => ({ chose: index }),
        },
        h,
      ),
    );
    s.expect(HtmlLocator.role("option")).toHaveCount(2);
    s.expect(Locator.attr("id", optionId("names", 0))).toHaveText("invoice-totalfn");
    s.expect(
      Locator.inside(Locator.attr("id", optionId("names", 0)), Locator.tag("mark")),
    ).toHaveText("in");
    s.expect(Locator.attr("aria-selected", "true")).toHaveCount(1);
  });

  it("puts problems before the host's content", () => {
    const s = renderScene((h) =>
      HoverPopup.view(
        {
          id: "hover",
          anchor: { selector: "#text", offset: 0 },
          diagnostics: [
            { from: 0, to: 2, severity: "warning", message: "Unused" },
            { from: 0, to: 2, severity: "error", message: "Undefined", code: "E1" },
          ],
          content: h.p.children("A number"),
        },
        h,
      ),
    );
    expect(Locator.all(s.view as Locator.Node, Locator.tag("li")).map(Locator.textOf)).toEqual([
      "Error Undefined E1",
      "Warning Unused",
    ]);
    s.expect(Locator.className("fw-hover__content")).toHaveText("A number");
  });
});
