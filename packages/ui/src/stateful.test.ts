import { Effect, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { describe, it } from "vitest";

import * as Dialog from "./stateful/dialog";
import * as Select from "./stateful/select";
import * as Tabs from "./stateful/tabs";
import * as Tooltip from "./stateful/tooltip";
import { testHostLayer } from "./view.test.helpers";

const TabValue = Schema.Literals(["overview", "restricted", "activity"]);
type TabValue = typeof TabValue.Type;

const TabsMsg = UiSchema.TaggedEnum({
  Selected: { value: TabValue },
});

const makeTabsHost = (options?: {
  readonly orientation?: Tabs.Orientation;
  readonly activateOnFocus?: boolean;
  readonly slotProps?: Tabs.ViewConfig<typeof TabsMsg.Type, TabValue>["slotProps"];
}) =>
  Html.component({
    name: "TabsHost",
    model: Schema.Struct({ value: TabValue }),
    message: TabsMsg,
  }).make({
    init: () => ({ value: "overview" as TabValue }),
    update: ($, message) =>
      TabsMsg.match(message, {
        Selected: ({ value }) => $.evolve({ value }),
      }),
    view: (h, model) =>
      Tabs.view<typeof TabsMsg.Type, TabValue>(
        {
          ariaLabel: "Account views",
          value: model.value,
          ...(options?.orientation === undefined ? {} : { orientation: options.orientation }),
          ...(options?.activateOnFocus === undefined
            ? {}
            : { activateOnFocus: options.activateOnFocus }),
          ...(options?.slotProps === undefined ? {} : { slotProps: options.slotProps }),
          tabs: [
            { value: "overview", label: "Overview", content: ["Overview content"] },
            {
              value: "restricted",
              label: "Restricted",
              content: ["Restricted content"],
              isDisabled: true,
            },
            { value: "activity", label: "Activity", content: ["Activity content"] },
          ],
          onSelect: (value) => TabsMsg.Selected({ value }),
        },
        h,
      ),
  });

describe("styled stateful tabs", () => {
  it("applies attributes to repeated and structural slots", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(
        makeTabsHost({
          slotProps: {
            list: { attrs: { "data-composition-slot": "list" } },
            trigger: { attrs: { "data-composition-slot": "trigger" } },
            panel: { attrs: { "data-composition-slot": "panel" } },
          },
        }),
        {},
      );
      yield* play.expect(Locator.attr("data-composition-slot", "list")).toExist();
      yield* play.expect(Locator.attr("data-composition-slot", "trigger")).toExist();
      yield* play.expect(Locator.attr("data-composition-slot", "panel")).toExist();
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));

  it("exposes disabled tab semantics and emits the selected value via keyboard navigation", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(makeTabsHost({ activateOnFocus: true }), {});
      yield* play
        .expect(HtmlLocator.role("tab", { name: "Restricted" }))
        .toHaveAttribute("aria-disabled", "true");
      yield* play
        .expect(HtmlLocator.role("tab", { name: "Overview" }))
        .toHaveAttribute("aria-selected", "true");
      yield* play.keydown(HtmlLocator.role("tab", { name: "Overview" }), "End");
      yield* play
        .expect(HtmlLocator.role("tab", { name: "Activity" }))
        .toHaveAttribute("aria-selected", "true");
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));

  it("keeps manual keyboard focus separate from selection until activated", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(makeTabsHost({ activateOnFocus: false }), {});
      yield* play.keydown(HtmlLocator.role("tab", { name: "Overview" }), "End");
      yield* play
        .expect(HtmlLocator.role("tab", { name: "Activity" }))
        .toHaveAttribute("tabindex", "0");
      yield* play
        .expect(HtmlLocator.role("tab", { name: "Overview" }))
        .toHaveAttribute("aria-selected", "true");
      yield* play.click(HtmlLocator.role("tab", { name: "Activity" }));
      yield* play
        .expect(HtmlLocator.role("tab", { name: "Activity" }))
        .toHaveAttribute("aria-selected", "true");
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));

  it("uses vertical arrow navigation when configured", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(
        makeTabsHost({ orientation: "vertical", activateOnFocus: true }),
        {},
      );
      yield* play
        .expect(HtmlLocator.role("tablist"))
        .toHaveAttribute("aria-orientation", "vertical");
      yield* play.keydown(HtmlLocator.role("tab", { name: "Overview" }), "ArrowDown");
      yield* play.keydown(HtmlLocator.role("tab", { name: "Restricted" }), "ArrowDown");
      yield* play
        .expect(HtmlLocator.role("tab", { name: "Activity" }))
        .toHaveAttribute("aria-selected", "true");
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));
});

describe("styled stateful dialog", () => {
  const DialogMsg = UiSchema.TaggedEnum({
    Closed: {},
  });

  it("applies slot attributes without replacing engine attributes", () =>
    Effect.gen(function* () {
      const Host = Html.component({
        name: "ComposableDialogHost",
        model: Schema.Struct({ open: Schema.Boolean }),
        message: DialogMsg,
      }).make({
        init: () => ({ open: true }),
        update: ($) => $.evolve({ open: false }),
        view: (h, model) =>
          Dialog.view(
            {
              open: model.open,
              title: "Composable dialog",
              content: () => ["Content"],
              slotProps: {
                panel: { attrs: { "data-composition-slot": "panel" } },
                title: { attrs: { "data-composition-slot": "title" } },
              },
              onClose: () => DialogMsg.Closed(),
            },
            h,
          ),
      });

      const play = yield* HtmlPlay.make(Host, {});
      yield* play.expect(Locator.attr("data-composition-slot", "panel")).toExist();
      yield* play.expect(Locator.attr("data-composition-slot", "title")).toHaveAttribute("id");
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));

  it("retains initial focus, description linkage, and closes via the close part", () =>
    Effect.gen(function* () {
      const Host = Html.component({
        name: "ProfileDialogHost",
        model: Schema.Struct({ open: Schema.Boolean }),
        message: DialogMsg,
      }).make({
        init: () => ({ open: true }),
        update: ($) => $.evolve({ open: false }),
        view: (h, model) =>
          Dialog.view(
            {
              open: model.open,
              title: "Edit profile",
              description: "Update your display name.",
              content: ({ initialFocus }, h) => [initialFocus(h.input).attr("aria-label", "Name")],
              footer: ({ close }, h) => [close(h.button).children("Cancel")],
              onClose: () => DialogMsg.Closed(),
            },
            h,
          ),
      });

      const play = yield* HtmlPlay.make(Host, {});
      yield* play.expect(HtmlLocator.role("dialog")).toHaveAttribute("aria-labelledby");
      yield* play.expect(HtmlLocator.role("dialog")).toHaveAttribute("aria-describedby");
      yield* play
        .expect(HtmlLocator.role("button", { name: "Cancel" }))
        .toHaveAttribute("type", "button");
      yield* play.click(HtmlLocator.role("button", { name: "Cancel" }));
      yield* play.expect(HtmlLocator.role("dialog")).toBeAbsent();
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));

  it("supports rich titles, embedded close actions, dividers, and width presets", () =>
    Effect.gen(function* () {
      const Host = Html.component({
        name: "RichDialogHost",
        model: Schema.Struct({ open: Schema.Boolean }),
        message: DialogMsg,
      }).make({
        init: () => ({ open: true }),
        update: ($) => $.evolve({ open: false }),
        view: (h, model) =>
          Dialog.view(
            {
              open: model.open,
              title: [h.span("Edit schema")],
              size: "md",
              dividers: true,
              headerActions: ({ close }, h) => [
                close(h.button).attr("aria-label", "Close editor").children("×"),
              ],
              content: () => ["Editor"],
              onClose: () => DialogMsg.Closed(),
            },
            h,
          ),
      });

      const play = yield* HtmlPlay.make(Host, {});
      yield* play.expect(HtmlLocator.role("heading", { name: "Edit schema" })).toExist();
      yield* play.expect(HtmlLocator.role("button", { name: "Close editor" })).toExist();
      yield* play.expect(HtmlLocator.role("dialog")).toHaveAttribute("data-size", "md");
      yield* play.expect(Locator.attr("data-dividers", "true")).toExist();
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));
});

describe("styled stateful tooltip", () => {
  const TooltipMsg = UiSchema.TaggedEnum({
    Opened: {},
    Closed: {},
  });

  it("opens on focus, dismisses on blur, and supports a custom trigger element", () =>
    Effect.gen(function* () {
      const Host = Html.component({
        name: "TooltipHost",
        model: Schema.Struct({ open: Schema.Boolean }),
        message: TooltipMsg,
      }).make({
        init: () => ({ open: false }),
        update: ($, message) =>
          TooltipMsg.match(message, {
            Opened: () => $.evolve({ open: true }),
            Closed: () => $.evolve({ open: false }),
          }),
        view: (h, model) =>
          Tooltip.view(
            {
              open: model.open,
              delay: 0,
              describesTrigger: true,
              trigger: ["Schema help"],
              label: [h.strong("Choose a valid schema")],
              renderTrigger: (triggerPart, children, h) =>
                triggerPart(h.a)
                  .attr("href", "#help")
                  .attr("data-testid", "help-trigger")
                  .children(...children),
              onOpen: () => TooltipMsg.Opened(),
              onClose: () => TooltipMsg.Closed(),
            },
            h,
          ),
      });

      const play = yield* HtmlPlay.make(Host, {});
      const trigger = Locator.testId("help-trigger");
      const tooltip = HtmlLocator.role("tooltip", { name: "Choose a valid schema" });
      yield* play.focus(trigger);
      yield* play.expect(tooltip).toHaveAttribute("data-open", "");
      yield* play.blur(trigger);
      yield* play.expect(tooltip).toBeAbsent();
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));
});

describe("styled stateful select", () => {
  const options = [
    { value: "people", label: "People" },
    { value: "operations", label: "Operations", isDisabled: true },
  ] as const;

  it("passes disabled behavior and selected label to the select engine", () =>
    Effect.gen(function* () {
      const Host = Html.component({
        name: "SelectHost",
        model: Schema.Struct({ open: Schema.Boolean }),
        message: Schema.Never,
      }).make({
        init: () => ({ open: false }),
        update: ($) => $.model,
        view: (h, model) =>
          Select.view(
            {
              open: model.open,
              options,
              value: "people",
              ariaLabel: "Department",
              name: "department",
              isDisabled: true,
            },
            h,
          ),
      });

      const play = yield* HtmlPlay.make(Host, {});
      yield* play.expect(HtmlLocator.role("combobox", { name: "Department" })).toBeDisabled();
      yield* play.expect(HtmlLocator.role("combobox", { name: "Department" })).toHaveText("People");
      yield* play.expect(HtmlLocator.role("listbox")).toBeAbsent();
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));
});
