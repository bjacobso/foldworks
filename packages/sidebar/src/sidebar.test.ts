import { Blocks, Table2, User } from "@lucide/icons";
import { Effect, Schema as S } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { describe, expect, it } from "vitest";

import { Message } from "./message";
import { init, Model } from "./model";
import { update } from "./update";
import { view } from "./view";

describe("Sidebar", () => {
  it("owns controlled desktop and mobile visibility state", () => {
    const initial = init({ id: "test-sidebar" });
    const collapsed = update(initial, Message.ToggledCollapsed()).model;
    const opened = update(collapsed, Message.ToggledMobile()).model;
    const closed = update(opened, Message.ClosedMobile()).model;

    expect(collapsed.isCollapsed).toBe(true);
    expect(collapsed.announcement).toBe("Navigation collapsed.");
    expect(opened.isMobileOpen).toBe(true);
    expect(closed.isMobileOpen).toBe(false);
  });

  it("renders grouped navigation, inset content, triggers, and active state", () => {
    const Demo = Html.component({
      name: "SidebarStaticDemo",
      model: Model,
      message: Message,
    }).make({
      init: () => init({ id: "test-sidebar" }),
      update: ($, message) => $.set(update($.model, message).model),
      view: (h, model) =>
        view(
          {
            model,
            toParentMessage: (m) => m,
            brand: { title: "Foldworks", description: "Primitives", href: "/", icon: Blocks },
            groups: [
              {
                id: "packages",
                label: "Packages",
                items: [
                  {
                    id: "data",
                    label: "Data grid",
                    href: "/data",
                    icon: Table2,
                    isActive: true,
                    badge: "New",
                  },
                ],
              },
            ],
            header: h.header.children("Header"),
            content: h.div.children("Content"),
            footer: { title: "Ben", description: "Owner", icon: User },
          },
          h,
        ),
    });

    Effect.gen(function* () {
      const s = yield* HtmlScene.make(Demo, {});
      s.expect(Locator.attr("data-sidebar-provider", "test-sidebar")).toHaveAttribute(
        "data-state",
        "expanded",
      );
      s.expect(
        Locator.inside(Locator.attr("data-sidebar", "desktop"), Locator.attr("href", "/data")),
      ).toHaveAttribute("aria-current", "page");
      s.expect(Locator.attr("aria-controls", "test-sidebar-desktop")).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      s.expect(Locator.attr("data-sidebar", "mobile")).toHaveAttribute("aria-hidden", "true");
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("renders message-driven items that dispatch their message and close the mobile drawer", () => {
    const ParentMessage = UiSchema.TaggedEnum({
      Opened: { page: S.String },
      Sidebar: { message: Message },
    });
    type Parent = typeof ParentMessage.Type;

    const State = S.Struct({
      opened: S.Array(S.String),
      sidebar: Model,
    });

    const Demo = Html.component({
      name: "SidebarInteractiveDemo",
      model: State,
      message: ParentMessage,
    }).make({
      init: () => ({
        opened: [],
        sidebar: update(init({ id: "pages" }), Message.ToggledMobile()).model,
      }),
      update: ($, message) =>
        ParentMessage.match(message, {
          Opened: ({ page }) => $.evolve({ opened: (prev) => [...prev, page] }),
          Sidebar: ({ message: sub }) => $.evolve({ sidebar: update($.model.sidebar, sub).model }),
        }),
      view: (h, model) =>
        view<Parent>(
          {
            model: model.sidebar,
            toParentMessage: (message) => ParentMessage.Sidebar({ message }),
            brand: { title: "Foldworks", href: "/", icon: Blocks },
            groups: [
              {
                id: "pages",
                items: [
                  {
                    id: "identity",
                    label: "Identity",
                    onClick: ParentMessage.Opened({ page: "identity" }),
                    icon: Table2,
                    isActive: model.opened.at(-1) === "identity",
                    count: 4,
                    countLabel: "4 hidden fields",
                    items: [
                      {
                        id: "address",
                        label: "Address",
                        onClick: ParentMessage.Opened({ page: "address" }),
                        count: 2,
                      },
                    ],
                  },
                  { id: "docs", label: "Docs", href: "/docs", icon: Table2 },
                ],
              },
            ],
            header: h.header.children("Header"),
            content: h.div.children("Content"),
          },
          h,
        ),
    });

    const desktop = Locator.attr("data-sidebar", "desktop");
    const mobile = Locator.attr("data-sidebar", "mobile");

    Effect.gen(function* () {
      const s = yield* HtmlScene.make(Demo, {});
      s.expect(mobile)
        .toHaveAttribute("aria-hidden", "false")
        .expect(Locator.inside(desktop, Locator.attr("data-sidebar-item", "identity")))
        .toHaveAttribute("type", "button")
        .expect(Locator.inside(desktop, Locator.attr("data-sidebar-item", "docs")))
        .toHaveAttribute("href", "/docs")
        .click(Locator.inside(mobile, Locator.attr("data-sidebar-item", "identity")))
        .expect(mobile)
        .toHaveAttribute("aria-hidden", "true")
        .expect(Locator.inside(desktop, Locator.attr("data-sidebar-item", "identity")))
        .toHaveAttribute("aria-current", "page")
        .expect(Locator.inside(desktop, Locator.attr("data-sidebar-item", "identity")))
        .toHaveAttribute("aria-label", false)
        .expect(
          Locator.inside(
            Locator.inside(desktop, Locator.attr("data-sidebar-item", "identity")),
            Locator.attr("data-count", "4"),
          ),
        )
        .toExist()
        .expect(
          Locator.inside(
            Locator.inside(desktop, Locator.attr("data-sidebar-item", "address")),
            Locator.attr("data-count", "2"),
          ),
        )
        .toExist();
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("hides item counts while the desktop sidebar is collapsed", () => {
    const Demo = Html.component({
      name: "SidebarCollapsedDemo",
      model: Model,
      message: Message,
    }).make({
      init: () => update(init({ id: "collapsed" }), Message.ToggledCollapsed()).model,
      update: ($, message) => $.set(update($.model, message).model),
      view: (h, model) =>
        view(
          {
            model,
            toParentMessage: (m) => m,
            brand: { title: "Foldworks", href: "/", icon: Blocks },
            groups: [
              {
                id: "pages",
                items: [{ id: "identity", label: "Identity", href: "/", icon: Table2, count: 4 }],
              },
            ],
            header: h.header.children("Header"),
            content: h.div.children("Content"),
          },
          h,
        ),
    });

    const desktop = Locator.attr("data-sidebar", "desktop");
    const mobile = Locator.attr("data-sidebar", "mobile");

    Effect.gen(function* () {
      const s = yield* HtmlScene.make(Demo, {});
      s.expect(Locator.inside(desktop, Locator.attr("data-count")))
        .toBeAbsent()
        .expect(Locator.inside(mobile, Locator.attr("data-count")))
        .toExist()
        .expect(Locator.inside(desktop, Locator.attr("data-sidebar-item", "identity")))
        .toHaveAttribute("aria-label", "Identity");
    }).pipe(Effect.scoped, Effect.runSync);
  });
});
