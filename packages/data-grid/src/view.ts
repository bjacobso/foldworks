import { Effect, Option, Schema as S, Stream } from "effect";
import { Component, Mount, type View } from "effect/ui";
import type { Html } from "effect/ui/html";

import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  ChevronsUpDown,
} from "@lucide/icons";
import * as Icon from "@foldworks/ui/icon";

import {
  createTable,
  DEFAULT_COLUMN_WIDTH,
  MAX_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH,
  columnWidth,
  isCellInSelection,
  moveColumn,
  selectionRange,
  selectionSize,
  selectionText,
  type CellValue,
  type ColumnDef,
  type TableRow,
  type RowAttributes,
  type RowContext,
} from "./core";
import { detailsId, HoverDetails } from "./hover-details";
import { Message } from "./message";
import type { Model } from "./model";
import { cellId, sameCell } from "./editing-model";
import { commitMessage, editIssues, parseInput, pasteMessage } from "./editing";
import { editingToolbar, editorView } from "./editing-view";
import {
  DATA_GRID_HEADER_HEIGHT,
  ObserveViewport,
  virtualWindow,
  type VirtualizationConfig,
} from "./virtualization";

export type ViewConfig<Row, ParentMessage> = Readonly<{
  model: Model;
  columns: ReadonlyArray<ColumnDef<Row, ParentMessage>>;
  rows: ReadonlyArray<Row>;
  getRowId: (row: Row) => string;
  getSubRows?: (row: Row) => ReadonlyArray<Row> | undefined;
  toParentMessage: (message: Message) => ParentMessage;
  /** Per-row click message, tone, and accessible label. Called only for
   * rendered rows, so it stays cheap under virtualization. */
  rowAttributes?: (row: Row, context: RowContext) => RowAttributes<ParentMessage>;
  /** Column that shows the group disclosure and indentation. Defaults to the
   * first displayed column. */
  groupColumnId?: string;
  label?: string;
  emptyText?: string;
  rowHeight?: number;
  appearance?: "standalone" | "embedded";
  showRowNumbers?: boolean;
  showEditingToolbar?: boolean;
  enableColumnReordering?: boolean;
  virtualization?: VirtualizationConfig;
}>;

const GROUP_INDENT = 20;

const cellPosition = (rowIndex: number, columnIndex: number) => `${rowIndex}:${columnIndex}`;

const formatValue = (value: CellValue): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
};

const CopySelection = Mount.make(
  "DataGridCopySelection",
  { args: { text: S.String, enabled: S.Boolean } },
  (element: HTMLElement, initial, changes) =>
    Effect.scoped(
      Effect.gen(function* () {
        let current = initial;
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            const onCopy = (event: ClipboardEvent) => {
              if (!current.enabled || !event.clipboardData) return;
              event.preventDefault();
              event.clipboardData.setData("text/plain", current.text);
            };
            element.addEventListener("copy", onCopy);
            return () => element.removeEventListener("copy", onCopy);
          }),
          (dispose) => Effect.sync(dispose),
        );
        yield* Stream.runForEach(changes, (next) =>
          Effect.sync(() => {
            current = next;
          }),
        );
        return Component.noop;
      }),
    ),
);

export const view = <Row, ParentMessage>(
  config: ViewConfig<Row, ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const table = createTable(config);
  const selected = Option.getOrUndefined(config.model.selectedCell);
  const range = selectionRange(config.model, table);
  const selectedCount = selectionSize(range);
  const rowHeight = Math.max(1, config.rowHeight ?? 42);
  const active = Option.getOrUndefined(config.model.activeEdit);
  const pending = Option.isSome(config.model.pendingSubmission);
  const issues = editIssues(config);
  const clipboard = selectionText(table, range);
  const isVirtualized = config.virtualization !== undefined;
  const rowNumberWidth = config.showRowNumbers === true ? 44 : 0;
  const columnIndexOffset = config.showRowNumbers === true ? 1 : 0;
  const templateColumns =
    config.showRowNumbers === true
      ? `${rowNumberWidth}px ${table.templateColumns}`
      : table.templateColumns;
  const viewportHeight =
    config.model.viewport.height > 0
      ? config.model.viewport.height
      : (config.virtualization?.initialViewportHeight ?? rowHeight * 10);
  const selectedRowIndex =
    selected === undefined ? undefined : table.rows.findIndex((row) => row.id === selected.rowId);
  const rowWindow = isVirtualized
    ? virtualWindow(
        table.rows.length,
        rowHeight,
        { ...config.model.viewport, height: viewportHeight },
        config.virtualization?.overscan,
      )
    : {
        startIndex: 0,
        endIndex: table.rows.length,
        paddingTop: 0,
        paddingBottom: 0,
      };
  const renderedRows = table.rows.slice(rowWindow.startIndex, rowWindow.endIndex);
  // The focused row stays mounted so keyboard focus survives scrolling. Far
  // from the window it renders on its own between spacers, rather than
  // widening the window to every row in between.
  const islandIndex =
    isVirtualized &&
    selectedRowIndex !== undefined &&
    selectedRowIndex >= 0 &&
    (selectedRowIndex < rowWindow.startIndex || selectedRowIndex >= rowWindow.endIndex)
      ? selectedRowIndex
      : undefined;
  const columnIds = table.columns.map((column) => column.definition.id);
  const isGrouped = config.getSubRows !== undefined;
  const groupColumnId = config.groupColumnId ?? columnIds[0];
  const selectedRowId = Option.getOrUndefined(config.model.selectedRowId);
  const hasRowSelection = config.model.rowSelection !== "None";
  const hasDetails = config.columns.some((column) => column.details !== undefined);
  const pageSize = Math.max(
    1,
    Math.floor((viewportHeight - DATA_GRID_HEADER_HEIGHT) / rowHeight) - 1,
  );
  const spacer = (position: "top" | "gap" | "bottom", height: number) =>
    h.div
      .key(`spacer:${position}`)
      .class("fk-data-grid__virtual-spacer")
      .attrs({
        role: "presentation",
        "aria-hidden": "true",
        "data-virtual-spacer": position,
      })
      .style({ height: `${height}px` });

  const renderRow = (row: TableRow<Row, ParentMessage>): View.Content<ParentMessage> => {
    const isRowSelected = hasRowSelection && selectedRowId === row.id;
    const rowAttributes =
      config.rowAttributes?.(row.original, {
        rowId: row.id,
        rowIndex: row.index,
        depth: row.depth,
        childCount: row.childCount,
        isExpanded: row.isExpanded,
        isSelected: isRowSelected,
      }) ?? {};
    const onRowClick = rowAttributes.onClick;
    let rowEl = h.div
      .key(row.id)
      .class("fk-data-grid__row")
      .attrs({
        role: "row",
        "aria-rowindex": String(row.index + 2),
        "data-row-id": row.id,
        "data-tone": (rowAttributes.tone ?? "Neutral").toLowerCase(),
        "data-row-selected": isRowSelected ? "true" : "false",
        "data-clickable": onRowClick === undefined ? "false" : "true",
        ...(isGrouped
          ? {
              "aria-level": String(row.depth + 1),
              "aria-posinset": String(row.positionInSet),
              "aria-setsize": String(row.setSize),
              "data-depth": String(row.depth),
              "data-group": row.childCount > 0 ? "true" : "false",
              ...(row.childCount > 0 ? { "aria-expanded": row.isExpanded ? "true" : "false" } : {}),
            }
          : {}),
        ...(hasRowSelection ? { "aria-selected": isRowSelected ? "true" : "false" } : {}),
        ...(rowAttributes.label === undefined ? {} : { "aria-label": rowAttributes.label }),
      })
      .style({
        gridTemplateColumns: templateColumns,
        height: `${rowHeight}px`,
      });
    if (onRowClick !== undefined) {
      rowEl = rowEl.on("click", onRowClick);
    }
    return rowEl.children(
      ...(config.showRowNumbers === true
        ? [
            h.div
              .class("fk-data-grid__row-header")
              .attrs({
                role: "rowheader",
                "aria-colindex": "1",
                "aria-label": `Row ${row.index + 1}`,
                "data-row-number": String(row.index + 1),
                "data-selected":
                  range !== undefined &&
                  row.index >= range.startRowIndex &&
                  row.index <= range.endRowIndex
                    ? "true"
                    : "false",
              })
              .children(String(row.index + 1)),
          ]
        : []),
      ...row.cells.map((cell, columnIndex) => {
        const tableColumn = table.columns[columnIndex];
        const isFocus = selected?.rowId === row.id && selected.columnId === cell.column.id;
        const isSelected = isCellInSelection(range, row.index, columnIndex);
        const isTabStop =
          isFocus || (selected === undefined && row.index === 0 && columnIndex === 0);
        const align = cell.column.align ?? "Start";
        const address = { rowId: row.id, columnId: cell.column.id };
        const id = cellId(config.model.id, row.id, cell.column.id);
        const draft = config.model.drafts.find((draft) => sameCell(draft, address));
        const editing = active !== undefined && sameCell(active, address);
        const editor = cell.column.editor;
        const editable = editor !== undefined && config.model.editingMode !== "Disabled";
        const error = issues.find((issue) => sameCell(issue, address))?.error || draft?.error || "";
        const start = () =>
          Message.StartedEditing({
            ...address,
            previousValue:
              draft === undefined ? cell.column.accessor(row.original) : draft.previousValue,
            ...parseInput(editor!, cell.value == null ? "" : String(cell.value), row.original),
          });
        const isGroupColumn = isGrouped && cell.column.id === groupColumnId;
        const cellContext = {
          row: row.original,
          rowId: row.id,
          rowIndex: row.index,
          columnId: cell.column.id,
          value: cell.value,
          depth: row.depth,
        };
        const move = (payload: Html.KeyPayload): ParentMessage | undefined => {
          const { key } = payload;
          // Editors retain native arrow-key behavior. Enter/Escape are grid actions.
          if (editing) {
            return key === "Enter" || key === "Escape"
              ? config.toParentMessage(
                  key === "Escape" ? Message.CancelledEdit() : commitMessage(config),
                )
              : undefined;
          }
          if (active !== undefined) return undefined;
          if ((key === "Enter" || key === "F2") && editable && !pending) {
            return config.toParentMessage(start());
          }
          if (key === "Enter") {
            if (onRowClick !== undefined) return onRowClick;
            return row.childCount > 0
              ? config.toParentMessage(Message.ToggledRowGroup({ rowId: row.id }))
              : undefined;
          }
          // Jumps may target an unmounted virtual row, so update focuses after rendering.
          const jump = (targetRowIndex: number, targetColumnIndex: number) => {
            const nextRow =
              table.rows[Math.min(table.rows.length - 1, Math.max(0, targetRowIndex))];
            const nextColumn =
              table.columns[Math.min(table.columns.length - 1, Math.max(0, targetColumnIndex))];
            return nextRow === undefined || nextColumn === undefined
              ? undefined
              : config.toParentMessage(
                  Message.NavigatedToCell({
                    rowId: nextRow.id,
                    columnId: nextColumn.definition.id,
                  }),
                );
          };
          if (isGroupColumn && !payload.shift) {
            if (key === "ArrowRight" && row.childCount > 0 && !row.isExpanded) {
              return config.toParentMessage(
                Message.ChangedRowGroupExpansion({ rowId: row.id, isExpanded: true }),
              );
            }
            if (key === "ArrowLeft" && row.childCount > 0 && row.isExpanded) {
              return config.toParentMessage(
                Message.ChangedRowGroupExpansion({ rowId: row.id, isExpanded: false }),
              );
            }
            if (key === "ArrowLeft" && row.parentId !== undefined) {
              return jump(
                table.rows.findIndex((item) => item.id === row.parentId),
                columnIndex,
              );
            }
          }
          const toEdge = payload.ctrl || payload.meta;
          const lastColumnIndex = table.columns.length - 1;
          if (key === "PageUp") return jump(row.index - pageSize, columnIndex);
          if (key === "PageDown") return jump(row.index + pageSize, columnIndex);
          if (key === "Home" && toEdge) return jump(0, 0);
          if (key === "End" && toEdge) return jump(table.rows.length - 1, lastColumnIndex);
          const offsets: Record<string, readonly [number, number]> = {
            ArrowUp: [-1, 0],
            ArrowDown: [1, 0],
            ArrowLeft: [0, -1],
            ArrowRight: [0, 1],
            Home: [0, -columnIndex],
            End: [0, lastColumnIndex - columnIndex],
          };
          const offset = offsets[key];
          if (offset === undefined) return undefined;
          const nextRowIndex = Math.min(table.rows.length - 1, Math.max(0, row.index + offset[0]));
          const nextColumnIndex = Math.min(lastColumnIndex, Math.max(0, columnIndex + offset[1]));
          const nextRow = table.rows[nextRowIndex];
          const nextColumn = table.columns[nextColumnIndex];
          if (nextRow === undefined || nextColumn === undefined) {
            return undefined;
          }
          return config.toParentMessage(
            payload.shift
              ? Message.ExtendedSelection({
                  rowId: nextRow.id,
                  columnId: nextColumn.definition.id,
                  anchorRowId: row.id,
                  anchorColumnId: cell.column.id,
                })
              : Message.NavigatedToCell({
                  rowId: nextRow.id,
                  columnId: nextColumn.definition.id,
                }),
          );
        };
        const cellTone = cell.column.tone?.(cellContext);
        const details = editing ? undefined : cell.column.details?.(cellContext);
        const hasCellDetails = details !== undefined && details !== "";
        const content =
          editing && editor !== undefined
            ? (cell.column.renderEditor?.(
                {
                  id: `${id}:editor`,
                  label: `Edit ${cell.column.header}`,
                  input: active.input,
                  value: active.value,
                  error: active.error,
                  onInput: (input) =>
                    config.toParentMessage(
                      Message.ChangedEdit(parseInput(editor, input, row.original)),
                    ),
                  onCommit: config.toParentMessage(commitMessage(config)),
                  onCancel: config.toParentMessage(Message.CancelledEdit()),
                },
                h,
              ) ??
              editorView(
                editor,
                active,
                row.original,
                `${id}:editor`,
                `Edit ${cell.column.header}`,
                config.toParentMessage,
                h,
              ))
            : (cell.column.renderCell?.(cellContext, h) ?? formatValue(cell.value));
        const groupLabel = rowAttributes.label ?? formatValue(cell.value);
        let cellEl = h.div
          .key(cell.id)
          .class("fk-data-grid__cell")
          .attrs({
            id,
            role: cell.column.rowHeader === true ? "rowheader" : "gridcell",
            "aria-colindex": String(columnIndex + 1 + columnIndexOffset),
            "aria-selected": isSelected ? "true" : "false",
            tabindex: isTabStop ? "0" : "-1",
            "data-cell-column-id": cell.column.id,
            ...(cellTone === undefined ? {} : { "data-tone": cellTone.toLowerCase() }),
            "data-pinned": tableColumn?.pinned?.toLowerCase() ?? "false",
            "data-pin-boundary": tableColumn?.isPinBoundary ? "true" : "false",
            "data-grid-cell-position": cellPosition(row.index, columnIndex),
            "data-selected": isSelected ? "true" : "false",
            "data-selection-focus": isFocus ? "true" : "false",
            "data-align": align.toLowerCase(),
            "data-dirty": draft === undefined ? "false" : "true",
            "data-editable": editable ? "true" : "false",
            "data-error": error ? "true" : "false",
            "aria-readonly": !editable || pending ? "true" : "false",
            "aria-invalid": error ? "true" : "false",
            ...(hasCellDetails
              ? { "data-has-details": "true", "aria-describedby": detailsId(id) }
              : {}),
            ...(draft === undefined
              ? {}
              : {
                  title: `Original: ${formatValue(draft.previousValue)}${error ? ` · ${error}` : " · Unsaved change"}`,
                }),
          })
          .on(
            "click",
            config.toParentMessage(
              Message.SelectedCell({
                rowId: row.id,
                columnId: cell.column.id,
              }),
            ),
          )
          .on("keydown", move, { preventDefault: true });
        if (tableColumn?.pinned === "Start") {
          cellEl = cellEl.style({ left: `${tableColumn.pinOffset + rowNumberWidth}px` });
        } else if (tableColumn?.pinned === "End") {
          cellEl = cellEl.style({ right: `${tableColumn.pinOffset}px` });
        }
        if (editable && !pending && active === undefined) {
          cellEl = cellEl.on("dblclick", config.toParentMessage(start()));
        }
        return cellEl.children(
          isGroupColumn
            ? h.span
                .class("fk-data-grid__group")
                .style({ paddingInlineStart: `${row.depth * GROUP_INDENT}px` })
                .children(
                  row.childCount > 0
                    ? h.button
                        .class("fk-data-grid__group-toggle")
                        .attrs({
                          type: "button",
                          tabindex: "-1",
                          "aria-label": `${row.isExpanded ? "Collapse" : "Expand"} ${groupLabel}`,
                          "aria-expanded": row.isExpanded ? "true" : "false",
                          "data-group-toggle": row.id,
                        })
                        .on(
                          "click",
                          config.toParentMessage(Message.ToggledRowGroup({ rowId: row.id })),
                        )
                        .children(Icon.view({ icon: ChevronRight, size: 14, strokeWidth: 2.25 }, h))
                    : h.span.class("fk-data-grid__group-spacer").attr("aria-hidden", "true"),
                  h.span.class("fk-data-grid__group-content").children(content),
                )
            : content,
          ...(draft === undefined || editing
            ? []
            : [
                h.span
                  .class("fk-data-grid__dirty-marker")
                  .attr("aria-label", error || "Unsaved change")
                  .children(error ? "!" : "•"),
              ]),
          ...(editing
            ? [
                h.span
                  .class("fk-data-grid__sr-only")
                  .attr("id", `${id}:editor:help`)
                  .children(active.error || "Enter to commit. Escape to cancel."),
              ]
            : []),
          ...(hasCellDetails
            ? [
                h.span
                  .class("fk-data-grid__details")
                  .attrs({ id: detailsId(id), hidden: "" })
                  .children(details),
              ]
            : []),
        );
      }),
    );
  };

  const windowRows = renderedRows.map(renderRow);
  const islandRow = islandIndex === undefined ? undefined : table.rows[islandIndex];
  const bodyItems: ReadonlyArray<View.Content<ParentMessage>> =
    islandRow === undefined || islandIndex === undefined
      ? [
          ...(rowWindow.paddingTop > 0 ? [spacer("top", rowWindow.paddingTop)] : []),
          ...windowRows,
          ...(rowWindow.paddingBottom > 0 ? [spacer("bottom", rowWindow.paddingBottom)] : []),
        ]
      : islandIndex < rowWindow.startIndex
        ? [
            ...(islandIndex > 0 ? [spacer("top", islandIndex * rowHeight)] : []),
            renderRow(islandRow),
            spacer("gap", (rowWindow.startIndex - islandIndex - 1) * rowHeight),
            ...windowRows,
            ...(rowWindow.paddingBottom > 0 ? [spacer("bottom", rowWindow.paddingBottom)] : []),
          ]
        : [
            ...(rowWindow.paddingTop > 0 ? [spacer("top", rowWindow.paddingTop)] : []),
            ...windowRows,
            spacer("gap", (islandIndex - rowWindow.endIndex) * rowHeight),
            renderRow(islandRow),
            ...(islandIndex < table.rows.length - 1
              ? [spacer("bottom", (table.rows.length - islandIndex - 1) * rowHeight)]
              : []),
          ];

  let gridEl = h.div
    .class("fk-data-grid")
    .attrs({
      role: isGrouped ? "treegrid" : "grid",
      "aria-label": config.label ?? "Data grid",
      "aria-multiselectable": "true",
      "aria-rowcount": String(table.rows.length + 1),
      "aria-colcount": String(table.columns.length + columnIndexOffset),
      "data-grid-id": config.model.id,
      "data-selection-size": String(selectedCount),
      "data-virtualized": isVirtualized ? "true" : "false",
      "data-rendered-row-count": String(renderedRows.length + (islandIndex === undefined ? 0 : 1)),
      "data-virtual-start": String(rowWindow.startIndex),
      "data-virtual-end": String(rowWindow.endIndex),
      "data-appearance": config.appearance ?? "standalone",
      "data-resizing": config.model.resizeState._tag === "Resizing" ? "true" : "false",
    })
    .onMount(
      CopySelection({
        text: clipboard,
        enabled: active === undefined && range !== undefined,
      }),
    );

  if (config.model.editingMode !== "Disabled" && active === undefined && !pending) {
    gridEl = gridEl.on(
      "paste",
      ({ text }) =>
        Option.getOrUndefined(Option.map(pasteMessage(config, text), config.toParentMessage)),
      { preventDefault: true },
    );
  }

  let scrollerEl = h.div
    .key(`${config.model.id}:scroller:${isVirtualized ? "virtual" : "full"}`)
    .class("fk-data-grid__scroller");
  if (isVirtualized) {
    scrollerEl = scrollerEl.onMount(Mount.map(ObserveViewport(), config.toParentMessage));
  }

  const grid = gridEl.children(
    scrollerEl.children(
      h.div
        .class("fk-data-grid__table")
        .style({ minWidth: `${table.totalWidth + rowNumberWidth}px` })
        .children(
          h.div
            .class("fk-data-grid__header")
            .attr("role", "row")
            .style({ gridTemplateColumns: templateColumns })
            .children(
              ...(config.showRowNumbers === true
                ? [
                    h.div
                      .class("fk-data-grid__row-header", "fk-data-grid__row-header--corner")
                      .attrs({
                        role: "columnheader",
                        "aria-colindex": "1",
                        "aria-label": "Row numbers",
                      }),
                  ]
                : []),
              ...table.columns.map((column, columnIndex) => {
                const definition = column.definition;
                const canSort = definition.enableSorting !== false;
                const canResize = definition.enableResizing !== false;
                const canMoveBefore =
                  columnIndex > 0 && table.columns[columnIndex - 1]?.pinned === column.pinned;
                const canMoveAfter =
                  columnIndex < table.columns.length - 1 &&
                  table.columns[columnIndex + 1]?.pinned === column.pinned;
                const canReorder =
                  config.enableColumnReordering === true && (canMoveBefore || canMoveAfter);
                const ariaSort =
                  column.sortDirection === "Ascending"
                    ? "ascending"
                    : column.sortDirection === "Descending"
                      ? "descending"
                      : "none";
                let headerCell = h.div
                  .key(definition.id)
                  .class("fk-data-grid__header-cell")
                  .attrs({
                    role: "columnheader",
                    "aria-colindex": String(columnIndex + 1 + columnIndexOffset),
                    "aria-sort": ariaSort,
                    "data-column-id": definition.id,
                    "data-align": (definition.align ?? "Start").toLowerCase(),
                    "data-reordering": canReorder ? "true" : "false",
                    "data-pinned": column.pinned?.toLowerCase() ?? "false",
                    "data-pin-boundary": column.isPinBoundary ? "true" : "false",
                  });
                if (column.pinned === "Start") {
                  headerCell = headerCell.style({
                    left: `${column.pinOffset + rowNumberWidth}px`,
                  });
                } else if (column.pinned === "End") {
                  headerCell = headerCell.style({ right: `${column.pinOffset}px` });
                }
                return headerCell.children(
                  h.button
                    .class("fk-data-grid__header-button")
                    .attrs({ type: "button", ...(!canSort ? { disabled: "" } : {}) })
                    .on(
                      "click",
                      config.toParentMessage(Message.ToggledSort({ columnId: definition.id })),
                    )
                    .children(
                      definition.renderHeader?.({ column: definition }, h) ?? definition.header,
                      canSort
                        ? h.span
                            .class("fk-data-grid__sort")
                            .attr("aria-hidden", "true")
                            .children(
                              Icon.view(
                                {
                                  icon:
                                    column.sortDirection === "Ascending"
                                      ? ArrowUp
                                      : column.sortDirection === "Descending"
                                        ? ArrowDown
                                        : ChevronsUpDown,
                                  size: 12,
                                  strokeWidth: 2.25,
                                },
                                h,
                              ),
                            )
                        : null,
                    ),
                  canReorder
                    ? h.div
                        .class("fk-data-grid__reorder-controls")
                        .attrs({
                          role: "group",
                          "aria-label": `Reorder ${definition.header} column`,
                        })
                        .children(
                          ...(["Before", "After"] as const).map((direction) => {
                            const isBefore = direction === "Before";
                            const disabled = isBefore ? !canMoveBefore : !canMoveAfter;
                            return h.button
                              .class("fk-data-grid__reorder-button")
                              .attrs({
                                type: "button",
                                "aria-label": `Move ${definition.header} column ${isBefore ? "left" : "right"}`,
                                title: `Move ${definition.header} column ${isBefore ? "left" : "right"}`,
                                ...(disabled ? { disabled: "" } : {}),
                              })
                              .on(
                                "click",
                                config.toParentMessage(
                                  Message.ChangedColumnOrder({
                                    columnIds: moveColumn(columnIds, definition.id, direction),
                                  }),
                                ),
                              )
                              .children(
                                Icon.view(
                                  {
                                    icon: isBefore ? ArrowLeft : ArrowRight,
                                    size: 13,
                                    strokeWidth: 2.25,
                                  },
                                  h,
                                ),
                              );
                          }),
                        )
                    : null,
                  canResize
                    ? h.div
                        .class("fk-data-grid__resize-handle")
                        .attrs({
                          role: "separator",
                          "aria-label": `Resize ${definition.header} column`,
                          "data-resize-column": definition.id,
                        })
                        .on("pointerdown", ({ button, x }) =>
                          button === 0
                            ? config.toParentMessage(
                                Message.StartedColumnResize({
                                  columnId: definition.id,
                                  screenX: x,
                                  width: columnWidth(
                                    config.model,
                                    definition.id,
                                    definition.width ?? DEFAULT_COLUMN_WIDTH,
                                  ),
                                  minimumWidth: definition.minimumWidth ?? MIN_COLUMN_WIDTH,
                                  maximumWidth: definition.maximumWidth ?? MAX_COLUMN_WIDTH,
                                }),
                              )
                            : undefined,
                        )
                        .on(
                          "dblclick",
                          config.toParentMessage(
                            Message.ResetColumnSize({
                              columnId: definition.id,
                              width: definition.width ?? DEFAULT_COLUMN_WIDTH,
                            }),
                          ),
                        )
                    : null,
                );
              }),
            ),
          table.rows.length === 0
            ? h.div.class("fk-data-grid__empty").children(config.emptyText ?? "No rows")
            : h.div
                .class("fk-data-grid__body")
                .attr("role", "rowgroup")
                .children(...bodyItems),
        ),
    ),
    hasDetails
      ? h.div
          .key(`${config.model.id}:hover-details`)
          .class("fk-data-grid__hover-details")
          .attrs({
            popover: "manual",
            role: "tooltip",
            "aria-hidden": "true",
          })
          .onMount(Mount.map(HoverDetails(), config.toParentMessage))
      : null,
  );
  return config.model.editingMode === "Disabled"
    ? grid
    : h.div
        .class("fk-data-grid__editable-container")
        .children(config.showEditingToolbar === false ? null : editingToolbar(config, h), grid);
};
