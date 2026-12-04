import type { LucideIconData } from "@lucide/icons";
import { Menu, PanelLeft, X } from "@lucide/icons";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { applySx, Icon, type StyleInput } from "@foldworks/ui";

import { Message } from "./message";
import type { Model } from "./model";
import { styles } from "./styles";

/**
 * Supply `href` for router-driven applications, `onClick` for applications that
 * navigate with messages, or both. Activating either kind also closes the mobile drawer.
 */
export type NavigationTarget<ParentMessage> = Readonly<{
  href?: string;
  /** Opt out of client-side router interception (`rel="external"`). */
  external?: boolean;
  onClick?: ParentMessage;
}>;

export type NavigationSubItem<ParentMessage = never> = NavigationTarget<ParentMessage> &
  Readonly<{
    id: string;
    label: string;
    isActive?: boolean;
    /** Trailing count, such as the number of fields on a page. */
    count?: number | string;
    /** Accessible replacement for the visible count, for example "3 hidden fields". */
    countLabel?: string;
  }>;

export type NavigationItem<ParentMessage = never> = NavigationTarget<ParentMessage> &
  Readonly<{
    id: string;
    label: string;
    icon: LucideIconData;
    isActive?: boolean;
    badge?: string;
    /** Trailing count, such as the number of fields on a page. Hidden while collapsed. */
    count?: number | string;
    /** Accessible replacement for the visible count, for example "3 hidden fields". */
    countLabel?: string;
    items?: ReadonlyArray<NavigationSubItem<ParentMessage>>;
  }>;

export type NavigationGroup<ParentMessage = never> = Readonly<{
  id: string;
  label?: string;
  items: ReadonlyArray<NavigationItem<ParentMessage>>;
}>;

export type Brand = Readonly<{
  title: string;
  description?: string;
  href: string;
  icon: LucideIconData;
}>;

export type Identity = Readonly<{
  title: string;
  description?: string;
  icon: LucideIconData;
}>;

export type ViewConfig<ParentMessage> = Readonly<{
  model: Model;
  toParentMessage: (message: Message) => ParentMessage;
  brand: Brand;
  groups: ReadonlyArray<NavigationGroup<ParentMessage>>;
  header: View.Input<ParentMessage>;
  content: View.Input<ParentMessage>;
  footer?: Identity;
  ariaLabel?: string;
  variant?: "inset" | "sidebar";
  collapsible?: "icon" | "offcanvas" | "none";
}>;

/** A link for `href` targets, otherwise a button. Both dispatch `onClick` and close the mobile drawer. */
const navigationControl = <ParentMessage>(
  target: NavigationTarget<ParentMessage>,
  recipe: ReadonlyArray<StyleInput>,
  attrs: Readonly<Record<string, string | undefined>>,
  isMobile: boolean,
  toParentMessage: (message: Message) => ParentMessage,
  children: ReadonlyArray<View.Input<ParentMessage>>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const closeMobile = toParentMessage(Message.ClosedMobile());
  const attachHandlers = <B extends { on: (...args: any[]) => B }>(builder: B): B => {
    if (target.onClick === undefined) {
      return builder.on("click", closeMobile);
    }
    if (!isMobile) {
      return builder.on("click", target.onClick);
    }
    return builder
      .on("pointerup", target.onClick)
      .on("keydown", (event: Html.KeyPayload) =>
        event.key === "Enter" || event.key === " " ? target.onClick : undefined,
      )
      .on("click", closeMobile);
  };

  if (target.href === undefined) {
    let el = h.button.pipe(applySx(...recipe, styles.menuButton)).attr("type", "button");
    for (const [name, value] of Object.entries(attrs)) {
      el = el.attr(name as any, value);
    }
    return attachHandlers(el).children(...children);
  }

  let el = h.a.pipe(applySx(...recipe)).attr("href", target.href);
  if (target.external === true) el = el.attr("rel", "external");
  for (const [name, value] of Object.entries(attrs)) {
    el = el.attr(name as any, value);
  }
  return attachHandlers(el).children(...children);
};

const countView = <ParentMessage>(
  count: number | string,
  label: string | undefined,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> =>
  h.span
    .pipe(applySx(styles.count))
    .attr("data-count", String(count))
    .children(
      ...(label === undefined
        ? [String(count)]
        : [
            h.span.attr("aria-hidden", "true").children(String(count)),
            h.span.pipe(applySx(styles.srOnly)).children(label),
          ]),
    );

const menuItem = <ParentMessage>(
  item: NavigationItem<ParentMessage>,
  isCollapsed: boolean,
  isMobile: boolean,
  toParentMessage: (message: Message) => ParentMessage,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> =>
  h.li.pipe(applySx(styles.menuItem)).children(
    navigationControl(
      item,
      [
        styles.menuLink,
        item.isActive === true && styles.menuLinkActive,
        isCollapsed && styles.collapsedMenuLink,
      ],
      {
        "aria-label": isCollapsed ? item.label : undefined,
        "aria-current": item.isActive === true ? "page" : "false",
        title: item.label,
        "data-sidebar-item": item.id,
      },
      isMobile,
      toParentMessage,
      [
        h.span.pipe(applySx(styles.menuIcon)).children(Icon.view({ icon: item.icon, size: 16 }, h)),
        h.span
          .pipe(applySx(styles.menuLabel, isCollapsed && styles.collapsedCopy))
          .children(item.label),
        ...(isCollapsed || (item.badge === undefined && item.count === undefined)
          ? []
          : [
              h.span
                .pipe(applySx(styles.menuTrailing))
                .children(
                  ...(item.count === undefined ? [] : [countView(item.count, item.countLabel, h)]),
                  ...(item.badge === undefined
                    ? []
                    : [h.span.pipe(applySx(styles.badge)).children(item.badge)]),
                ),
            ]),
      ],
      h,
    ),
    ...(item.items === undefined
      ? []
      : [
          h.ul.pipe(applySx(styles.submenu, isCollapsed && styles.submenuHidden)).children(
            ...item.items.map((subItem) =>
              h.li.children(
                navigationControl(
                  subItem,
                  [styles.submenuLink, subItem.isActive === true && styles.submenuLinkActive],
                  {
                    "aria-current": subItem.isActive === true ? "page" : "false",
                    "data-sidebar-item": subItem.id,
                  },
                  isMobile,
                  toParentMessage,
                  [
                    subItem.label,
                    ...(subItem.count === undefined
                      ? []
                      : [countView(subItem.count, subItem.countLabel, h)]),
                  ],
                  h,
                ),
              ),
            ),
          ),
        ]),
  );

const sidebarBody = <ParentMessage>(
  config: ViewConfig<ParentMessage>,
  isCollapsed: boolean,
  isMobile: boolean,
  h: Html.H<ParentMessage>,
): ReadonlyArray<View.Content<ParentMessage>> => [
  h.div.pipe(applySx(styles.sidebarHeader, isMobile && styles.mobileHeader)).children(
    h.a
      .pipe(applySx(styles.brand))
      .attr("href", config.brand.href)
      .attr("aria-label", config.brand.title)
      .on("click", config.toParentMessage(Message.ClosedMobile()))
      .children(
        h.span
          .pipe(applySx(styles.brandIcon))
          .children(Icon.view({ icon: config.brand.icon, size: 16 }, h)),
        h.span
          .pipe(applySx(styles.brandCopy, isCollapsed && styles.collapsedCopy))
          .children(
            h.span.pipe(applySx(styles.brandTitle)).children(config.brand.title),
            ...(config.brand.description === undefined
              ? []
              : [h.span.pipe(applySx(styles.brandDescription)).children(config.brand.description)]),
          ),
      ),
    ...(isMobile
      ? [
          h.button
            .pipe(applySx(styles.trigger, styles.mobileClose))
            .attr("type", "button")
            .attr("aria-label", "Close navigation")
            .on("click", config.toParentMessage(Message.ClosedMobile()))
            .children(Icon.view({ icon: X, size: 16 }, h)),
        ]
      : []),
  ),
  h.nav
    .pipe(applySx(styles.content))
    .attr("aria-label", "Demo navigation")
    .children(
      ...config.groups.map((group) =>
        h.section
          .pipe(applySx(styles.group))
          .attr("data-sidebar-group", group.id)
          .children(
            ...(group.label === undefined
              ? []
              : [
                  h.div
                    .pipe(applySx(styles.groupLabel, isCollapsed && styles.collapsedGroupLabel))
                    .children(group.label),
                ]),
            h.ul
              .pipe(applySx(styles.menu))
              .children(
                ...group.items.map((item) =>
                  menuItem(item, isCollapsed, isMobile, config.toParentMessage, h),
                ),
              ),
          ),
      ),
    ),
  ...(config.footer === undefined
    ? []
    : [
        h.footer
          .pipe(applySx(styles.sidebarFooter))
          .children(
            h.div
              .pipe(applySx(styles.identity))
              .children(
                h.span
                  .pipe(applySx(styles.identityIcon))
                  .children(Icon.view({ icon: config.footer.icon, size: 15 }, h)),
                h.span
                  .pipe(applySx(styles.brandCopy, isCollapsed && styles.collapsedCopy))
                  .children(
                    h.span.pipe(applySx(styles.brandTitle)).children(config.footer.title),
                    ...(config.footer.description === undefined
                      ? []
                      : [
                          h.span
                            .pipe(applySx(styles.brandDescription))
                            .children(config.footer.description),
                        ]),
                  ),
              ),
          ),
      ]),
];

export const view = <ParentMessage>(
  config: ViewConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const collapsible = config.collapsible ?? "icon";
  const desktopCollapsed = collapsible !== "none" && config.model.isCollapsed;
  const usesOffcanvas = collapsible === "offcanvas";
  return h.div
    .pipe(
      applySx(
        styles.provider,
        desktopCollapsed && !usesOffcanvas && styles.providerCollapsed,
        desktopCollapsed && usesOffcanvas && styles.providerOffcanvasCollapsed,
      ),
    )
    .attr("data-sidebar-provider", config.model.id)
    .attr("data-state", desktopCollapsed ? "collapsed" : "expanded")
    .children(
      h.aside
        .pipe(
          applySx(
            styles.desktopSidebar,
            desktopCollapsed && usesOffcanvas && styles.desktopOffcanvasClosed,
          ),
        )
        .attr("id", `${config.model.id}-desktop`)
        .attr("aria-label", config.ariaLabel ?? "Application navigation")
        .attr("data-sidebar", "desktop")
        .children(
          ...sidebarBody(config, desktopCollapsed, false, h),
          ...(collapsible === "none"
            ? []
            : [
                h.button
                  .pipe(applySx(styles.rail))
                  .attr("type", "button")
                  .attr(
                    "aria-label",
                    desktopCollapsed ? "Expand navigation" : "Collapse navigation",
                  )
                  .attr("title", desktopCollapsed ? "Expand navigation" : "Collapse navigation")
                  .on("click", config.toParentMessage(Message.ToggledCollapsed())),
              ]),
        ),
      h.section
        .pipe(applySx(styles.inset, config.variant === "sidebar" && styles.insetFlat))
        .children(
          h.div.pipe(applySx(styles.topbar)).children(
            h.div.pipe(applySx(styles.triggerCell)).children(
              ...(collapsible === "none"
                ? []
                : [
                    h.button
                      .pipe(applySx(styles.trigger, styles.desktopTrigger))
                      .attr("type", "button")
                      .attr(
                        "aria-label",
                        desktopCollapsed ? "Expand navigation" : "Collapse navigation",
                      )
                      .attr("aria-controls", `${config.model.id}-desktop`)
                      .attr("aria-expanded", !desktopCollapsed ? "true" : "false")
                      .on("click", config.toParentMessage(Message.ToggledCollapsed()))
                      .children(Icon.view({ icon: PanelLeft, size: 16 }, h)),
                    h.button
                      .pipe(applySx(styles.trigger, styles.mobileTrigger))
                      .attr("type", "button")
                      .attr("aria-label", "Open navigation")
                      .attr("aria-controls", `${config.model.id}-mobile`)
                      .attr("aria-expanded", config.model.isMobileOpen ? "true" : "false")
                      .on("click", config.toParentMessage(Message.ToggledMobile()))
                      .children(Icon.view({ icon: Menu, size: 17 }, h)),
                  ]),
            ),
            h.div.pipe(applySx(styles.headerSlot)).children(config.header),
          ),
          h.div
            .pipe(applySx(styles.main))
            .attr("data-sidebar-main", "true")
            .children(config.content),
        ),
      h.button
        .pipe(applySx(styles.overlay, config.model.isMobileOpen && styles.overlayOpen))
        .attr("type", "button")
        .attr("aria-label", "Close navigation")
        .attr("aria-hidden", !config.model.isMobileOpen ? "true" : "false")
        .on("click", config.toParentMessage(Message.ClosedMobile())),
      h.aside
        .pipe(applySx(styles.mobileSidebar, config.model.isMobileOpen && styles.mobileSidebarOpen))
        .attr("id", `${config.model.id}-mobile`)
        .attr("aria-label", config.ariaLabel ?? "Application navigation")
        .attr("aria-hidden", !config.model.isMobileOpen ? "true" : "false")
        .attr("inert", config.model.isMobileOpen ? undefined : "")
        .attr("data-sidebar", "mobile")
        .children(...sidebarBody(config, false, true, h)),
      h.div
        .pipe(applySx(styles.srOnly))
        .attr("aria-live", "polite")
        .children(config.model.announcement),
    );
};
