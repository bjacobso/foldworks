import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { catalogStyles as styles } from "./catalog.styles";
import {
  applyRoot,
  applySlot,
  applyStyled,
  clamp,
  type Children,
  type SlotProps,
  type StyledConfig,
  type WithSlotProps,
} from "./catalog.shared";
import { denseStyles } from "./dense.styles";
import { appendInlineStyle, applySx, type StylableBuilder, type StyleInput } from "./sx";

type Tone = "default" | "danger";

const alert = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      title: string;
      description?: string;
      children?: Children<Message>;
      tone?: Tone;
      live?: "polite" | "assertive";
    }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  let root = h.div
    .pipe(
      applyStyled(
        config,
        styles.surface,
        styles.alert,
        config.tone === "danger" && styles.alertDanger,
      ),
    )
    .attr("role", config.tone === "danger" ? "alert" : "status");
  if (config.live !== undefined) {
    root = root.attr("aria-live", config.live);
  }
  return root.children(
    h.div.pipe(applySx(styles.title)).children(config.title),
    ...(config.description === undefined
      ? []
      : [h.p.pipe(applySx(styles.description)).children(config.description)]),
    ...(config.children ?? []),
  );
};

const aspectRatio = <Message>(
  config: StyledConfig<Message> & Readonly<{ ratio?: number; children: Children<Message> }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const ratio = config.ratio ?? 16 / 9;
  return appendInlineStyle(h.div.pipe(applyStyled(config, styles.aspectRatio)), {
    paddingBottom: `${100 / ratio}%`,
  }).children(h.div.pipe(applySx(styles.aspectRatioContent)).children(...config.children));
};

const avatar = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      alt: string;
      fallback: string;
      src?: string;
      size?: "sm" | "md" | "lg";
    }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.span
    .pipe(
      applyStyled(
        config,
        styles.avatar,
        config.size === "sm" && styles.avatarSm,
        config.size === "lg" && styles.avatarLg,
      ),
    )
    .children(
      ...(config.src === undefined
        ? [h.span.attr("aria-hidden", "true").children(config.fallback)]
        : [
            h.img.pipe(applySx(styles.avatarImage)).attr("src", config.src).attr("alt", config.alt),
          ]),
    );

export type CardSlot =
  | "root"
  | "header"
  | "heading"
  | "title"
  | "description"
  | "action"
  | "content"
  | "footer";

export type CardConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, CardSlot> &
  Readonly<{
    title?: string;
    description?: string;
    action?: Children<Message>;
    children: Children<Message>;
    footer?: Children<Message>;
    /** Remove content padding so tables, lists, and code blocks reach the card edges. */
    flush?: boolean;
  }>;

const card = <Message>(config: CardConfig<Message>, h: Html.H<Message>): View.Content<Message> =>
  h.section
    .pipe(applyRoot(config, styles.surface, styles.card))
    .children(
      ...(config.title === undefined &&
      config.description === undefined &&
      config.action === undefined
        ? []
        : [
            h.header
              .pipe(
                applySlot(
                  config.slotProps?.header,
                  styles.cardHeader,
                  config.flush === true && styles.cardHeaderFlush,
                ),
              )
              .children(
                h.div
                  .pipe(applySlot(config.slotProps?.heading, styles.cardHeading))
                  .children(
                    ...(config.title === undefined
                      ? []
                      : [
                          h.h3
                            .pipe(applySlot(config.slotProps?.title, styles.title))
                            .children(config.title),
                        ]),
                    ...(config.description === undefined
                      ? []
                      : [
                          h.p
                            .pipe(applySlot(config.slotProps?.description, styles.description))
                            .children(config.description),
                        ]),
                  ),
                ...(config.action === undefined
                  ? []
                  : [
                      h.div
                        .pipe(applySlot(config.slotProps?.action, styles.cardAction))
                        .children(...config.action),
                    ]),
              ),
          ]),
      h.div
        .pipe(
          applySlot(
            config.slotProps?.content,
            styles.cardContent,
            config.flush === true && styles.cardContentFlush,
          ),
        )
        .children(...config.children),
      ...(config.footer === undefined
        ? []
        : [
            h.footer
              .pipe(
                applySlot(
                  config.slotProps?.footer,
                  styles.cardFooter,
                  config.flush === true && styles.cardFooterFlush,
                ),
              )
              .children(...config.footer),
          ]),
    );

const empty = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      title: string;
      description?: string;
      media?: View.Input<Message>;
      actions?: Children<Message>;
    }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applyStyled(config, styles.inset, styles.empty))
    .children(
      ...(config.media === undefined
        ? []
        : [h.div.pipe(applySx(styles.emptyMedia)).children(config.media)]),
      h.h3.pipe(applySx(styles.title)).children(config.title),
      ...(config.description === undefined
        ? []
        : [h.p.pipe(applySx(styles.description)).children(config.description)]),
      ...(config.actions ?? []),
    );

type ItemContent<Message> = Readonly<{
  title: string;
  description?: string;
  media?: View.Input<Message>;
}>;

export type StaticItemConfig<Message> = StyledConfig<Message> &
  ItemContent<Message> &
  Readonly<{
    actions?: Children<Message>;
    href?: undefined;
    onClick?: undefined;
  }>;

type ItemInteractionState<Message> = Readonly<{
  /** Marks the current item in a set, such as the open field in an index (`aria-current`). */
  isSelected?: boolean;
  isDisabled?: boolean;
  ariaLabel?: string;
  /** Non-interactive trailing content such as badges or counts. */
  trailing?: Children<Message>;
}>;

/** An item rendered as a button that dispatches `onClick`. */
export type ButtonItemConfig<Message> = StyledConfig<Message> &
  ItemContent<Message> &
  ItemInteractionState<Message> &
  Readonly<{
    onClick: Message;
    href?: undefined;
    /** Toggle state for items that switch something on or off (`aria-pressed`). */
    isPressed?: boolean;
  }>;

/** An item rendered as a link. `onClick` also dispatches when the link is activated. */
export type LinkItemConfig<Message> = StyledConfig<Message> &
  ItemContent<Message> &
  ItemInteractionState<Message> &
  Readonly<{
    href: string;
    onClick?: Message;
  }>;

export type InteractiveItemConfig<Message> = ButtonItemConfig<Message> | LinkItemConfig<Message>;

export type ItemConfig<Message> = StaticItemConfig<Message> | InteractiveItemConfig<Message>;

const isInteractiveItem = <Message>(
  config: ItemConfig<Message>,
): config is InteractiveItemConfig<Message> =>
  config.onClick !== undefined || config.href !== undefined;

const item = <Message>(config: ItemConfig<Message>, h: Html.H<Message>): View.Content<Message> =>
  isInteractiveItem(config)
    ? interactiveItem(config, h)
    : h.div
        .pipe(applyStyled(config, styles.inset, styles.item))
        .children(
          ...(config.media === undefined
            ? []
            : [h.div.pipe(applySx(styles.itemMedia)).children(config.media)]),
          h.div
            .pipe(applySx(styles.itemContent))
            .children(
              h.div.pipe(applySx(styles.title)).children(config.title),
              ...(config.description === undefined
                ? []
                : [h.p.pipe(applySx(styles.description)).children(config.description)]),
            ),
          ...(config.actions ?? []),
        );

// Interactive content must be phrasing content, so the inner structure uses spans.
const interactiveItem = <Message>(
  config: InteractiveItemConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const isDisabled = config.isDisabled === true;
  const isPressed = config.href === undefined && config.isPressed === true;

  const applyCommon = <B extends StylableBuilder<Message>>(builder: B): B => {
    let out = applyStyled(
      config,
      styles.inset,
      styles.item,
      denseStyles.itemInteractive,
      styles.focusable,
      isPressed && denseStyles.itemPressed,
      config.isSelected === true && denseStyles.itemSelected,
      isDisabled && denseStyles.itemDisabled,
    )(builder);
    if (config.ariaLabel !== undefined) out = out.attr("aria-label", config.ariaLabel) as B;
    if (config.isSelected === true) out = out.attr("aria-current", "true") as B;
    return out;
  };

  const children: Array<View.Input<Message>> = [
    ...(config.media === undefined
      ? []
      : [h.span.pipe(applySx(styles.itemMedia)).children(config.media)]),
    h.span
      .pipe(applySx(styles.itemContent))
      .children(
        h.span.pipe(applySx(styles.title)).children(config.title),
        ...(config.description === undefined
          ? []
          : [
              h.span
                .pipe(applySx(styles.description, denseStyles.itemBlock))
                .children(config.description),
            ]),
      ),
    ...(config.trailing === undefined
      ? []
      : [h.span.pipe(applySx(denseStyles.itemTrailing)).children(...config.trailing)]),
  ];

  if (config.href !== undefined) {
    let anchor = h.a.pipe(applyCommon);
    if (isDisabled) {
      anchor = anchor.attr("aria-disabled", "true");
    } else {
      anchor = anchor.attr("href", config.href);
      if (config.onClick !== undefined) {
        anchor = anchor.on("click", config.onClick);
      }
    }
    return anchor.children(...children);
  }

  let button = h.button.pipe(applyCommon).attr("type", "button").disabled(isDisabled);
  if (config.isPressed !== undefined) {
    button = button.attr("aria-pressed", `${config.isPressed}`);
  }
  if (!isDisabled) {
    button = button.on("click", config.onClick);
  }
  return button.children(...children);
};

const kbd = <Message>(
  config: StyledConfig<Message> & Readonly<{ keys: ReadonlyArray<string> }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.span
    .pipe(applyStyled(config, styles.group))
    .children(
      ...config.keys.flatMap((key, index) => [
        ...(index === 0 ? [] : ["+"]),
        h.kbd.pipe(applySx(styles.kbd)).children(key),
      ]),
    );

const separator = <Message>(
  config: StyledConfig<Message> &
    Readonly<{ orientation?: "horizontal" | "vertical"; decorative?: boolean }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const base = h.div.pipe(
    applyStyled(
      config,
      config.orientation === "vertical" ? styles.separatorVertical : styles.separatorHorizontal,
    ),
  );
  return config.decorative === false
    ? base.attr("role", "separator").attr("aria-orientation", config.orientation ?? "horizontal")
    : base.attr("aria-hidden", "true");
};

export type TableAlign = "start" | "center" | "end";

export type TableRowTone = "default" | "info" | "success" | "warning" | "danger";

export type TableSlot =
  | "root"
  | "table"
  | "caption"
  | "head"
  | "body"
  | "headerCell"
  | "row"
  | "cell";

/** A column label, or a label with alignment and width for the whole column. */
export type TableColumn<Message> =
  | string
  | (SlotProps<Message> &
      Readonly<{
        label: View.Input<Message>;
        /** Aligns the header and every body cell in the column. */
        align?: TableAlign;
        /** Header-only alignment. Defaults to `align`. */
        headerAlign?: TableAlign;
        /** CSS width applied to the column through `<colgroup>`. */
        width?: string;
      }>);

export type TableCellConfig<Message> = SlotProps<Message> &
  Readonly<{
    content: View.Input<Message> | Children<Message>;
    /** Overrides the column alignment for this cell. */
    align?: TableAlign;
    /** CSS width for this cell. */
    width?: string;
    colSpan?: number;
    rowSpan?: number;
    /** Render the cell as a row header (`<th scope="row">`). */
    isHeader?: boolean;
  }>;

export type TableCell<Message> = View.Input<Message> | TableCellConfig<Message>;

export type TableRowConfig<Message> = SlotProps<Message> &
  Readonly<{
    /** Stable identity used for keyed diffing. Must be unique within the table. */
    key: string;
    cells: ReadonlyArray<TableCell<Message>>;
    /**
     * Makes the whole row a click target. The first cell's content is wrapped in
     * a button so the row is also reachable and activatable from the keyboard.
     */
    onClick?: Message;
    isSelected?: boolean;
    tone?: TableRowTone;
    /** Accessible name for the row's button, or for the row when it is not clickable. */
    ariaLabel?: string;
  }>;

export type TableRow<Message> = ReadonlyArray<TableCell<Message>> | TableRowConfig<Message>;

export type TableConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, TableSlot> &
  Readonly<{
    caption?: string;
    columns: ReadonlyArray<TableColumn<Message>>;
    rows: ReadonlyArray<TableRow<Message>>;
    /** Render the first cell of every body row as a row header. */
    rowHeaders?: boolean;
  }>;

const alignStyles = {
  start: denseStyles.alignStart,
  center: denseStyles.alignCenter,
  end: denseStyles.alignEnd,
} as const;

const toneStyles = {
  default: undefined,
  info: denseStyles.rowInfo,
  success: denseStyles.rowSuccess,
  warning: denseStyles.rowWarning,
  danger: denseStyles.rowDanger,
} as const;

const isCellConfig = <Message>(cell: TableCell<Message>): cell is TableCellConfig<Message> =>
  typeof cell === "object" && cell !== null && "content" in cell;

const isRowConfig = <Message>(row: TableRow<Message>): row is TableRowConfig<Message> =>
  !Array.isArray(row);

const cellContent = <Message>(
  content: View.Input<Message> | Children<Message>,
): Children<Message> => (Array.isArray(content) ? content : [content as View.Input<Message>]);

/** Applies each layer's slot props in order, with every layer's `sx` applied after the recipe. */
const applyLayers =
  <Message>(
    layers: ReadonlyArray<SlotProps<Message> | undefined>,
    ...recipe: ReadonlyArray<StyleInput>
  ) =>
  <B extends StylableBuilder<Message>>(builder: B): B => {
    let out = builder;
    for (const layer of layers) {
      if (layer !== undefined) {
        const { sx: _sx, ...rest } = layer;
        out = applySlot(rest)(out);
      }
    }
    return applySx(...recipe, ...layers.map((layer) => layer?.sx))(out);
  };

const table = <Message>(
  config: TableConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const slots = config.slotProps;
  const columns: ReadonlyArray<Exclude<TableColumn<Message>, string>> = config.columns.map(
    (column) => (typeof column === "string" ? { label: column } : column),
  );
  const columnAlign = (index: number) => columns[index]?.align;

  const row = (entry: TableRow<Message>): View.Content<Message> => {
    const rowConfig = isRowConfig(entry) ? entry : undefined;
    const isInteractive = rowConfig?.onClick !== undefined;
    const isSelected = rowConfig?.isSelected === true;
    let column = 0;
    const cells = (rowConfig?.cells ?? (entry as ReadonlyArray<TableCell<Message>>)).map(
      (cell, index) => {
        const cellConfig = isCellConfig(cell) ? cell : undefined;
        const align = cellConfig?.align ?? columnAlign(column);
        column += cellConfig?.colSpan ?? 1;
        const isHeader = cellConfig?.isHeader ?? (config.rowHeaders === true && index === 0);
        const content =
          cellConfig === undefined
            ? [cell as View.Input<Message>]
            : cellContent(cellConfig.content);

        const applyCell = <B extends StylableBuilder<Message>>(builder: B): B => {
          let out = applyLayers(
            [slots?.cell, cellConfig],
            styles.tableCell,
            isHeader && denseStyles.rowHeader,
            align !== undefined && alignStyles[align],
          )(builder);
          if (isHeader) out = out.attr("scope", "row") as B;
          if (cellConfig?.colSpan !== undefined)
            out = out.attr("colspan", String(cellConfig.colSpan)) as B;
          if (cellConfig?.rowSpan !== undefined)
            out = out.attr("rowspan", String(cellConfig.rowSpan)) as B;
          if (cellConfig?.width !== undefined)
            out = appendInlineStyle(out, { width: cellConfig.width });
          return out;
        };

        const children =
          isInteractive && index === 0
            ? [
                (() => {
                  let btn = h.button
                    .pipe(applySx(denseStyles.rowAction, styles.focusable))
                    .attr("type", "button");
                  if (rowConfig?.ariaLabel !== undefined)
                    btn = btn.attr("aria-label", rowConfig.ariaLabel);
                  if (isSelected) btn = btn.attr("aria-current", "true");
                  return btn.children(...content);
                })(),
              ]
            : content;

        return isHeader
          ? h.th.pipe(applyCell).children(...children)
          : h.td.pipe(applyCell).children(...children);
      },
    );

    if (rowConfig === undefined) return h.tr.pipe(applySlot(slots?.row)).children(...cells);

    const tone = rowConfig.tone ?? "default";
    let tr = h.tr
      .key(rowConfig.key)
      .pipe(
        applyLayers(
          [slots?.row, rowConfig],
          toneStyles[tone],
          isSelected && denseStyles.rowSelected,
          isInteractive && denseStyles.rowInteractive,
        ),
      );
    if (tone !== "default") tr = tr.attr("data-tone", tone);
    if (isSelected) tr = tr.attr("data-selected", "true");
    if (rowConfig.onClick !== undefined) tr = tr.on("click", rowConfig.onClick);
    if (!isInteractive && isSelected) tr = tr.attr("aria-current", "true");
    if (!isInteractive && rowConfig.ariaLabel !== undefined) {
      tr = tr.attr("aria-label", rowConfig.ariaLabel);
    }
    return tr.children(...cells);
  };

  return h.div.pipe(applyRoot(config, styles.tableWrap)).children(
    h.table.pipe(applySlot(slots?.table, styles.table)).children(
      ...(config.caption === undefined
        ? []
        : [h.caption.pipe(applySlot(slots?.caption)).children(config.caption)]),
      ...(columns.some((column) => column.width !== undefined)
        ? [
            h.colgroup.children(
              ...columns.map((column) =>
                column.width === undefined ? h.col : h.col.style({ width: column.width }),
              ),
            ),
          ]
        : []),
      h.thead.pipe(applySlot(slots?.head)).children(
        h.tr.children(
          ...columns.map((column) => {
            const align = column.headerAlign ?? column.align;
            return h.th
              .pipe(
                applyLayers(
                  [slots?.headerCell, column],
                  styles.tableHead,
                  align !== undefined && alignStyles[align],
                ),
              )
              .attr("scope", "col")
              .children(column.label);
          }),
        ),
      ),
      h.tbody.pipe(applySlot(slots?.body)).children(...config.rows.map(row)),
    ),
  );
};

const chart = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      ariaLabel: string;
      values: ReadonlyArray<number>;
      max?: number;
    }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const max = config.max ?? Math.max(...config.values, 1);
  return h.div
    .pipe(applyStyled(config, styles.chart))
    .attr("role", "img")
    .attr("aria-label", config.ariaLabel)
    .children(
      ...config.values.map((value, index) =>
        appendInlineStyle(h.div.pipe(applySx(styles.chartBar)), {
          height: `${clamp(value / max, 0, 1) * 100}%`,
          backgroundColor: `var(--chart-${(index % 5) + 1})`,
        }).attr("title", String(value)),
      ),
    );
};

export const Alert = { view: alert } as const;
export const AspectRatio = { view: aspectRatio } as const;
export const Avatar = { view: avatar } as const;
export const Card = { view: card } as const;
export const Chart = { view: chart } as const;
export const Empty = { view: empty } as const;
export const Item = { view: item } as const;
export const Kbd = { view: kbd } as const;
export const Separator = { view: separator } as const;
export const Table = { view: table } as const;
