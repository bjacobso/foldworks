import { describe, expect, it } from "vitest";

import * as Field from "./field";
import { attr, find, render } from "./view.test.helpers";

const controls = [
  [
    "input",
    (description?: string) =>
      render((h) =>
        Field.input(h, {
          id: "name",
          label: "Name",
          ...(description === undefined ? {} : { description }),
        }),
      ),
  ],
  [
    "textarea",
    (description?: string) =>
      render((h) =>
        Field.textarea(h, {
          id: "notes",
          label: "Notes",
          ...(description === undefined ? {} : { description }),
        }),
      ),
  ],
  [
    "select",
    (description?: string) =>
      render((h) =>
        Field.select(h, {
          id: "role",
          label: "Role",
          ...(description === undefined ? {} : { description }),
          options: [],
        }),
      ),
  ],
] as const;

describe("Field accessibility", () => {
  for (const [selector, renderControl] of controls) {
    it(`links ${selector} descriptions to the control`, () => {
      const html = renderControl("Helpful context");
      const describedBy = attr(html, selector, "aria-describedby");

      expect(describedBy).toBeDefined();
      expect(attr(html, "p", "id")).toBe(describedBy);
    });

    it(`does not leave a dangling ${selector} description reference`, () => {
      const html = renderControl();
      const describedBy = attr(html, selector, "aria-describedby");

      expect(describedBy).toBeUndefined();
    });
  }

  it("supports adornments, minimum multiline rows, and keyboard handlers", () => {
    const input = render((h) =>
      Field.input(h, {
        id: "amount",
        label: "Amount",
        description: "In US dollars",
        startAdornment: ["$"],
        endAdornment: ["USD"],
        onKeyDown: () => undefined as never,
      }),
    );
    const textarea = render((h) =>
      Field.textarea(h, {
        id: "query",
        label: "Query",
        minRows: 5,
        onKeyDown: () => undefined as never,
      }),
    );

    expect(attr(input, "input", "aria-describedby")).toBeDefined();
    expect(find(textarea, "textarea")).toBeDefined();
  });

  it("rejects invalid minimum row counts", () => {
    expect(() =>
      render((h) => Field.textarea(h, { id: "query", label: "Query", minRows: 0 })),
    ).toThrow(/positive integer/);
  });
});
