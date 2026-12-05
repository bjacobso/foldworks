import { Effect, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { describe, expect, it } from "vitest";

import * as Command from "./stateful/command";
import { testHostLayer } from "./view.test.helpers";

const items: ReadonlyArray<Command.Item> = [
  { value: "calendar", label: "Calendar", keywords: ["schedule"], group: "Tools" },
  { value: "calculator", label: "Calculator", group: "Tools", isDisabled: true },
  { value: "profile", label: "Profile", group: "Account" },
  { value: "billing", label: "Billing", keywords: ["payment"], group: "Account" },
];

const Msg = UiSchema.TaggedEnum({
  SearchChanged: { query: Schema.String },
  Selected: { value: Schema.String },
});

const makeHost = (options?: { readonly loop?: boolean }) =>
  Html.component({
    name: "CommandHost",
    model: Schema.Struct({
      query: Schema.String,
      selected: Schema.NullOr(Schema.String),
    }),
    message: Msg,
  }).make({
    init: () => ({ query: "", selected: null }),
    update: ($, message) =>
      Msg.match(message, {
        SearchChanged: ({ query }) => $.evolve({ query }),
        Selected: ({ value }) => $.evolve({ selected: value }),
      }),
    view: (h, model) =>
      h.div(
        Command.view(
          {
            items,
            query: model.query,
            ariaLabel: "Commands",
            ...(options?.loop === undefined ? {} : { loop: options.loop }),
            onSearchChange: (query) => Msg.SearchChanged({ query }),
            onSelect: (value) => Msg.Selected({ value }),
          },
          h,
        ),
        h.span.attr("data-testid", "selected").children(model.selected ?? ""),
      ),
  });

describe("stateful command palette", () => {
  it("ranks exact, prefix, and fuzzy matches, including keywords", () => {
    expect(Command.score("Calendar", "calendar")).toBeGreaterThan(Command.score("Calendar", "cal"));
    expect(Command.score("Calendar", "cal")).toBeGreaterThan(Command.score("Calendar", "clndr"));
    expect(Command.getResults(" clndr ", { items }).map((item) => item.value)).toEqual([
      "calendar",
    ]);
    expect(Command.getResults("payment", { items }).map((item) => item.value)).toEqual(["billing"]);
    expect(Command.getResults("no match", { items })).toEqual([]);
  });

  it("ranks groups by their best match and supports externally filtered results", () => {
    expect(
      Command.getResults("x", {
        items,
        filter: (_query, item) => (item.value === "billing" ? 2 : 1),
      }).map((item) => item.value),
    ).toEqual(["billing", "profile", "calendar", "calculator"]);
    expect(Command.getResults("no match", { items, shouldFilter: false })).toEqual(items);
  });

  it("navigates past disabled options, keeps input focus, and selects with Enter", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(makeHost(), {});
      const input = HtmlLocator.role("combobox", { name: "Commands" });

      yield* play.expect(input).toExist();
      yield* play.keydown(input, "ArrowDown");
      yield* play.keydown(input, "ArrowDown");
      yield* play.keydown(input, "ArrowDown");
      yield* play.keydown(input, "Enter");
      yield* play.expect(Locator.testId("selected")).toHaveText("profile");
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));

  it("filters results on search and shows empty state when nothing matches", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(makeHost(), {});
      const input = HtmlLocator.role("combobox", { name: "Commands" });

      yield* play.type(input, "payment");
      yield* play.expect(input).toHaveValue("payment");
      yield* play.keydown(input, "Enter");
      yield* play.expect(Locator.testId("selected")).toHaveText("billing");

      yield* play.type(input, "zzzzz");
      yield* play.expect(HtmlLocator.role("status")).toHaveText("No results found.");
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));

  it("supports wraparound navigation when requested", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(makeHost({ loop: true }), {});
      const input = HtmlLocator.role("combobox", { name: "Commands" });

      yield* play.keydown(input, "ArrowUp");
      yield* play.keydown(input, "Enter");
      yield* play.expect(Locator.testId("selected")).toHaveText("billing");
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));
});
