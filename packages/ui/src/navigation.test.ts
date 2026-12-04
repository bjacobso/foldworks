import { Effect, Schema } from "effect";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Breadcrumb, Sidebar, TabBar, collapseBreadcrumbItems } from "./navigation";
import { attr, find, has, render, text } from "./view.test.helpers";

const ScreenSchema = Schema.Literals(["overview", "form", "scenarios", "translations"]);
type Screen = typeof ScreenSchema.Type;
const SelectedSchema = Schema.Struct({ _tag: Schema.Literal("Selected"), value: ScreenSchema });
type Selected = typeof SelectedSchema.Type;
const Selected = (value: Screen): Selected => ({ _tag: "Selected", value });

const makeScreens = <Message>(h: Html.H<Message>) =>
  [
    { value: "overview", label: "Overview" },
    { value: "form", label: "Form", href: "#form" },
    {
      value: "scenarios",
      label: "Scenarios",
      badge: [h.span.attr("data-badge", "failures").children("2 failing")],
    },
    { value: "translations", label: "Translations", hint: "Planned", isDisabled: true },
  ] as const;

describe("Breadcrumb", () => {
  it("renders message-driven items as buttons and href items as links", () => {
    const html = render((h) =>
      Breadcrumb.view(
        {
          items: [
            { label: "Home", href: "/" },
            { label: "Schemas", onClick: {} as never },
          ],
          current: "Invoice",
        },
        h,
      ),
    );

    expect(attr(html, "a", "href")).toBe("/");
    expect(find(html, "button")).toBeDefined();
    expect(attr(html, '[aria-current="page"]', "aria-current")).toBe("page");
  });

  it("collapses the middle and exposes an actionable overflow control", () => {
    const items = ["Home", "Workspace", "Project", "Folder", "Schema"].map((label) => ({
      label,
      href: "#",
    }));
    const entries = collapseBreadcrumbItems(items, "Invoice", {
      maxItems: 4,
      itemsBeforeCollapse: 1,
      itemsAfterCollapse: 2,
    });
    const html = render((h) =>
      Breadcrumb.view(
        {
          items,
          current: "Invoice",
          maxItems: 4,
          itemsBeforeCollapse: 1,
          itemsAfterCollapse: 2,
          onExpand: {} as never,
        },
        h,
      ),
    );

    expect(entries.map((entry) => entry.kind)).toEqual(["item", "overflow", "item", "current"]);
    expect(attr(html, "button", "aria-label")).toBe("Show 3 hidden breadcrumb items");
  });

  it("rejects collapse settings that cannot fit the overflow item", () => {
    expect(() =>
      collapseBreadcrumbItems([{ label: "A" }, { label: "B" }, { label: "C" }], "D", {
        maxItems: 2,
      }),
    ).toThrow(/must fit/);
  });
});

describe("TabBar", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders a navigation landmark with current, hinted, disabled, and trailing content", () => {
    const html = render((h) =>
      TabBar.view(
        {
          id: "bundle",
          ariaLabel: "Bundle views",
          value: "overview",
          tabs: makeScreens(h),
          onChange: (value) => Selected(value) as never,
          trailing: [h.span.attr("data-release", "ready").children("Ready")],
        },
        h,
      ),
    );

    expect(attr(html, "nav", "aria-label")).toBe("Bundle views");
    expect(attr(html, "nav", "data-tab-bar")).toBe("navigation");
    expect(attr(html, '[id="bundle-tab-overview"]', "aria-current")).toBe("page");
    expect(attr(html, '[id="bundle-tab-form"]', "aria-current")).toBeUndefined();
    expect(attr(html, '[id="bundle-tab-form"]', "href")).toBe("#form");
    expect(find(html, '[id="bundle-tab-scenarios"] [data-badge="failures"]')).toBeDefined();
    expect(attr(html, '[id="bundle-tab-translations"]', "aria-disabled")).toBe("true");
    expect(attr(html, '[id="bundle-tab-translations"]', "aria-describedby")).toBe(
      "bundle-tab-translations-hint",
    );
    expect(text(html, '[id="bundle-tab-translations-hint"]')).toBe("Planned");
    expect(find(html, '[data-release="ready"]')).toBeDefined();
    expect(has(html, '[role="tab"]')).toBe(false);
  });

  it("dispatches navigation messages but never for disabled tabs", () => {
    const NavHost = Html.component({
      name: "TabBarNavHost",
      model: ScreenSchema,
      message: SelectedSchema,
    }).make({
      init: () => "overview",
      update: (_$, message) => message.value,
      view: (h, model) =>
        TabBar.view<Selected, Screen>(
          {
            id: "bundle",
            ariaLabel: "Bundle views",
            value: model,
            tabs: makeScreens(h),
            onChange: Selected,
          },
          h,
        ),
    });

    Effect.gen(function* () {
      const s = yield* HtmlScene.make(NavHost, {});
      s.click(Locator.attr("id", "bundle-tab-scenarios"))
        .expect(Locator.attr("id", "bundle-tab-scenarios"))
        .toHaveAttribute("aria-current", "page");
    }).pipe(Effect.scoped, Effect.runSync);

    const html = render((h) =>
      TabBar.view(
        {
          id: "bundle",
          ariaLabel: "Bundle views",
          value: "overview",
          tabs: makeScreens(h),
          onChange: (value) => Selected(value) as never,
        },
        h,
      ),
    );
    const disabled = find(html, '[id="bundle-tab-translations"]');
    expect(disabled.handlers["click"]).toBeUndefined();
    expect(disabled.tag).toBe("button");
  });

  it("uses tablist semantics with one tab stop and arrow-key selection that skips disabled tabs", () => {
    vi.stubGlobal("document", { getElementById: () => null });
    vi.stubGlobal("HTMLElement", class {});
    const tab = (value: Screen) => Locator.attr("id", TabBar.tabId("bundle", value));

    const TablistHost = Html.component({
      name: "TabBarTablistHost",
      model: ScreenSchema,
      message: SelectedSchema,
    }).make({
      init: () => "scenarios",
      update: (_$, message) => message.value,
      view: (h, model) =>
        TabBar.view<Selected, Screen>(
          {
            id: "bundle",
            ariaLabel: "Bundle views",
            semantics: "tablist",
            panelId: "bundle-panel",
            value: model,
            tabs: makeScreens(h),
            onChange: Selected,
          },
          h,
        ),
    });

    Effect.gen(function* () {
      const s = yield* HtmlScene.make(TablistHost, {});
      s.expect(HtmlLocator.role("tablist"))
        .toHaveAttribute("aria-label", "Bundle views")
        .expect(tab("scenarios"))
        .toHaveAttribute("aria-selected", "true")
        .expect(tab("scenarios"))
        .toHaveAttribute("tabindex", "0")
        .expect(tab("overview"))
        .toHaveAttribute("tabindex", "-1")
        .expect(tab("overview"))
        .toHaveAttribute("aria-controls", "bundle-panel")
        .keydown(tab("scenarios"), "ArrowRight")
        .expect(tab("overview"))
        .toHaveAttribute("aria-selected", "true")
        .keydown(tab("overview"), "ArrowLeft")
        .expect(tab("scenarios"))
        .toHaveAttribute("aria-selected", "true")
        .keydown(tab("scenarios"), "Home")
        .expect(tab("overview"))
        .toHaveAttribute("aria-selected", "true")
        .keydown(tab("overview"), "End")
        .expect(tab("scenarios"))
        .toHaveAttribute("aria-selected", "true");
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("falls back to the first enabled tab as the tab stop when nothing is selected", () => {
    const html = render((h) =>
      TabBar.view(
        {
          id: "bundle",
          ariaLabel: "Bundle views",
          semantics: "tablist",
          tabs: [
            { value: "translations", label: "Translations", isDisabled: true },
            { value: "form", label: "Form" },
          ],
          onChange: (value) => Selected(value) as never,
        },
        h,
      ),
    );

    expect(attr(html, '[id="bundle-tab-translations"]', "tabindex")).toBe("-1");
    expect(attr(html, '[id="bundle-tab-form"]', "tabindex")).toBe("0");
    expect(attr(html, '[id="bundle-tab-form"]', "aria-selected")).toBe("false");
  });
});

describe("Sidebar", () => {
  it("renders href items as links, message items as buttons, and per-item counts", () => {
    const html = render((h) =>
      Sidebar.view(
        {
          groups: [
            {
              label: "Pages",
              items: [
                { label: "Home", href: "/" },
                { label: "Page 1", onClick: Selected("form") as never, isCurrent: true, count: 12 },
                {
                  label: "Page 2",
                  onClick: Selected("scenarios") as never,
                  count: 3,
                  countLabel: "3 hidden fields",
                },
                { label: "Archive" },
              ],
            },
          ],
        },
        h,
      ),
    );

    expect(attr(html, "a", "href")).toBe("/");
    const current = find(html, '[aria-current="page"]');
    expect(current.tag).toBe("button");
    expect(current.attrs["type"]).toBe("button");
    expect(text(html, '[aria-current="page"] [data-count]')).toBe("12");
    expect(text(html, '[data-count="3"]')).toBe("33 hidden fields");
    expect(attr(html, '[data-count="3"] [aria-hidden]', "aria-hidden")).toBe("true");
  });
});
