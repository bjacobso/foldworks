import * as stylex from "@stylexjs/stylex";
import { Circle } from "@lucide/icons";
import { describe, expect, it } from "vitest";

import { Button, Card, Field } from "./index";
import { attr, find, render } from "./view.test.helpers";

const styles = stylex.create({
  root: { color: "green" },
  rootSlot: { color: "blue" },
  internalSlot: { color: "purple" },
});

describe("composition contract", () => {
  it("orders root sx overrides and supports root slot attributes", () => {
    const html = render((h) =>
      Card.view(h, {
        title: "Review",
        children: ["Content"],
        sx: styles.root,
        slotProps: {
          root: {
            attrs: { "data-composition-root": "card" },
            sx: styles.rootSlot,
          },
        },
      }),
    );

    expect(attr(html, "section", "class")).toContain("root rootSlot");
    expect(attr(html, "section", "data-composition-root")).toBe("card");
  });

  it("styles and augments named internal slots", () => {
    const html = render((h) =>
      Card.view(h, {
        title: "Review",
        children: ["Content"],
        slotProps: {
          content: {
            attrs: { "data-composition-slot": "content" },
            sx: styles.internalSlot,
          },
        },
      }),
    );

    expect(attr(html, '[data-composition-slot="content"]', "class")).toContain("internalSlot");
  });

  it("uses the same slot shape for behavioral and form components", () => {
    const button = render((h) =>
      Button.view(h, {
        label: "Continue",
        icon: Circle,
        slotProps: {
          startIcon: { attrs: { "data-composition-slot": "start-icon" } },
          label: {
            attrs: { "data-composition-slot": "label" },
            sx: styles.internalSlot,
          },
        },
      }),
    );
    const field = render((h) =>
      Field.input(h, {
        id: "name",
        label: "Name",
        slotProps: {
          control: {
            attrs: { "data-composition-slot": "control" },
            sx: styles.internalSlot,
          },
        },
      }),
    );

    expect(attr(button, '[data-composition-slot="start-icon"]', "data-composition-slot")).toBe(
      "start-icon",
    );
    expect(attr(button, '[data-composition-slot="label"]', "class")).toContain("internalSlot");
    expect(attr(field, '[data-composition-slot="control"]', "class")).toContain("internalSlot");
  });

  it("renders a button-styled label around file inputs", () => {
    const upload = render((h) =>
      Button.view(h, {
        as: "label",
        label: "Upload schema",
        children: [h.input.attr("type", "file").attr("aria-label", "Schema file")],
      }),
    );

    expect(find(upload, "label")).toBeDefined();
    expect(attr(upload, "input", "type")).toBe("file");
  });
});
