import { Option } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { createTable, DataGrid } from "@foldworks/data-grid";

import { Message } from "./message";
import type { Model } from "./model";
import { dataGridPath } from "../app/route";
import { className } from "../workflow/styles";
import { coverageView } from "./coverage";
import { coverageStyles } from "./coverage-styles";
import type { DataGridExample } from "./example";
import { dataGridStyles, statusStyles } from "./styles";

import { type Person } from "./rows";

const employeeCell = (person: Person, h: Html.H<Message>): View.Content<Message> =>
  h.span.class(className(dataGridStyles.personName)).children(person.name);

export const columns = DataGrid.defineColumns<Person, Message>()([
  {
    id: "employee",
    header: "Employee",
    accessor: (person) => person.name,
    width: 190,
    minimumWidth: 150,
    pinned: "Start",
    renderCell: ({ row }, h) => employeeCell(row, h),
  },
  {
    id: "status",
    header: "Status",
    accessor: (person) => person.status,
    width: 130,
    editor: {
      kind: "Select",
      options: ["Active", "On leave", "Contractor"].map((value) => ({ value, label: value })),
    },
    renderCell: ({ value }, h) =>
      h.span
        .class(className(dataGridStyles.status, statusStyles[value as Person["status"]]))
        .children(
          h.span.class(className(dataGridStyles.statusDot)).attr("aria-hidden", "true"),
          String(value),
        ),
  },
  {
    id: "department",
    header: "Department",
    accessor: (person) => person.department,
    width: 170,
    editor: {
      kind: "Text",
      validate: (value) => (String(value).trim() ? undefined : "Enter a value."),
    },
  },
  {
    id: "role",
    header: "Role",
    accessor: (person) => person.role,
    width: 220,
    editor: { kind: "Text" },
    renderEditor: (editor, h) =>
      h.input
        .class("fk-data-grid__editor")
        .attrs({
          id: editor.id,
          "aria-label": editor.label,
          type: "text",
          "aria-invalid": editor.error !== "" ? "true" : "false",
        })
        .value(editor.input)
        .on("input", ({ value }) => editor.onInput(value)),
  },
  {
    id: "location",
    header: "Location",
    accessor: (person) => person.location,
    width: 170,
    editor: {
      kind: "Text",
      validate: (value) => (String(value).trim() ? undefined : "Enter a value."),
    },
  },
  {
    id: "startDate",
    header: "Start date",
    accessor: (person) => person.startDate,
    width: 140,
  },
  {
    id: "salary",
    header: "Salary",
    accessor: (person) => person.salary,
    width: 130,
    align: "End",
    editor: {
      kind: "Number",
      validate: (value) =>
        typeof value === "number" && value >= 0 ? undefined : "Salary must be zero or greater.",
    },
    renderCell: ({ value }, h) =>
      h.span.class(className(dataGridStyles.money)).children(
        new Intl.NumberFormat("en-US", {
          style: "currency",
          currency: "USD",
          maximumFractionDigits: 0,
        }).format(Number(value)),
      ),
  },
  {
    id: "equipmentIssued",
    header: "Equipment issued",
    accessor: (person) => person.equipmentIssued,
    width: 155,
    pinned: "End",
    editor: { kind: "Checkbox" },
  },
]);

const columnName = (index: number): string => {
  let value = index + 1;
  let name = "";
  while (value > 0) {
    value -= 1;
    name = String.fromCharCode(65 + (value % 26)) + name;
    value = Math.floor(value / 26);
  }
  return name;
};

const formulaSelection = (model: Model): Readonly<{ address: string; value: string }> => {
  const table = createTable({
    model: model.grid,
    columns,
    rows: model.rows,
    getRowId: (person) => person.id,
  });
  const selected = Option.getOrUndefined(model.grid.selectedCell);
  if (selected === undefined) return { address: "—", value: "Select a cell" };
  const rowIndex = table.rows.findIndex((row) => row.id === selected.rowId);
  const columnIndex = table.columns.findIndex(
    (column) => column.definition.id === selected.columnId,
  );
  if (rowIndex < 0 || columnIndex < 0) return { address: "—", value: "Select a cell" };
  const safeRowIndex = Math.max(0, rowIndex);
  const safeColumnIndex = Math.max(0, columnIndex);
  const value = table.rows[safeRowIndex]?.cells[safeColumnIndex]?.value;
  return {
    address: `${columnName(safeColumnIndex)}${safeRowIndex + 1}`,
    value:
      value === null || value === undefined
        ? ""
        : typeof value === "boolean"
          ? value
            ? "TRUE"
            : "FALSE"
          : String(value),
  };
};

const examples: ReadonlyArray<Readonly<{ id: DataGridExample; label: string }>> = [
  { id: "Worksheet", label: "Editable worksheet" },
  { id: "Coverage", label: "Grouped coverage matrix" },
];

const exampleTabs = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.nav
    .class(className(coverageStyles.tabs))
    .attr("aria-label", "Data grid examples")
    .children(
      ...examples.map((example) => {
        const link = h.a
          .attr("href", dataGridPath(example.id))
          .class(
            className(coverageStyles.tab, model.example === example.id && coverageStyles.tabActive),
          );
        return (model.example === example.id ? link.attr("aria-current", "page") : link).children(
          example.label,
        );
      }),
    );

export const dataGridView = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.div
    .class(className(dataGridStyles.viewport))
    .children(
      exampleTabs(model, h),
      model.example === "Coverage" ? coverageView(model.coverage, h) : worksheetView(model, h),
    );

const worksheetView = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const selection = formulaSelection(model);
  return h.section.class(className(dataGridStyles.card)).children(
    h.div.class(className(dataGridStyles.cardHeader)).children(
      h.div.children(
        h.h2.class(className(dataGridStyles.title)).children("Headcount planning"),
        h.p
          .class(className(dataGridStyles.description))
          .children("Editable worksheet · single-line cells · application-owned data"),
      ),
      h.label.class(className(dataGridStyles.saveBehavior)).children(
        "Save mode",
        h.select
          .class(className(dataGridStyles.select))
          .attr("aria-label", "Save behavior")
          .value(model.grid.editingMode)
          .disabled(
            model.grid.drafts.length > 0 ||
              model.grid.activeEdit._tag === "Some" ||
              model.grid.pendingSubmission._tag === "Some",
          )
          .on("change", ({ value: mode }) =>
            Message.ChangedEditingMode({
              mode: mode === "Immediate" ? "Immediate" : "Batch",
            }),
          )
          .children(
            h.option.attr("value", "Batch").children("Batch"),
            h.option.attr("value", "Immediate").children("Immediate"),
          ),
      ),
      h.span
        .class(className(dataGridStyles.rowCount))
        .children(`${model.rows.length} rows × ${columns.length} columns`),
    ),
    h.div
      .class(className(dataGridStyles.formulaBar))
      .attr("aria-label", "Selected cell value")
      .children(
        h.span
          .class(className(dataGridStyles.nameBox))
          .attr("data-grid-cell-address", selection.address)
          .children(selection.address),
        h.span
          .class(className(dataGridStyles.formulaIcon))
          .attr("aria-hidden", "true")
          .children("fx"),
        h.span
          .class(className(dataGridStyles.formulaValue))
          .attr("data-grid-cell-value", selection.value)
          .children(selection.value),
      ),
    DataGrid.view(
      {
        model: model.grid,
        columns,
        rows: model.rows,
        getRowId: (person) => person.id,
        toParentMessage: (message) => Message.GotGridMessage({ message }),
        label: "Headcount planning worksheet",
        rowHeight: 34,
        appearance: "embedded",
        showRowNumbers: true,
        enableColumnReordering: true,
        virtualization: { overscan: 4, initialViewportHeight: 700 },
      },
      h,
    ),
    h.footer
      .class(className(dataGridStyles.footer))
      .children(
        h.span.class(className(dataGridStyles.sheetTab)).children("Employees"),
        h.span.children(
          "Enter or F2 to edit · Shift+Arrow to select · ⌘/Ctrl+C or V to copy/paste",
        ),
        h.span.children("Ready"),
      ),
  );
};

export const view = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  dataGridView(model, h);
