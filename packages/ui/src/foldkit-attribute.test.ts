import { describe, expect, it } from "vitest";

import { applySlot } from "./catalog.shared";
import { attr, render } from "./view.test.helpers";

describe("effect/ui element builder attributes", () => {
  it("applies slot attributes and classes onto HTML builders", () => {
    const html = render((h) =>
      h.div
        .pipe(applySlot({ attrs: { "data-test": "ok", role: "note" }, class: "custom" }))
        .children("hello"),
    );

    expect(attr(html, "div", "data-test")).toBe("ok");
    expect(attr(html, "div", "role")).toBe("note");
    expect(attr(html, "div", "class")).toContain("custom");
  });
});
