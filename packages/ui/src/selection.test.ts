import { Effect, Schema } from "effect";
import { Html } from "effect/ui/html";
import { HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { describe, expect, it } from "vitest";

import * as Badge from "./badge";
import { Toggle, ToggleGroup } from "./forms";
import * as SegmentedControl from "./segmented-control";
import { attr, find, has, render, text } from "./view.test.helpers";

const PageSchema = Schema.Literals(["identity", "employment", "review"]);
type Page = typeof PageSchema.Type;

const pages = [
  { value: "identity", label: "Identity", count: 2, countLabel: "2 hidden fields" },
  {
    value: "employment",
    label: "Employment",
    needsAttention: true,
    attentionLabel: "Linked field is on this page",
  },
  { value: "review", label: "Review", isDisabled: true },
] as const;

describe("Toggle counts", () => {
  it("renders a filter-chip count inside the pressed button", () => {
    const html = render((h) =>
      Toggle.view(
        {
          label: "Failing journeys only",
          isPressed: false,
          count: 0,
          countLabel: "0 journeys",
          onToggle: () => undefined as never,
          slotProps: { count: { attrs: { "data-slot": "count" } } },
        },
        h,
      ),
    );

    expect(attr(html, "button", "aria-pressed")).toBe("false");
    expect(text(html, "button")).toBe("Failing journeys only00 journeys");
    expect(attr(html, '[data-count="0"]', "data-slot")).toBe("count");
    expect(attr(html, '[data-count="0"] [aria-hidden]', "aria-hidden")).toBe("true");
  });

  it("keeps the label-only toggle unchanged", () => {
    const html = render((h) =>
      Toggle.view({ label: "Bold", isPressed: true, onToggle: () => undefined as never }, h),
    );

    expect(text(html, "button")).toBe("Bold");
    expect(has(html, "[data-count]")).toBe(false);
  });
});

describe("SegmentedControl adornments", () => {
  it("renders per-option counts, badges, attention, and disabled options", () => {
    const html = render((h) =>
      SegmentedControl.view<never, Page>(
        {
          value: "identity",
          ariaLabel: "Form pages",
          onChange: () => undefined as never,
          options: [
            ...pages,
            {
              value: "review",
              label: "Summary",
              badge: [Badge.view({ label: "New", tone: "info" }, h)],
            },
          ],
        },
        h,
      ),
    );

    expect(text(html, '[data-count="2"]')).toBe("22 hidden fields");
    expect(attr(html, "[data-attention]", "aria-pressed")).toBe("false");
    expect(text(html, "[data-attention]")).toBe("EmploymentLinked field is on this page");
    expect(attr(html, "button[disabled]", "disabled")).toBe("");
    expect(find(html, "button[disabled]").handlers["click"]).toBeUndefined();
    expect(text(html, '[role="group"]')).toContain("SummaryNew");
  });
});

describe("ToggleGroup adornments", () => {
  it("renders per-option counts and attention without changing selection behavior", () => {
    const Changed = Schema.Struct({
      _tag: Schema.Literal("Changed"),
      values: Schema.Array(PageSchema),
    });
    type Changed = typeof Changed.Type;

    const Host = Html.component({
      name: "ToggleGroupHost",
      model: Schema.Array(PageSchema),
      message: Changed,
    }).make({
      init: () => ["identity"],
      update: (_$, message) => message.values,
      view: (h, model) =>
        ToggleGroup.view<Changed, Page>(
          {
            values: model,
            ariaLabel: "Form pages",
            multiple: true,
            options: pages,
            onChange: (values) => ({ _tag: "Changed", values }),
          },
          h,
        ),
    });

    Effect.gen(function* () {
      const s = yield* HtmlScene.make(Host, {});
      s.expect(Locator.attr("data-attention"))
        .toHaveAttribute("aria-pressed", "false")
        .click(Locator.attr("data-attention"))
        .expect(Locator.attr("data-attention"))
        .toHaveAttribute("aria-pressed", "true")
        .expect(Locator.and(Locator.tag("button"), Locator.attr("disabled")))
        .toExist();
    }).pipe(Effect.scoped, Effect.runSync);
  });
});
