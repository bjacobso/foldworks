import * as stylex from "@stylexjs/stylex";
import { describe, expect, it } from "vitest";

import { Item, Table, Tooltip } from "./index";
import { attr, find, inlineStyle, render } from "./view.test.helpers";

const styles = stylex.create({ override: { color: "purple" } });

describe("dense display components", () => {
  it("keeps static item actions separate and gives interactive items native controls", () => {
    const staticItem = render((h) =>
      Item.view(
        {
          title: "Report",
          actions: [h.button.attr("type", "button").children("Open")],
        },
        h,
      ),
    );
    const buttonItem = render((h) =>
      Item.view(
        {
          title: "Show report",
          description: "Updated today",
          onClick: "open" as never,
          isSelected: true,
          isPressed: false,
          trailing: ["2"],
        },
        h,
      ),
    );
    const disabledLink = render((h) =>
      Item.view(
        {
          title: "Unavailable report",
          href: "/reports/old",
          isDisabled: true,
        },
        h,
      ),
    );

    expect(find(staticItem, "div button")).toBeDefined();
    expect(attr(buttonItem, "button", "type")).toBe("button");
    expect(attr(buttonItem, "button", "aria-current")).toBe("true");
    expect(attr(buttonItem, "button", "aria-pressed")).toBe("false");
    expect(find(buttonItem, "button span span")).toBeDefined();
    expect(attr(disabledLink, "a", "aria-disabled")).toBe("true");
    expect(attr(disabledLink, "a", "href")).toBeUndefined();
  });

  it("keys configured rows and applies column, cell, row, and slot attributes", () => {
    const table = render((h) =>
      Table.view(
        {
          caption: "Invoices",
          rowHeaders: true,
          columns: [
            { label: "Invoice", width: "12rem" },
            { label: "Amount", align: "end" },
          ],
          slotProps: {
            headerCell: { attrs: { "data-slot": "header" } },
            cell: { attrs: { "data-slot": "cell" }, sx: styles.override },
          },
          rows: [
            {
              key: "invoice-1",
              cells: ["INV-001", { content: "$120", align: "center", colSpan: 2 }],
              onClick: "open" as never,
              isSelected: true,
              tone: "info",
              ariaLabel: "Open invoice 1",
            },
          ],
        },
        h,
      ),
    );

    expect(find(table, "tbody tr").elementKey).toBe("invoice-1");
    expect(attr(table, "caption", "id")).toBeUndefined();
    expect(inlineStyle(table, "col")["width"]).toBe("12rem");
    expect(attr(table, "thead th", "scope")).toBe("col");
    expect(attr(table, "thead th", "data-slot")).toBe("header");
    expect(attr(table, "tbody tr", "data-tone")).toBe("info");
    expect(attr(table, "tbody tr", "data-selected")).toBe("true");
    expect(attr(table, "tbody th", "scope")).toBe("row");
    expect(attr(table, "tbody th", "data-slot")).toBe("cell");
    expect(attr(table, "tbody th", "class")).toContain("override");
    expect(attr(table, "tbody button", "aria-label")).toBe("Open invoice 1");
    expect(attr(table, "tbody td", "colspan")).toBe("2");
  });

  it("renders stateless tooltip descriptions with a custom trigger and slot props", () => {
    const tooltip = render((h) =>
      Tooltip.view(
        {
          mode: "stateless",
          id: "save-help",
          trigger: ["Save"],
          label: "Saves this draft",
          placement: "bottom",
          slotProps: {
            trigger: { attrs: { "data-slot": "trigger" }, sx: styles.override },
            panel: { attrs: { "data-slot": "panel" } },
          },
          renderTrigger: (applyTrigger, children, builder) =>
            builder.button
              .pipe(applyTrigger)
              .attr("type", "button")
              .children(...children),
        },
        h,
      ),
    );
    const defaultTrigger = render((h) =>
      Tooltip.view(
        {
          mode: "stateless",
          trigger: ["Details"],
          label: "More information",
        },
        h,
      ),
    );

    expect(attr(tooltip, "button", "aria-describedby")).toBe("save-help");
    expect(attr(tooltip, "button", "data-slot")).toBe("trigger");
    expect(attr(tooltip, "button", "class")).toContain("override");
    expect(attr(tooltip, '[role="tooltip"]', "id")).toBe("save-help");
    expect(attr(tooltip, '[role="tooltip"]', "data-slot")).toBe("panel");
    expect(attr(defaultTrigger, "[aria-description]", "aria-description")).toBe("More information");
    expect(attr(defaultTrigger, "[aria-description]", "tabindex")).toBe("0");
  });
});
