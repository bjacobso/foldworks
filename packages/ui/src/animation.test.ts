import { describe, expect, it } from "vitest";

import * as Animation from "./stateful/animation";
import { attr, find, has, render } from "./view.test.helpers";

describe("styled animation", () => {
  it("keeps a collapsed field mounted and inert while hidden", () => {
    const html = render(
      (h) =>
        Animation.view(
          {
            id: "follow-up",
            open: false,
            effect: "collapse",
            content: h.input.attr("aria-label", "Follow-up answer"),
          },
          h,
        ) ?? h.div(),
    );

    expect(attr(html, "#follow-up", "data-closed")).toBe("");
    expect(attr(html, "#follow-up", "aria-hidden")).toBe("true");
    expect(attr(html, "#follow-up", "inert")).toBe("");
    expect(find(html, "#follow-up input")).toBeDefined();
  });

  it("sets data-open when showing and removes hidden/inert attributes", () => {
    const html = render(
      (h) =>
        Animation.view(
          {
            id: "follow-up",
            open: true,
            effect: "collapse",
            content: h.input.attr("aria-label", "Follow-up answer"),
          },
          h,
        ) ?? h.div(),
    );

    expect(attr(html, "#follow-up", "data-open")).toBe("");
    expect(attr(html, "#follow-up", "data-closed")).toBeUndefined();
    expect(attr(html, "#follow-up", "aria-hidden")).toBeUndefined();
    expect(attr(html, "#follow-up", "inert")).toBeUndefined();
  });

  it("unmounts a closed fade element by default and keeps it mounted when keepMounted is true", () => {
    const unmounted = render((h) =>
      h.div(
        Animation.view(
          {
            id: "flash",
            open: false,
            effect: "fade",
            content: h.span("Done"),
          },
          h,
        ),
      ),
    );
    const kept = render((h) =>
      h.div(
        Animation.view(
          {
            id: "flash",
            open: false,
            effect: "fade",
            keepMounted: true,
            content: h.span("Done"),
          },
          h,
        ),
      ),
    );

    expect(has(unmounted, "#flash")).toBe(false);
    expect(attr(kept, "#flash", "data-closed")).toBe("");
  });
});
