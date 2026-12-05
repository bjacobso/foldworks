import { Effect, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { describe, expect, it } from "vitest";

import { Heading, Link, Text, VisuallyHidden } from "./content";
import * as Layout from "./layout";
import { NumberField } from "./number-field";
import * as Combobox from "./stateful/combobox";
import * as Menu from "./stateful/menu";
import * as Popover from "./stateful/popover";
import * as Toast from "./stateful/toast";
import * as Tooltip from "./stateful/tooltip";
import { Stepper } from "./stepper";
import { Tag } from "./tag";
import { attr, find, render, testHostLayer } from "./view.test.helpers";

describe("semantic content primitives", () => {
  it("keeps heading semantics separate from visual size and secures external links", () => {
    const heading = render((h) => Heading.view(h, { level: 3, size: "xl", children: ["Roadmap"] }));
    const link = render((h) =>
      Link.view(h, { href: "https://example.com", external: true, children: ["Reference"] }),
    );
    const text = render((h) =>
      Text.view(h, { as: "span", tone: "muted", truncate: true, children: ["Supporting copy"] }),
    );
    const skip = render((h) =>
      VisuallyHidden.view(h, { focusable: true, children: ["Skip to content"] }),
    );

    expect(find(heading, "h3")).toBeDefined();
    expect(attr(link, "a", "target")).toBe("_blank");
    expect(attr(link, "a", "rel")).toBe("noreferrer noopener");
    expect(find(text, "span")).toBeDefined();
    expect(attr(skip, "span", "tabindex")).toBe("0");
  });
});

describe("responsive layout primitives", () => {
  it("emits mobile-first variables for stacks, grids, and containers", () => {
    const stack = render((h) =>
      Layout.Stack.view(h, {
        direction: { base: "column", md: "row" },
        gap: { base: "sm", lg: "xl" },
        children: ["A", "B"],
      }),
    );
    const grid = render((h) =>
      Layout.Grid.view(h, {
        columns: { base: 1, sm: 2, lg: 4 },
        gap: "md",
        responsiveTo: "container",
        children: ["A"],
      }),
    );
    const container = render((h) =>
      Layout.Container.view(h, {
        size: "lg",
        query: true,
        padding: { base: "sm", md: "lg" },
        children: ["A"],
      }),
    );

    expect(find(stack, "div")).toBeDefined();
    expect(find(grid, "div")).toBeDefined();
    expect(find(container, "div")).toBeDefined();
  });

  it("rejects invalid explicit column counts", () => {
    expect(() => render((h) => Layout.Grid.view(h, { columns: 0, children: [] }))).toThrow(
      /1 through 12/,
    );
  });
});

describe("compound presentation primitives", () => {
  it("normalizes decimal stepping without floating point drift", () => {
    expect(NumberField.stepValue(0.2, 1, { step: 0.1 })).toBe(0.3);
    expect(NumberField.stepValue(10, 1, { step: 2, max: 10 })).toBe(10);
    expect(NumberField.normalize(-2, { min: 0 })).toBe(0);
  });

  it("renders labelled numeric controls, actionable tags, and step progress", () => {
    const number = render((h) =>
      NumberField.view(h, {
        id: "quantity",
        label: "Quantity",
        value: 2,
        min: 0,
        onChange: () => undefined as never,
      }),
    );
    const tag = render((h) =>
      Tag.view(h, {
        label: "Finance",
        isSelected: true,
        onSelect: {} as never,
        onRemove: {} as never,
      }),
    );
    const stepper = render((h) =>
      Stepper.view(h, {
        currentStepId: "review",
        steps: [
          { id: "details", label: "Details" },
          { id: "review", label: "Review" },
          { id: "publish", label: "Publish" },
        ],
      }),
    );

    expect(attr(number, "input", "type")).toBe("number");
    expect(attr(tag, "button", "aria-pressed")).toBe("true");
    expect(attr(stepper, '[aria-current="step"]', "data-status")).toBe("current");
  });
});

describe("styled floating engines", () => {
  it("adapts grouped menu items to the typed stateful menu", () =>
    Effect.gen(function* () {
      const Host = Html.component({
        name: "MenuHost",
        model: Schema.Struct({ open: Schema.Boolean }),
        message: Schema.Never,
      }).make({
        init: () => ({ open: true }),
        update: ($) => $.model,
        view: (h, model) =>
          Menu.view(h, {
            open: model.open,
            trigger: ["Actions"],
            ariaLabel: "Document actions",
            items: [
              { value: "edit", label: "Edit", group: "Document" },
              { value: "delete", label: "Delete", group: "Document", isDestructive: true },
            ],
          }),
      });

      const play = yield* HtmlPlay.make(Host, {});
      yield* play
        .expect(HtmlLocator.role("button", { name: "Actions" }))
        .toHaveAttribute("aria-expanded", "true");
      yield* play.expect(HtmlLocator.role("menuitem", { name: "Edit" })).toExist();
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));

  it("renders anchored popover and tooltip surfaces through headless lifecycles", () =>
    Effect.gen(function* () {
      const PopoverHost = Html.component({
        name: "PopoverHost",
        model: Schema.Struct({ open: Schema.Boolean }),
        message: Schema.Never,
      }).make({
        init: () => ({ open: true }),
        update: ($) => $.model,
        view: (h, model) =>
          Popover.view(h, {
            open: model.open,
            trigger: ["Filters"],
            content: ["Filter content"],
            ariaLabel: "Filters",
          }),
      });

      const popoverPlay = yield* HtmlPlay.make(PopoverHost, {});
      yield* popoverPlay.expect(HtmlLocator.role("dialog", { name: "Filters" })).toExist();

      const TooltipHost = Html.component({
        name: "RoadmapTooltipHost",
        model: Schema.Struct({ open: Schema.Boolean }),
        message: Schema.Never,
      }).make({
        init: () => ({ open: true }),
        update: ($) => $.model,
        view: (h, model) =>
          Tooltip.view(h, {
            open: model.open,
            delay: 0,
            describesTrigger: true,
            trigger: ["Help"],
            label: "Helpful context",
          }),
      });

      const tooltipPlay = yield* HtmlPlay.make(TooltipHost, {});
      yield* tooltipPlay
        .expect(HtmlLocator.role("tooltip", { name: "Helpful context" }))
        .toHaveAttribute("data-open", "");
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));

  it("filters and styles single and multi combobox inputs", () =>
    Effect.gen(function* () {
      const options = [
        { value: "people", label: "People", keywords: ["team"] },
        { value: "operations", label: "Operations" },
      ] as const;
      expect(Combobox.filterOptions(options, "team").map(({ value }) => value)).toEqual(["people"]);

      const Host = Html.component({
        name: "ComboboxHost",
        model: Schema.Struct({ open: Schema.Boolean }),
        message: Schema.Never,
      }).make({
        init: () => ({ open: true }),
        update: ($) => $.model,
        view: (h, model) =>
          Combobox.view(h, {
            open: model.open,
            options,
            query: "",
            value: "people",
            ariaLabel: "Department",
          }),
      });

      const play = yield* HtmlPlay.make(Host, {});
      yield* play
        .expect(HtmlLocator.role("combobox", { name: "Department" }))
        .toHaveAttribute("aria-expanded", "true");
      yield* play
        .expect(HtmlLocator.role("option", { name: "People" }))
        .toHaveAttribute("aria-selected", "true");
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));
});

describe("stateful toast adapter", () => {
  it("renders standard payloads with variant semantics and dismiss controls", () =>
    Effect.gen(function* () {
      const TriggerMsg = UiSchema.TaggedEnum({ Notify: {} });

      const Trigger = Html.component({
        name: "ToastTrigger",
        model: Schema.Struct({}),
        message: TriggerMsg,
      }).make({
        init: () => ({}),
        update: ($) =>
          $.send(Toast.Headless, {
            _tag: "RequestedAdd",
            toast: {
              id: "saved-1",
              title: "Saved",
              description: "Workspace updated.",
              type: "success",
              timeout: 0,
            },
          }),
        view: (h) =>
          h.button.attr("type", "button").on("click", TriggerMsg.Notify()).children("Notify"),
      });

      const Host = Html.component({
        name: "ToastHost",
        model: Schema.Struct({}),
        message: Schema.Never,
      }).make({
        init: () => ({}),
        update: ($) => $.model,
        view: (h) =>
          Toast.view(h, {
            children: [Trigger(h, {})],
          }),
      });

      const play = yield* HtmlPlay.make(Host, {});
      yield* play.click(HtmlLocator.role("button", { name: "Notify" }));
      yield* play.expect(HtmlLocator.role("button", { name: "Dismiss Saved" })).toExist();
    }).pipe(Effect.provide(testHostLayer), Effect.scoped, Effect.runPromise));
});
