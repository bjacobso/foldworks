import { describe, expect, it } from "vitest";

import { Loader, Skeleton, Spinner } from "./index";
import { attr, findAll, inlineStyle, render, text } from "./view.test.helpers";

describe("loading primitives", () => {
  it("keeps skeletons decorative by default and exposes labeled standalone statuses", () => {
    const decorative = render((h) => Skeleton.view({}, h));
    const labeled = render((h) => Skeleton.view({ label: "Loading profile" }, h));

    expect(attr(decorative, "div", "aria-hidden")).toBe("true");
    expect(attr(decorative, "div", "role")).toBeUndefined();
    expect(attr(labeled, '[role="status"]', "aria-label")).toBe("Loading profile");
    expect(text(labeled, ".visuallyHidden")).toBe("Loading profile");
  });

  it("supports compact dimensions, shapes, static indicators, and root customization", () => {
    const html = render((h) =>
      Skeleton.view(
        {
          shape: "text",
          width: "60%",
          height: "10px",
          isAnimated: false,
          attrs: { id: "placeholder" },
          slotProps: { root: { attrs: { "data-slot": "root" } } },
        },
        h,
      ),
    );
    const circle = render((h) => Skeleton.view({ shape: "circle" }, h));

    expect(inlineStyle(html, "#placeholder")).toMatchObject({ height: "10px", width: "60%" });
    expect(attr(html, "#placeholder", "class")).toContain("skeletonText");
    expect(attr(html, "#placeholder", "class")).toContain("loadingStatic");
    expect(attr(html, "#placeholder", "data-slot")).toBe("root");
    expect(attr(circle, "div", "class")).toContain("skeletonCircle");
  });

  it("labels standalone spinners and removes status semantics for decorative ones", () => {
    const standalone = render((h) => Spinner.view({}, h));
    const decorative = render((h) =>
      Spinner.view({ decorative: true, size: "lg", isAnimated: false }, h),
    );

    expect(attr(standalone, "span", "role")).toBe("status");
    expect(text(standalone, "span")).toBe("Loading");
    expect(attr(decorative, "span", "aria-hidden")).toBe("true");
    expect(attr(decorative, "span", "role")).toBeUndefined();
    expect(attr(decorative, "span", "aria-label")).toBeUndefined();
    expect(attr(decorative, "span", "class")).toContain("spinnerLg");
    expect(attr(decorative, "span", "class")).toContain("loadingStatic");
  });

  it("composes one polite status with visible text and a decorative spinner", () => {
    const html = render((h) => Loader.view({ label: "Saving", size: "md" }, h));

    expect(findAll(html, '[role="status"]')).toHaveLength(1);
    expect(attr(html, '[role="status"]', "aria-label")).toBe("Saving");
    expect(attr(html, '[role="status"]', "aria-live")).toBe("polite");
    expect(attr(html, '[role="status"]', "aria-atomic")).toBe("true");
    expect(attr(html, ".spinner", "aria-hidden")).toBe("true");
    expect(attr(html, ".spinner", "class")).toContain("spinnerMd");
    expect(text(html, ".loaderLabel")).toBe("Saving");
    expect(attr(html, ".loaderLabel", "class")).not.toContain("visuallyHidden");
  });

  it("groups decorative placeholders under one hidden label and supports content slots", () => {
    const html = render((h) =>
      Loader.view(
        {
          label: "Loading account",
          hideLabel: true,
          children: [Skeleton.view({ shape: "circle" }, h), Skeleton.view({ shape: "text" }, h)],
          slotProps: { content: { attrs: { id: "placeholders" } } },
        },
        h,
      ),
    );

    expect(findAll(html, '[role="status"]')).toHaveLength(1);
    expect(findAll(html, ".spinner")).toHaveLength(0);
    expect(attr(html, '[role="status"]', "class")).toContain("loaderBlock");
    expect(attr(html, "#placeholders", "aria-hidden")).toBe("true");
    expect(findAll(html, ".skeleton")).toHaveLength(2);
    expect(attr(html, ".loaderLabel", "class")).toContain("visuallyHidden");
    expect(text(html, ".loaderLabel")).toBe("Loading account");
  });
});
