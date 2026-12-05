import { ArrowDown, ArrowUp, Check, ChevronsUpDown, Minus } from "@lucide/icons";
import * as Icon from "@foldworks/ui/icon";
import { Skeleton } from "@foldworks/ui";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import {
  nextSorting,
  resolveColumns,
  selectionState,
  toggleAllRows,
  toggleRowSelection,
  type CellValue,
  type ColumnDef,
  type SelectionState,
  type Sorting,
} from "./core";

export type Density = "Compact" | "Comfortable";

export type ViewConfig<Row, Message> = Readonly<{
  id: string;
  label: string;
  columns: ReadonlyArray<ColumnDef<Row, Message>>;
  rows: ReadonlyArray<Row>;
  getRowId: (row: Row) => string;
  getRowLabel?: (row: Row) => string;
  sorting?: Sorting;
  onSortingChange?: (sorting: Sorting | undefined) => Message;
  selectedRowIds?: ReadonlyArray<string>;
  onSelectedRowsChange?: (rowIds: ReadonlyArray<string>) => Message;
  density?: Density;
  isLoading?: boolean;
  loadingRowCount?: number;
  emptyText?: string;
}>;

const formatValue = (value: CellValue): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
};

const checkbox = <Message>(
  state: SelectionState,
  label: string,
  onToggle: Message,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.button
    .attrs({
      type: "button",
      role: "checkbox",
      "aria-label": label,
      "aria-checked": state === "All" ? "true" : state === "Some" ? "mixed" : "false",
      "data-state": state.toLowerCase(),
    })
    .class("fk-data-table__checkbox")
    .on("click", onToggle)
    .children(
      ...(state === "None"
        ? []
        : [Icon.view({ icon: state === "Some" ? Minus : Check, size: 12, strokeWidth: 2.75 }, h)]),
    );

export const view = <Row, Message>(
  config: ViewConfig<Row, Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const columns = resolveColumns(config.columns);
  const selectedRowIds = config.selectedRowIds ?? [];
  const rowIds = config.rows.map(config.getRowId);
  const visibleSelection = selectionState(rowIds, selectedRowIds);
  const selectionEnabled = config.onSelectedRowsChange !== undefined;
  const selectionWidth = selectionEnabled ? 44 : 0;
  const totalWidth = columns.reduce((total, column) => total + column.width, selectionWidth);
  const columnCount = columns.length + (selectionEnabled ? 1 : 0);
  const loadingRowCount = Math.max(1, Math.floor(config.loadingRowCount ?? 6));

  const applyPin =
    (column: (typeof columns)[number], cell: "header" | "body") =>
    <
      B extends {
        class(...tokens: ReadonlyArray<Html.ClassToken>): B;
        attrs(attrs: Readonly<Record<string, string | undefined>>): B;
        style(style: Html.Style): B;
      },
    >(
      builder: B,
    ): B => {
      let out = builder
        .class(cell === "header" ? "fk-data-table__header-cell" : "fk-data-table__cell")
        .attrs({
          "data-pinned": column.definition.pinned?.toLowerCase() ?? "false",
          "data-pin-boundary": column.isPinBoundary ? "true" : "false",
        });
      if (column.definition.pinned === "Start") {
        out = out.style({ left: `${column.pinOffset + selectionWidth}px` });
      } else if (column.definition.pinned === "End") {
        out = out.style({ right: `${column.pinOffset}px` });
      }
      return out;
    };

  const table = h.table
    .class("fk-data-table__table")
    .style({ minWidth: `${totalWidth}px` })
    .attr("aria-busy", config.isLoading === true ? "true" : "false")
    .children(
      h.caption.class("fk-data-table__caption").children(config.label),
      h.colgroup.children(
        ...(selectionEnabled ? [h.col.style({ width: `${selectionWidth}px` })] : []),
        ...columns.map((column) => h.col.style({ width: `${column.width}px` })),
      ),
      h.thead.children(
        h.tr.children(
          ...(selectionEnabled && config.onSelectedRowsChange !== undefined
            ? [
                h.th
                  .class("fk-data-table__selection-cell")
                  .attr("scope", "col")
                  .style({ left: "0px" })
                  .children(
                    checkbox(
                      visibleSelection,
                      visibleSelection === "All"
                        ? "Clear visible row selection"
                        : "Select all visible rows",
                      config.onSelectedRowsChange(toggleAllRows(rowIds, selectedRowIds)),
                      h,
                    ),
                  ),
              ]
            : []),
          ...columns.map((column) => {
            const definition = column.definition;
            const sortable =
              definition.enableSorting !== false && config.onSortingChange !== undefined;
            const direction =
              config.sorting?.columnId === definition.id ? config.sorting.direction : undefined;
            const content =
              definition.renderHeader?.({ column: definition }, h) ?? definition.header;
            return h.th
              .pipe(applyPin(column, "header"))
              .attrs({
                scope: "col",
                ...(direction === undefined
                  ? {}
                  : { "aria-sort": direction === "Ascending" ? "ascending" : "descending" }),
                "data-column-id": definition.id,
                "data-align": (definition.align ?? "Start").toLowerCase(),
              })
              .children(
                sortable && config.onSortingChange !== undefined
                  ? h.button
                      .attr("type", "button")
                      .class("fk-data-table__sort-button")
                      .on(
                        "click",
                        config.onSortingChange(nextSorting(config.sorting, definition.id)),
                      )
                      .children(
                        content,
                        h.span
                          .class("fk-data-table__sort-icon")
                          .attr("aria-hidden", "true")
                          .children(
                            Icon.view(
                              {
                                icon:
                                  direction === "Ascending"
                                    ? ArrowUp
                                    : direction === "Descending"
                                      ? ArrowDown
                                      : ChevronsUpDown,
                                size: 13,
                                strokeWidth: 2.1,
                              },
                              h,
                            ),
                          ),
                      )
                  : h.div.class("fk-data-table__header-label").children(content),
              );
          }),
        ),
      ),
      h.tbody.children(
        ...(config.isLoading === true
          ? Array.from({ length: loadingRowCount }, (_, rowIndex) =>
              h.tr
                .key(`loading-${rowIndex}`)
                .class("fk-data-table__row")
                .attr("aria-hidden", "true")
                .children(
                  ...(selectionEnabled
                    ? [
                        h.td
                          .class("fk-data-table__selection-cell")
                          .style({ left: "0px" })
                          .children(Skeleton.view({ width: "16px", height: "16px" }, h)),
                      ]
                    : []),
                  ...columns.map((column) =>
                    h.td
                      .pipe(applyPin(column, "body"))
                      .attr("data-cell-column-id", column.definition.id)
                      .children(
                        Skeleton.view(
                          { shape: "text", width: "min(75%, 140px)", height: "10px" },
                          h,
                        ),
                      ),
                  ),
                ),
            )
          : config.rows.length === 0
            ? [
                h.tr.children(
                  h.td
                    .class("fk-data-table__empty")
                    .attr("colspan", String(Math.max(1, columnCount)))
                    .children(config.emptyText ?? "No records found."),
                ),
              ]
            : config.rows.map((row, rowIndex) => {
                const rowId = config.getRowId(row);
                const selected = selectedRowIds.includes(rowId);
                return h.tr
                  .key(rowId)
                  .class("fk-data-table__row")
                  .attrs({
                    "data-row-id": rowId,
                    "data-selected": selected ? "true" : "false",
                  })
                  .children(
                    ...(selectionEnabled && config.onSelectedRowsChange !== undefined
                      ? [
                          h.td
                            .class("fk-data-table__selection-cell")
                            .style({ left: "0px" })
                            .children(
                              checkbox(
                                selected ? "All" : "None",
                                `${selected ? "Deselect" : "Select"} ${config.getRowLabel?.(row) ?? `row ${rowIndex + 1}`}`,
                                config.onSelectedRowsChange(
                                  toggleRowSelection(selectedRowIds, rowId),
                                ),
                                h,
                              ),
                            ),
                        ]
                      : []),
                    ...columns.map((column) => {
                      const definition = column.definition;
                      const value = definition.accessor(row);
                      const context = {
                        row,
                        rowId,
                        rowIndex,
                        columnId: definition.id,
                        value,
                      };
                      const content = definition.renderCell?.(context, h) ?? formatValue(value);
                      const href = definition.href?.(row);
                      return h.td
                        .pipe(applyPin(column, "body"))
                        .attrs({
                          "data-cell-column-id": definition.id,
                          "data-align": (definition.align ?? "Start").toLowerCase(),
                          "data-primary": definition.isPrimary === true ? "true" : "false",
                        })
                        .children(
                          href === undefined
                            ? content
                            : h.a
                                .class("fk-data-table__resource-link")
                                .attr("href", href)
                                .children(content),
                        );
                    }),
                  );
              })),
      ),
    );

  return h.div
    .class("fk-data-table")
    .attrs({
      "data-table-id": config.id,
      "data-density": config.density ?? "Comfortable",
      "data-selected-count": String(selectedRowIds.length),
    })
    .children(
      h.div.class("fk-data-table__scroller").attr("aria-label", config.label).children(table),
    );
};
