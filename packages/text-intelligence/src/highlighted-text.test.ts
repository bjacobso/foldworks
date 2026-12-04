import { Effect, Schema as S } from "effect";
import { Html } from "effect/ui/html";
import { HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { describe, expect, it } from "vitest";
import { HighlightedText, innermostRange, snippets } from "./highlighted-text";

describe("highlighted text", () => {
  it("chooses the narrowest range deterministically", () => {
    const outer = { key: "outer", from: 0, to: 10 };
    const inner = { key: "inner", from: 2, to: 4 };
    expect(innermostRange([outer, inner])?.key).toBe("inner");
    expect(innermostRange([inner, { ...inner, key: "tie" }])?.key).toBe("inner");
  });
  it("keeps overlapping and fully covered ranges accessible", () => {
    const Component = Html.component({
      name: "HighlightedTextTest",
      model: S.Struct({}),
      message: S.String,
    }).make({
      init: () => ({}),
      update: ($) => $.model,
      view: (h) =>
        HighlightedText.view(
          {
            text: "abcdef",
            ranges: [
              { key: "a", from: 0, to: 6, onClick: "a" },
              { key: "b", from: 2, to: 4, onClick: "b", tooltip: "Evidence" },
              { key: "c", from: 2, to: 4, onClick: "c" },
            ],
          },
          h,
        ),
    });
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(Component, {});
      s.expect(Locator.attr("data-depth", "3")).toHaveCount(1);
      s.expect(Locator.attr("aria-description", "Evidence")).toHaveCount(1);
      s.expect(Locator.attr("data-highlight-key", "c")).toHaveCount(1);
      s.expect(Locator.attr("tabindex", "0")).toHaveCount(2);
      s.expect(Locator.attr("tabindex", "-1")).toHaveCount(1);
    }).pipe(Effect.scoped, Effect.runSync);
  });
  it("merges context windows and retains source offsets", () => {
    const text = "0123456789abcdefghijklmnop";
    expect(
      snippets(
        text,
        [
          { from: 5, to: 7 },
          { from: 10, to: 12 },
        ],
        2,
      ),
    ).toEqual([
      {
        from: 3,
        to: 14,
        text: text.slice(3, 14),
        leadingEllipsis: true,
        trailingEllipsis: true,
        ranges: [
          { from: 5, to: 7 },
          { from: 10, to: 12 },
        ],
      },
    ]);
    expect(
      snippets(
        text,
        [
          { from: -3, to: 1 },
          { from: 5, to: 5 },
          { from: NaN, to: 3 },
        ],
        0,
      )[0]?.text,
    ).toBe("0");
  });
});
