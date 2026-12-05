import { Minus } from "@lucide/icons";
import { Effect, Schema } from "effect";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { describe, expect, it } from "vitest";

import * as Button from "./button";
import * as Checkbox from "./checkbox";
import * as Field from "./field";
import { Input, Label, NativeSelect, RadioGroup, Textarea } from "./forms";
import { NumberField } from "./number-field";
import * as ReadOnlyValue from "./read-only-value";
import * as Select from "./select";
import { attr, find, has, render, text, value, type RenderedNode } from "./view.test.helpers";

const options = [
  { value: "eng", label: "Engineering" },
  { value: "ops", label: "Operations" },
];

const expectReadOnlyAnswer = (html: RenderedNode) => {
  expect(attr(html, '[role="textbox"]', "aria-readonly")).toBe("true");
  expect(attr(html, '[role="textbox"]', "tabindex")).toBe("0");
  expect(attr(html, '[role="textbox"]', "disabled")).toBeUndefined();
  expect(attr(html, '[role="textbox"]', "aria-disabled")).toBeUndefined();
};

describe("ReadOnlyValue", () => {
  it("exposes a focusable read-only textbox, not a disabled control", () => {
    const html = render((h) =>
      ReadOnlyValue.view({ value: "Ada Lovelace", ariaLabel: "Legal name" }, h),
    );

    expectReadOnlyAnswer(html);
    expect(attr(html, "div", "aria-label")).toBe("Legal name");
    expect(attr(html, "div", "data-empty")).toBe("false");
    expect(text(html, "div")).toBe("Ada Lovelace");
  });

  it("announces a missing answer and accepts a custom empty label", () => {
    const fallback = render((h) => ReadOnlyValue.view({ ariaLabel: "Middle name" }, h));
    const custom = render((h) =>
      ReadOnlyValue.view({ ariaLabel: "Middle name", value: "", emptyLabel: "Not answered" }, h),
    );

    expect(attr(fallback, "div", "data-empty")).toBe("true");
    expect(attr(fallback, '[aria-hidden="true"]', "aria-hidden")).toBe("true");
    expect(text(fallback, "div")).toContain("No value");
    expect(text(custom, "div")).toBe("Not answered");
  });

  it("marks multiline answers and submits a hidden form value", () => {
    const html = render((h) =>
      ReadOnlyValue.view(
        {
          value: "Engineering",
          formValue: "eng",
          name: "department",
          ariaLabel: "Department",
          isMultiline: true,
        },
        h,
      ),
    );

    expect(attr(html, "div", "aria-multiline")).toBe("true");
    expect(attr(html, 'input[type="hidden"]', "name")).toBe("department");
    expect(value(html, 'input[type="hidden"]')).toBe("eng");
  });

  it("renders rich children in place of plain text", () => {
    const html = render((h) =>
      ReadOnlyValue.view({ ariaLabel: "Address", children: [h.span("1 Main St")] }, h),
    );

    expect(text(html, "div")).toBe("1 Main St");
  });
});

describe("value presentation", () => {
  it("shows Input and Textarea answers without an editable control", () => {
    const input = render((h) =>
      Input.view(
        { ariaLabel: "Given name", value: "Ada", name: "given", presentation: "value" },
        h,
      ),
    );
    const textarea = render((h) =>
      Textarea.view({ ariaLabel: "Notes", value: "Line one\nLine two", presentation: "value" }, h),
    );

    expectReadOnlyAnswer(input);
    expect(has(input, 'input[type="text"]')).toBe(false);
    expect(text(input, '[role="textbox"]')).toBe("Ada");
    expect(value(input, 'input[type="hidden"]')).toBe("Ada");
    expect(attr(textarea, '[role="textbox"]', "aria-multiline")).toBe("true");
    expect(has(textarea, "textarea")).toBe(false);
  });

  it("masks password answers with a fixed length", () => {
    const html = render((h) =>
      Input.view(
        { ariaLabel: "Password", type: "password", value: "hunter2", presentation: "value" },
        h,
      ),
    );

    expect(text(html, '[role="textbox"]')).toBe("••••••••");
  });

  it("omits form submission for explicitly disabled answers", () => {
    const input = render((h) =>
      Input.view(
        {
          ariaLabel: "Given name",
          value: "Ada",
          name: "given",
          isDisabled: true,
          presentation: "value",
        },
        h,
      ),
    );
    const field = render((h) =>
      Field.input(
        {
          id: "name",
          label: "Name",
          value: "Ada",
          name: "name",
          isDisabled: true,
          presentation: "value",
        },
        h,
      ),
    );
    const native = render((h) =>
      NativeSelect.view(
        {
          value: "ops",
          options,
          ariaLabel: "Team",
          name: "team",
          isDisabled: true,
          presentation: "value",
        },
        h,
      ),
    );

    expect(has(input, 'input[type="hidden"]')).toBe(false);
    expect(has(field, 'input[type="hidden"]')).toBe(false);
    expect(has(native, 'input[type="hidden"]')).toBe(false);
  });

  it("names a bare answer through an external label", () => {
    const Host = Html.component({
      name: "ExternalLabelHost",
      model: Schema.Struct({}),
      message: Schema.Never,
    }).make({
      init: () => ({}),
      update: ($) => $.model,
      view: (h) =>
        h.div(
          Label.view({ id: "given-label", for: "given", children: ["Given name"] }, h),
          Input.view(
            { id: "given", ariaLabelledBy: "given-label", value: "Ada", presentation: "value" },
            h,
          ),
        ),
    });

    Effect.gen(function* () {
      const s = yield* HtmlScene.make(Host, {});
      s.expect(HtmlLocator.role("textbox")).toHaveAccessibleName("Given name");
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("shows option labels for native selects and radio groups", () => {
    const native = render((h) =>
      NativeSelect.view(
        { value: "ops", options, ariaLabel: "Team", name: "team", presentation: "value" },
        h,
      ),
    );
    const compact = render((h) =>
      Select.control(
        {
          value: "eng",
          options,
          ariaLabel: "Team",
          presentation: "value",
          onChange: () => undefined as never,
        },
        h,
      ),
    );
    const radio = render((h) =>
      RadioGroup.view(
        {
          name: "team",
          value: "eng",
          options,
          ariaLabel: "Team",
          presentation: "value",
          onChange: () => undefined as never,
        },
        h,
      ),
    );
    const unanswered = render((h) =>
      RadioGroup.view(
        {
          name: "team",
          options,
          ariaLabel: "Team",
          presentation: "value",
          onChange: () => undefined as never,
        },
        h,
      ),
    );

    expect(text(native, '[role="textbox"]')).toBe("Operations");
    expect(value(native, 'input[type="hidden"]')).toBe("ops");
    expect(has(native, "select")).toBe(false);
    expect(text(compact, '[role="textbox"]')).toBe("Engineering");
    expect(text(radio, '[role="textbox"]')).toBe("Engineering");
    expect(has(radio, 'input[type="radio"]')).toBe(false);
    expect(attr(unanswered, '[role="textbox"]', "data-empty")).toBe("true");
    expect(has(unanswered, 'input[type="hidden"]')).toBe(false);
  });

  it("keeps checkbox semantics read-only instead of disabled", () => {
    const html = render((h) =>
      Checkbox.view(
        {
          id: "consent",
          label: "Consented to background check",
          isChecked: true,
          presentation: "value",
          onToggle: () => undefined as never,
        },
        h,
      ),
    );

    expect(attr(html, '[role="checkbox"]', "aria-readonly")).toBe("true");
    expect(attr(html, '[role="checkbox"]', "aria-checked")).toBe("true");
    expect(attr(html, '[role="checkbox"]', "aria-disabled")).toBeUndefined();
  });

  it("formats number answers and links field labels and descriptions", () => {
    const number = render((h) =>
      NumberField.view(
        {
          id: "hours",
          label: "Hours per week",
          description: "Scheduled hours",
          value: 37.5,
          presentation: "value",
          formatValue: (value) => `${value} h`,
          onChange: () => undefined as never,
        },
        h,
      ),
    );
    const field = render((h) =>
      Field.select(
        {
          id: "team",
          label: "Team",
          description: "Primary team",
          value: "ops",
          options,
          presentation: "value",
          error: "Confirm the team",
        },
        h,
      ),
    );

    expect(text(number, '[role="textbox"]')).toBe("37.5 h");
    expect(has(number, "button")).toBe(false);
    expect(attr(number, '[role="textbox"]', "aria-labelledby")).toBe("hours-label");
    expect(attr(number, '[role="textbox"]', "aria-describedby")).toBe("hours-description");
    expect(text(field, '[role="textbox"]')).toBe("Operations");
    expect(attr(field, '[role="textbox"]', "aria-labelledby")).toBe("team-label");
    expect(attr(field, '[role="textbox"]', "aria-invalid")).toBe("true");
    expect(text(field, '[id="team-description"]')).toBe("Confirm the team");
  });
});

describe("committed input values", () => {
  const ModelSchema = Schema.Struct({ draft: Schema.String, committed: Schema.String });
  const MessageSchema = Schema.Struct({
    _tag: Schema.Literals(["Typed", "Committed"]),
    value: Schema.String,
  });
  type Message = typeof MessageSchema.Type;

  it("reports Input onChange separately from onInput", () => {
    const Host = Html.component({
      name: "InputCommitHost",
      model: ModelSchema,
      message: MessageSchema,
    }).make({
      init: () => ({ draft: "", committed: "" }),
      update: ($, message) =>
        message._tag === "Typed"
          ? { ...$.model, draft: message.value }
          : { ...$.model, committed: message.value },
      view: (h, model) =>
        h.div(
          Input.view<Message>(
            {
              ariaLabel: "Sample",
              value: model.draft,
              onInput: (value) => ({ _tag: "Typed", value }),
              onChange: (value) => ({ _tag: "Committed", value }),
            },
            h,
          ),
          h.output(model.committed),
        ),
    });

    const input = HtmlLocator.role("textbox", { name: "Sample" });
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(Host, {});
      s.type(input, "42")
        .expect(input)
        .toHaveValue("42")
        .expect(Locator.tag("output"))
        .toHaveText("")
        .change(input, "42")
        .expect(Locator.tag("output"))
        .toHaveText("42");
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("attaches commit handlers to Textarea and Field controls", () => {
    const commit = (value: string): Message => ({ _tag: "Committed", value });

    const html = render<Message>((h) =>
      h.div(
        Field.input({ id: "a", label: "A", onChange: commit }, h),
        Field.textarea({ id: "b", label: "B", onChange: commit }, h),
        Field.input({ id: "c", label: "C", isReadOnly: true, onChange: commit }, h),
        Textarea.view({ id: "notes", ariaLabel: "Notes", onChange: commit }, h),
      ),
    );

    expect(find(html, "#a").handlers["change"]).toBeDefined();
    expect(find(html, "#b").handlers["change"]).toBeDefined();
    expect(find(html, "#c").handlers["change"]).toBeUndefined();
    expect(find(html, "#notes").handlers["change"]).toBeDefined();
  });
});

describe("Button icon and link", () => {
  it("requires an accessible label for icon buttons", () => {
    const html = render((h) =>
      Button.icon({ icon: Minus, label: "Zoom out", size: "sm", onClick: undefined as never }, h),
    );

    expect(attr(html, "button", "aria-label")).toBe("Zoom out");
    expect(attr(html, "button", "type")).toBe("button");
    expect(() => render((h) => Button.icon({ icon: Minus, label: " " }, h))).toThrow(/label/);
  });

  it("keeps button semantics for link-styled actions", () => {
    const html = render((h) =>
      Button.view({ label: "Back to journeys", variant: "link", onClick: undefined as never }, h),
    );

    expect(attr(html, "button", "type")).toBe("button");
    expect(text(html, "button")).toBe("Back to journeys");
  });
});
