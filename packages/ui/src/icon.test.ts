import { CircleHelp } from "@lucide/icons";
import { describe, expect, it } from "vitest";

import * as Icon from "./icon";
import { attr, findAll, render } from "./view.test.helpers";

const rendered = (config: Icon.ViewConfig<never>) => render((h) => Icon.view(config, h));

describe("Icon.view", () => {
  it("renders Lucide data as a sized SVG", () => {
    const html = rendered({ icon: CircleHelp, size: 20, strokeWidth: 1.5 });

    expect(attr(html, "svg", "data-lucide-icon")).toBe(CircleHelp.name);
    expect(attr(html, "svg", "width")).toBe("20");
    expect(attr(html, "svg", "height")).toBe("20");
    expect(attr(html, "svg", "stroke-width")).toBe("1.5");
    expect(findAll(html, "circle")).toHaveLength(1);
    expect(findAll(html, "path")).toHaveLength(2);
  });

  it("is decorative by default and supports a standalone accessible label", () => {
    const decorative = rendered({ icon: CircleHelp });
    const labelled = rendered({ icon: CircleHelp, label: "Help" });

    expect(attr(decorative, "svg", "aria-hidden")).toBe("true");
    expect(attr(labelled, "svg", "role")).toBe("img");
    expect(attr(labelled, "svg", "aria-label")).toBe("Help");
  });
});
