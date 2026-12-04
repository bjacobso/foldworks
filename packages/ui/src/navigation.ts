import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { countView } from "./adornments";
import { catalogStyles as styles } from "./catalog.styles";
import {
  applyRoot,
  applySlot,
  applyStyled,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "./catalog.shared";
import { applySx, type StylableBuilder } from "./sx";

type Link = Readonly<{ label: string; href: string }>;

export type BreadcrumbItem<Message> = Readonly<{
  label: string;
  /** Native navigation target. Omit for a message-driven breadcrumb button. */
  href?: string;
  /** Message dispatched when the breadcrumb is activated. */
  onClick?: Message;
}>;

export type BreadcrumbSlot =
  | "root"
  | "list"
  | "item"
  | "link"
  | "separator"
  | "current"
  | "overflow";

type BreadcrumbEntry<Message> =
  | Readonly<{ kind: "item"; item: BreadcrumbItem<Message> }>
  | Readonly<{ kind: "current"; label: string }>
  | Readonly<{ kind: "overflow"; hiddenCount: number }>;

export type BreadcrumbConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, BreadcrumbSlot> &
  Readonly<{
    items: ReadonlyArray<BreadcrumbItem<Message>>;
    current: string;
    separator?: string;
    ariaLabel?: string;
    /** Collapse the middle once the total number of items, including the current page, exceeds this value. */
    maxItems?: number;
    itemsBeforeCollapse?: number;
    itemsAfterCollapse?: number;
    overflowLabel?: string;
    /** When supplied, the overflow indicator is an actionable expansion button. */
    onExpand?: Message;
  }>;

export const collapseBreadcrumbItems = <Message>(
  items: ReadonlyArray<BreadcrumbItem<Message>>,
  current: string,
  options: Readonly<{
    maxItems?: number;
    itemsBeforeCollapse?: number;
    itemsAfterCollapse?: number;
  }> = {},
): ReadonlyArray<BreadcrumbEntry<Message>> => {
  const entries: ReadonlyArray<BreadcrumbEntry<Message>> = [
    ...items.map((item): BreadcrumbEntry<Message> => ({ kind: "item", item })),
    { kind: "current", label: current },
  ];
  if (options.maxItems === undefined) return entries;
  if (!Number.isInteger(options.maxItems) || options.maxItems < 1) {
    throw new Error("Breadcrumb maxItems must be a positive integer.");
  }
  if (entries.length <= options.maxItems) return entries;

  const before = options.itemsBeforeCollapse ?? 1;
  const after = options.itemsAfterCollapse ?? 1;
  if (!Number.isInteger(before) || !Number.isInteger(after) || before < 0 || after < 1) {
    throw new Error(
      "Breadcrumb collapse counts must use non-negative before and positive after values.",
    );
  }
  if (before + after + 1 > options.maxItems) {
    throw new Error(
      "Breadcrumb maxItems must fit itemsBeforeCollapse, itemsAfterCollapse, and the overflow item.",
    );
  }

  const hiddenCount = entries.length - before - after;
  return [
    ...entries.slice(0, before),
    { kind: "overflow", hiddenCount },
    ...entries.slice(entries.length - after),
  ];
};

const breadcrumb = <Message>(
  config: BreadcrumbConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const entries = collapseBreadcrumbItems(config.items, config.current, config);
  const separator = () =>
    h.span
      .pipe(applySlot(config.slotProps?.separator))
      .attr("aria-hidden", "true")
      .children(config.separator ?? "/");

  const actionable = (item: BreadcrumbItem<Message>) => {
    if (item.href !== undefined) {
      let link = h.a
        .pipe(applySlot(config.slotProps?.link, styles.breadcrumbLink, styles.focusable))
        .attr("href", item.href);
      if (item.onClick !== undefined) link = link.on("click", item.onClick);
      return link.children(item.label);
    }
    if (item.onClick !== undefined) {
      return h.button
        .pipe(
          applySlot(
            config.slotProps?.link,
            styles.breadcrumbLink,
            styles.focusable,
            styles.breadcrumbButton,
          ),
        )
        .attr("type", "button")
        .on("click", item.onClick)
        .children(item.label);
    }
    return h.span
      .pipe(applySlot(config.slotProps?.link, styles.breadcrumbLink, styles.focusable))
      .children(item.label);
  };

  return h.nav
    .pipe(applyRoot(config))
    .attr("aria-label", config.ariaLabel ?? "Breadcrumb")
    .children(
      h.ol.pipe(applySlot(config.slotProps?.list, styles.breadcrumb)).children(
        ...entries.map((entry, index) => {
          if (entry.kind === "current") {
            return h.li
              .pipe(applySlot(config.slotProps?.current, styles.breadcrumbCurrent))
              .attr("aria-current", "page")
              .children(entry.label);
          }

          const content =
            entry.kind === "item"
              ? actionable(entry.item)
              : config.onExpand === undefined
                ? h.span
                    .pipe(applySlot(config.slotProps?.overflow, styles.breadcrumbOverflow))
                    .attr("aria-label", `${entry.hiddenCount} hidden breadcrumb items`)
                    .children(config.overflowLabel ?? "…")
                : h.button
                    .pipe(
                      applySlot(
                        config.slotProps?.overflow,
                        styles.breadcrumbLink,
                        styles.breadcrumbButton,
                        styles.breadcrumbOverflow,
                      ),
                    )
                    .attr("type", "button")
                    .attr("aria-label", `Show ${entry.hiddenCount} hidden breadcrumb items`)
                    .on("click", config.onExpand)
                    .children(config.overflowLabel ?? "…");

          return h.li
            .pipe(applySlot(config.slotProps?.item, styles.breadcrumbItem))
            .children(content, ...(index === entries.length - 1 ? [] : [separator()]));
        }),
      ),
    );
};

const pagination = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      page: number;
      pageCount: number;
      onChange: (page: number) => Message;
      ariaLabel?: string;
    }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const pages = Array.from({ length: config.pageCount }, (_, index) => index + 1);
  return h.nav
    .pipe(applyStyled(config))
    .attr("aria-label", config.ariaLabel ?? "Pagination")
    .children(
      h.div.pipe(applySx(styles.pagination)).children(
        h.button
          .pipe(applySx(styles.pageButton, styles.focusable))
          .attr("type", "button")
          .attr("aria-label", "Previous page")
          .disabled(config.page <= 1)
          .on("click", config.onChange(Math.max(1, config.page - 1)))
          .children("Previous"),
        ...pages.map((page) =>
          h.button
            .pipe(
              applySx(
                styles.pageButton,
                styles.focusable,
                page === config.page && styles.pageButtonCurrent,
              ),
            )
            .attr("type", "button")
            .attr("aria-label", `Page ${page}`)
            .attr("aria-current", page === config.page ? "page" : "false")
            .on("click", config.onChange(page))
            .children(String(page)),
        ),
        h.button
          .pipe(applySx(styles.pageButton, styles.focusable))
          .attr("type", "button")
          .attr("aria-label", "Next page")
          .disabled(config.page >= config.pageCount)
          .on("click", config.onChange(Math.min(config.pageCount, config.page + 1)))
          .children("Next"),
      ),
    );
};

type Tab<Value extends string, Message = never> = Readonly<{
  value: Value;
  label: string;
  content: Children<Message>;
  isDisabled?: boolean;
}>;

/** @deprecated Use Stateful.Tabs for keyboard navigation and managed focus. */
const tabs = <Message, Value extends string>(
  config: StyledConfig<Message> &
    Readonly<{
      id: string;
      value: Value;
      tabs: ReadonlyArray<Tab<Value, Message>>;
      onChange: (value: Value) => Message;
      ariaLabel?: string;
    }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div.pipe(applyStyled(config, styles.tabs)).children(
    h.div
      .pipe(applySx(styles.tabsList))
      .attr("role", "tablist")
      .attr("aria-label", config.ariaLabel ?? "Tabs")
      .children(
        ...config.tabs.map((tab) =>
          h.button
            .pipe(
              applySx(
                styles.tabsTrigger,
                styles.focusable,
                tab.value === config.value && styles.tabsTriggerActive,
              ),
            )
            .attr("type", "button")
            .attr("role", "tab")
            .id(`${config.id}-tab-${tab.value}`)
            .attr("aria-controls", `${config.id}-panel-${tab.value}`)
            .attr("aria-selected", `${tab.value === config.value}`)
            .attr("tabindex", tab.value === config.value ? "0" : "-1")
            .disabled(tab.isDisabled === true)
            .on("click", config.onChange(tab.value))
            .children(tab.label),
        ),
      ),
    ...config.tabs.map((tab) => {
      let panel = h.div
        .attr("role", "tabpanel")
        .id(`${config.id}-panel-${tab.value}`)
        .attr("aria-labelledby", `${config.id}-tab-${tab.value}`)
        .attr("tabindex", "0");
      if (tab.value !== config.value) {
        panel = panel.attr("hidden", "");
      }
      return panel.children(...tab.content);
    }),
  );

const navigationMenu = <Message>(
  config: StyledConfig<Message> & Readonly<{ items: ReadonlyArray<Link>; ariaLabel?: string }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.nav
    .pipe(applyStyled(config))
    .attr("aria-label", config.ariaLabel ?? "Primary navigation")
    .children(
      h.ul
        .pipe(applySx(styles.nav))
        .children(
          ...config.items.map((item) =>
            h.li.children(
              h.a
                .pipe(applySx(styles.navLink, styles.focusable))
                .attr("href", item.href)
                .children(item.label),
            ),
          ),
        ),
    );

export type SidebarItem<Message> = Readonly<{
  label: string;
  /** Native navigation target. Omit for a message-driven item rendered as a button. */
  href?: string;
  /** Message dispatched when the item is activated, with or without an `href`. */
  onClick?: Message;
  isCurrent?: boolean;
  media?: View.Input<Message>;
  /** Trailing count, such as the number of fields on a page. */
  count?: number | string;
  /** Accessible replacement for the visible count, for example "3 hidden fields". */
  countLabel?: string;
}>;

export type SidebarGroup<Message> = Readonly<{
  label?: string;
  items: ReadonlyArray<SidebarItem<Message>>;
}>;

export type SidebarConfig<Message> = StyledConfig<Message> &
  Readonly<{
    header?: Children<Message>;
    groups: ReadonlyArray<SidebarGroup<Message>>;
    footer?: Children<Message>;
    ariaLabel?: string;
  }>;

const sidebarItem = <Message>(
  item: SidebarItem<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const isCurrent = item.isCurrent === true;
  const applyItem =
    (isButton: boolean) =>
    <B extends StylableBuilder<Message>>(builder: B): B =>
      applySx(
        styles.sidebarItem,
        styles.focusable,
        isButton && styles.sidebarButton,
        isCurrent && styles.sidebarItemCurrent,
      )(builder).attr("aria-current", isCurrent ? "page" : "false") as B;

  const children: Array<View.Input<Message>> = [
    ...(item.media === undefined ? [] : [item.media]),
    item.label,
    ...(item.count === undefined
      ? []
      : [countView<Message>(item.count, item.countLabel, undefined, h, styles.sidebarCount)]),
  ];

  if (item.href !== undefined) {
    let link = h.a.pipe(applyItem(false)).attr("href", item.href);
    if (item.onClick !== undefined) link = link.on("click", item.onClick);
    return link.children(...children);
  }
  if (item.onClick !== undefined) {
    return h.button
      .pipe(applyItem(true))
      .attr("type", "button")
      .on("click", item.onClick)
      .children(...children);
  }
  return h.span.pipe(applyItem(false)).children(...children);
};

const sidebar = <Message>(
  config: SidebarConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.aside
    .pipe(applyStyled(config, styles.sidebar))
    .attr("aria-label", config.ariaLabel ?? "Sidebar")
    .children(
      ...(config.header ?? []),
      ...config.groups.map((group) =>
        h.div
          .pipe(applySx(styles.sidebarGroup))
          .children(
            ...(group.label === undefined
              ? []
              : [h.div.pipe(applySx(styles.sidebarLabel)).children(group.label)]),
            ...group.items.map((item) => sidebarItem(item, h)),
          ),
      ),
      ...(config.footer ?? []),
    );

export type TabBarTab<Value extends string, Message = never> = Readonly<{
  value: Value;
  label: string;
  /** Native navigation target. Only used with navigation semantics. */
  href?: string;
  /** Secondary text, announced as the tab's description. Use it to say why a tab is disabled. */
  hint?: string;
  /** Content after the label, such as a `Badge`. */
  badge?: Children<Message>;
  /** Disabled tabs stay discoverable: they render `aria-disabled` and dispatch nothing. */
  isDisabled?: boolean;
}>;

export type TabBarSlot = "root" | "list" | "item" | "tab" | "label" | "hint" | "badge" | "trailing";

type TabBarBase<Message, Value extends string> = StyledConfig<Message> &
  WithSlotProps<Message, TabBarSlot> &
  Readonly<{
    /** Prefix for tab element IDs. See `TabBar.tabId`. */
    id: string;
    tabs: ReadonlyArray<TabBarTab<Value, Message>>;
    /** The current tab. Omit when no tab matches the visible screen. */
    value?: Value;
    ariaLabel: string;
    /** Content after the tabs, for example a release status `Badge`. */
    trailing?: Children<Message>;
  }>;

export type TabBarConfig<Message, Value extends string> = TabBarBase<Message, Value> &
  (
    | Readonly<{
        /** A navigation landmark whose current tab has `aria-current="page"`. Tab moves between tabs. */
        semantics?: "navigation";
        onChange?: (value: Value) => Message;
      }>
    | Readonly<{
        /** A tablist with one tab stop. Arrow keys, Home, and End move focus and select. */
        semantics: "tablist";
        onChange: (value: Value) => Message;
        /** ID of the single `tabpanel` the application renders for the selected tab. */
        panelId?: string;
      }>
  );

/** The element ID of a tab. A tablist panel can use it for `aria-labelledby`. */
export const tabBarTabId = (id: string, value: string): string => `${id}-tab-${value}`;

const nextEnabledIndex = (
  tabs: ReadonlyArray<Readonly<{ isDisabled?: boolean }>>,
  index: number,
  key: string,
): number | undefined => {
  const enabled = (candidate: number) => tabs[candidate]?.isDisabled !== true;
  const search = (start: number, step: 1 | -1) => {
    for (let offset = 0; offset < tabs.length; offset += 1) {
      const candidate = (((start + offset * step) % tabs.length) + tabs.length) % tabs.length;
      if (enabled(candidate)) return candidate;
    }
    return undefined;
  };
  if (key === "ArrowRight") return search(index + 1, 1);
  if (key === "ArrowLeft") return search(index - 1, -1);
  if (key === "Home") return search(0, 1);
  if (key === "End") return search(tabs.length - 1, -1);
  return undefined;
};

const tabBar = <Message, Value extends string>(
  config: TabBarConfig<Message, Value>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const slots = config.slotProps;
  const isTablist = config.semantics === "tablist";
  const selectedIndex = config.tabs.findIndex(
    (tab) => tab.value === config.value && tab.isDisabled !== true,
  );
  const tabStop =
    selectedIndex >= 0 ? selectedIndex : config.tabs.findIndex((tab) => tab.isDisabled !== true);

  const tabView = (tab: TabBarTab<Value, Message>, index: number): View.Content<Message> => {
    const id = tabBarTabId(config.id, tab.value);
    const isCurrent = tab.value === config.value;
    const isDisabled = tab.isDisabled === true;
    const hintId = `${id}-hint`;
    const children: Array<View.Input<Message>> = [
      h.span
        .pipe(applySlot(slots?.label, isDisabled && styles.tabBarLabelDisabled))
        .children(tab.label),
      ...(tab.badge === undefined
        ? []
        : [h.span.pipe(applySlot(slots?.badge, styles.tabBarBadge)).children(...tab.badge)]),
      ...(tab.hint === undefined
        ? []
        : [h.span.pipe(applySlot(slots?.hint, styles.tabBarHint)).id(hintId).children(tab.hint)]),
    ];

    const applyTab = <B extends StylableBuilder<Message>>(builder: B): B => {
      let out = applySlot(
        slots?.tab,
        styles.focusable,
        styles.tabBarTab,
        isCurrent && styles.tabBarTabCurrent,
        isDisabled && styles.tabBarTabDisabled,
      )(builder).attr("id", id) as B;
      if (tab.hint !== undefined) out = out.attr("aria-describedby", hintId) as B;
      if (isDisabled) out = out.attr("aria-disabled", "true") as B;
      return out;
    };

    if (config.semantics === "tablist") {
      const onChange = config.onChange;
      let btn = h.button
        .pipe(applyTab)
        .attr("type", "button")
        .attr("role", "tab")
        .attr("aria-selected", `${isCurrent}`)
        .attr("tabindex", index === tabStop ? "0" : "-1")
        .on(
          "keydown",
          ({ key }) => {
            const next = nextEnabledIndex(config.tabs, index, key);
            const target = next === undefined ? undefined : config.tabs[next];
            if (target === undefined || next === index) return undefined;
            if (typeof document !== "undefined") {
              const targetEl = document.getElementById(tabBarTabId(config.id, target.value));
              if (targetEl instanceof HTMLElement) targetEl.focus();
            }
            return onChange(target.value);
          },
          { preventDefault: true },
        );
      if (config.panelId !== undefined) btn = btn.attr("aria-controls", config.panelId);
      if (!isDisabled) btn = btn.on("click", onChange(tab.value));
      return btn.children(...children);
    }

    const onChange = config.onChange;
    let control: View.Content<Message>;
    if (tab.href !== undefined && !isDisabled) {
      let link = h.a.pipe(applyTab).attr("href", tab.href);
      if (isCurrent) link = link.attr("aria-current", "page");
      if (onChange !== undefined) link = link.on("click", onChange(tab.value));
      control = link.children(...children);
    } else {
      let btn = h.button.pipe(applyTab).attr("type", "button");
      if (isCurrent) btn = btn.attr("aria-current", "page");
      if (!isDisabled && onChange !== undefined) btn = btn.on("click", onChange(tab.value));
      control = btn.children(...children);
    }
    return h.li.pipe(applySlot(slots?.item, styles.tabBarItem)).children(control);
  };

  const tabNodes = config.tabs.map(tabView);
  const trailing =
    config.trailing === undefined
      ? []
      : [
          h.div
            .pipe(applySlot(slots?.trailing, styles.tabBarTrailing))
            .children(...config.trailing),
        ];

  return isTablist
    ? h.div
        .pipe(applyRoot(config, styles.tabBar))
        .attr("data-tab-bar", "tablist")
        .children(
          h.div
            .pipe(applySlot(slots?.list, styles.tabBarList))
            .attr("role", "tablist")
            .attr("aria-label", config.ariaLabel)
            .attr("aria-orientation", "horizontal")
            .children(...tabNodes),
          ...trailing,
        )
    : h.nav
        .pipe(applyRoot(config, styles.tabBar))
        .attr("aria-label", config.ariaLabel)
        .attr("data-tab-bar", "navigation")
        .children(
          h.ul.pipe(applySlot(slots?.list, styles.tabBarList)).children(...tabNodes),
          ...trailing,
        );
};

export const Breadcrumb = { view: breadcrumb, collapseItems: collapseBreadcrumbItems } as const;
export const NavigationMenu = { view: navigationMenu } as const;
export const Pagination = { view: pagination } as const;
export const Sidebar = { view: sidebar } as const;
export const TabBar = { view: tabBar, tabId: tabBarTabId } as const;
export const Tabs = { view: tabs } as const;
