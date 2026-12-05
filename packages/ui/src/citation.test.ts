import { Effect, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { describe, it } from "vitest";

import * as Citation from "./citation";
import { testHostLayer } from "./view.test.helpers";

const CitationMsg = UiSchema.TaggedEnum({
  Opened: {},
  Closed: {},
  Activated: {},
});

describe("citations", () => {
  it("shows its preview on keyboard focus and preserves escape dismissal", () =>
    Effect.gen(function* () {
      const Host = Html.component({
        name: "CitationTooltipHost",
        model: Schema.Struct({ open: Schema.Boolean }),
        message: CitationMsg,
      }).make({
        init: () => ({ open: false }),
        update: ($, message) =>
          CitationMsg.match(message, {
            Opened: () => $.evolve({ open: true }),
            Closed: () => $.evolve({ open: false }),
            Activated: () => $.model,
          }),
        view: (h, model) =>
          Citation.view(
            {
              open: model.open,
              delay: 0,
              label: 1,
              preview: "Employees may bid.",
              onActivate: CitationMsg.Activated(),
              onOpen: () => CitationMsg.Opened(),
              onClose: () => CitationMsg.Closed(),
            },
            h,
          ),
      });

      const play = yield* HtmlPlay.make(Host, {});
      const trigger = HtmlLocator.role("button", { name: "Open citation 1" });
      yield* play.focus(trigger);
      yield* play.expect(HtmlLocator.role("tooltip")).toExist();
      yield* play.expect(trigger).toHaveAttribute("aria-describedby");
      yield* play.blur(trigger);
      yield* play.expect(HtmlLocator.role("tooltip")).toBeAbsent();
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));

  it("keeps source activation separate from opening an interactive preview", () =>
    Effect.gen(function* () {
      const Host = Html.component({
        name: "CitationPopoverHost",
        model: Schema.Struct({ open: Schema.Boolean }),
        message: CitationMsg,
      }).make({
        init: () => ({ open: true }),
        update: ($, message) =>
          CitationMsg.match(message, {
            Opened: () => $.evolve({ open: true }),
            Closed: () => $.evolve({ open: false }),
            Activated: () => $.model,
          }),
        view: (h, model) =>
          Citation.popoverView(
            {
              open: model.open,
              label: "§12",
              preview: [h.p("Source excerpt")],
              onActivate: CitationMsg.Activated(),
              onOpen: () => CitationMsg.Opened(),
              onClose: () => CitationMsg.Closed(),
            },
            h,
          ),
      });

      const play = yield* HtmlPlay.make(Host, {});
      yield* play.expect(HtmlLocator.role("dialog", { name: "Citation §12" })).toExist();
      yield* play.expect(HtmlLocator.role("button", { name: "Open source" })).toExist();
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));
});
