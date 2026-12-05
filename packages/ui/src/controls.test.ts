import { describe, expect, it } from "vitest";

import * as Checkbox from "./checkbox";
import * as Fieldset from "./fieldset";
import * as Select from "./select";
import * as Switch from "./switch";
import { attr, render } from "./view.test.helpers";

describe("styled choice controls", () => {
  it("preserves checkbox semantics and description linkage", () => {
    const html = render((h) =>
      Checkbox.view(
        {
          id: "terms",
          label: "Accept terms",
          description: "Required to continue",
          isChecked: true,
          onToggle: () => undefined as never,
        },
        h,
      ),
    );

    expect(attr(html, "button", "role")).toBe("checkbox");
    expect(attr(html, "button", "aria-checked")).toBe("true");
    const describedBy = attr(html, "button", "aria-describedby");
    expect(describedBy).toBe("terms-description");
    expect(attr(html, `[id="${describedBy}"]`, "id")).toBe(describedBy);
  });

  it("preserves switch semantics", () => {
    const html = render((h) =>
      Switch.view(
        {
          id: "updates",
          label: "Product updates",
          isChecked: false,
          onToggle: () => undefined as never,
        },
        h,
      ),
    );

    expect(attr(html, "button", "role")).toBe("switch");
    expect(attr(html, "button", "aria-checked")).toBe("false");
    expect(attr(html, "button", "aria-describedby")).toBeUndefined();
  });

  it("links fieldset descriptions without owning child behavior", () => {
    const html = render((h) =>
      Fieldset.view(
        {
          id: "preferences",
          legend: "Preferences",
          description: "Choose your defaults",
          children: ["Content"],
        },
        h,
      ),
    );

    expect(attr(html, "fieldset", "aria-describedby")).toBe("preferences-description");
    const legendId = attr(html, "legend", "id");
    expect(legendId).toBeDefined();
    expect(attr(html, "fieldset", "aria-labelledby")).toBe(legendId);
    expect(attr(html, '[id="preferences-description"]', "id")).toBe("preferences-description");
  });

  it("supports a disabled compact select", () => {
    const html = render((h) =>
      Select.control(
        {
          value: "managed",
          options: [{ value: "managed", label: "Managed" }],
          ariaLabel: "Billing region",
          isDisabled: true,
          onChange: () => undefined as never,
        },
        h,
      ),
    );

    expect(attr(html, "select", "disabled")).toBe("");
    expect(attr(html, "select", "aria-label")).toBe("Billing region");
  });
});
