import * as stylex from "@stylexjs/stylex";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { catalogStyles } from "./catalog.styles";
import {
  applyRoot,
  applySlot,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "./catalog.shared";
import { Breadcrumb, type BreadcrumbConfig } from "./navigation";
import { applySx } from "./sx";
import { colors, sizes, space, typography } from "./tokens.stylex.js";

export type Slot = "root" | "brand" | "title" | "navigation" | "status" | "actions";

export type ViewConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    /** Product or application name. */
    title: string;
    /** Link the title to the application's home. */
    titleHref?: string;
    /** Message dispatched when the title is activated. Renders a button when `titleHref` is omitted. */
    onTitleClick?: Message;
    /** Logo or product mark rendered before the title. */
    leading?: Children<Message>;
    /** Location within the application, rendered with `Breadcrumb`. */
    breadcrumb?: BreadcrumbConfig<Message>;
    /** Environment indicator, sync state, or similar status, such as a `Badge`. */
    status?: Children<Message>;
    actions?: Children<Message>;
    /** Keep the header at the top of its scrolling ancestor. */
    sticky?: boolean;
  }>;

const styles = stylex.create({
  root: {
    alignItems: "center",
    backgroundColor: colors.background,
    borderBottomColor: colors.border,
    borderBottomStyle: "solid",
    borderBottomWidth: "1px",
    color: colors.foreground,
    columnGap: space.lg,
    display: "grid",
    fontFamily: typography.fontFamily,
    gridTemplateAreas: {
      default: '"brand end" "navigation navigation"',
      "@media (min-width: 640px)": '"brand navigation end"',
    },
    gridTemplateColumns: {
      default: "minmax(0, 1fr) auto",
      "@media (min-width: 640px)": "auto minmax(0, 1fr) auto",
    },
    minHeight: sizes.controlLg,
    paddingBlock: space.sm,
    paddingInline: space.lg,
    rowGap: space.xs,
  },
  withoutNavigation: {
    gridTemplateAreas: '"brand end"',
    gridTemplateColumns: "minmax(0, 1fr) auto",
  },
  sticky: { insetInline: 0, position: "sticky", top: 0, zIndex: 20 },
  brand: { alignItems: "center", display: "flex", gap: space.sm, gridArea: "brand", minWidth: 0 },
  title: {
    color: "inherit",
    fontSize: typography.sizeLg,
    fontWeight: typography.weightSemibold,
    letterSpacing: "-0.015em",
    lineHeight: typography.lineHeightTight,
    margin: 0,
    overflow: "hidden",
    textDecoration: "none",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  titleButton: {
    backgroundColor: "transparent",
    border: 0,
    cursor: "pointer",
    font: "inherit",
    padding: 0,
  },
  navigation: {
    borderInlineStartColor: { default: "transparent", "@media (min-width: 640px)": colors.border },
    borderInlineStartStyle: "solid",
    borderInlineStartWidth: { default: 0, "@media (min-width: 640px)": "1px" },
    fontSize: typography.sizeMd,
    gridArea: "navigation",
    minWidth: 0,
    overflow: "hidden",
    paddingInlineStart: { default: 0, "@media (min-width: 640px)": space.lg },
  },
  end: {
    alignItems: "center",
    display: "flex",
    gap: space.md,
    gridArea: "end",
    justifyContent: "flex-end",
    minWidth: 0,
  },
  status: { alignItems: "center", display: "flex", flexWrap: "wrap", gap: space.sm },
  actions: { alignItems: "center", display: "flex", flexWrap: "wrap", gap: space.sm },
});

export const view = <Message>(
  h: Html.H<Message>,
  config: ViewConfig<Message>,
): View.Content<Message> => {
  const applyTitle = applySlot(
    config.slotProps?.title,
    styles.title,
    catalogStyles.focusable,
    config.titleHref === undefined && config.onTitleClick !== undefined && styles.titleButton,
  );
  let title: View.Content<Message>;
  if (config.titleHref !== undefined) {
    let anchor = h.a.pipe(applyTitle).attr("href", config.titleHref);
    if (config.onTitleClick !== undefined) {
      anchor = anchor.on("click", config.onTitleClick);
    }
    title = anchor.children(config.title);
  } else if (config.onTitleClick !== undefined) {
    title = h.button
      .pipe(applyTitle)
      .attr("type", "button")
      .on("click", config.onTitleClick)
      .children(config.title);
  } else {
    title = h.span.pipe(applyTitle).children(config.title);
  }

  const end: Array<View.Content<Message>> = [
    ...(config.status === undefined
      ? []
      : [
          h.div.pipe(applySlot(config.slotProps?.status, styles.status)).children(...config.status),
        ]),
    ...(config.actions === undefined
      ? []
      : [
          h.div
            .pipe(applySlot(config.slotProps?.actions, styles.actions))
            .children(...config.actions),
        ]),
  ];

  return h.header
    .pipe(
      applyRoot(
        config,
        styles.root,
        config.breadcrumb === undefined && styles.withoutNavigation,
        config.sticky === true && styles.sticky,
      ),
    )
    .children(
      h.div
        .pipe(applySlot(config.slotProps?.brand, styles.brand))
        .children(...(config.leading ?? []), title),
      ...(config.breadcrumb === undefined
        ? []
        : [
            h.div
              .pipe(applySlot(config.slotProps?.navigation, styles.navigation))
              .children(Breadcrumb.view(h, config.breadcrumb) as View.Content<Message>),
          ]),
      ...(end.length === 0 ? [] : [h.div.pipe(applySx(styles.end)).children(...end)]),
    );
};
