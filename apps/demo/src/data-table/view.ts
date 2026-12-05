import { Option } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import {
  Building2,
  ChevronDown,
  Download,
  Filter,
  MoreHorizontal,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  X,
} from "@lucide/icons";
import { DataTable } from "@foldworks/data-table";
import * as Icon from "@foldworks/ui/icon";

import { dataTablePath } from "../app/route";
import { className } from "../workflow/styles";
import { contacts, formatLastContact, type Contact } from "./contacts";
import { Message } from "./message";
import type { Model } from "./model";
import { styles } from "./styles";

const icon = (value: Parameters<typeof Icon.view>[1]["icon"], h: Html.H<Message>) =>
  Icon.view(h, { icon: value, size: 14, strokeWidth: 2 });

const columns = DataTable.defineColumns<Contact, Message>()([
  {
    id: "person",
    header: "Person",
    accessor: (contact) => contact.name,
    width: 250,
    pinned: "Start",
    isPrimary: true,
    href: (contact) => dataTablePath(contact.id),
    renderCell: ({ row }, h) =>
      h.div
        .class(className(styles.person))
        .children(
          h.span.class(className(styles.avatar)).attr("aria-hidden", "true").children(row.initials),
          h.span.children(row.name),
        ),
  },
  {
    id: "company",
    header: "Company",
    accessor: (contact) => contact.company,
    width: 210,
    renderCell: ({ row }, h) =>
      h.div
        .class(className(styles.company))
        .children(
          h.span
            .class(className(styles.companyIcon))
            .attr("aria-hidden", "true")
            .children(icon(Building2, h)),
          h.span.children(row.company),
        ),
  },
  {
    id: "email",
    header: "Email address",
    accessor: (contact) => contact.email,
    width: 250,
    renderCell: ({ row }, h) =>
      h.a.class(className(styles.email)).attr("href", `mailto:${row.email}`).children(row.email),
  },
  {
    id: "title",
    header: "Job title",
    accessor: (contact) => contact.title,
    width: 190,
  },
  {
    id: "relationship",
    header: "Connection strength",
    accessor: (contact) => contact.relationship,
    width: 165,
    renderCell: ({ row }, h) =>
      h.span
        .class(className(styles.status))
        .children(
          h.span
            .class(
              className(
                styles.dot,
                row.relationship === "Strong"
                  ? styles.strong
                  : row.relationship === "Warm"
                    ? styles.warm
                    : styles.weak,
              ),
            )
            .attr("aria-hidden", "true"),
          row.relationship,
        ),
  },
  {
    id: "status",
    header: "Lifecycle",
    accessor: (contact) => contact.status,
    width: 125,
  },
  {
    id: "city",
    header: "Location",
    accessor: (contact) => contact.city,
    width: 145,
  },
  {
    id: "lastContact",
    header: "Last contacted",
    accessor: (contact) => contact.lastContactMinutes,
    width: 150,
    renderCell: ({ row }, h) =>
      h.span.class(className(styles.muted)).children(formatLastContact(row.lastContactMinutes)),
  },
  {
    id: "actions",
    header: "Actions",
    accessor: () => "",
    width: 80,
    align: "Center",
    pinned: "End",
    enableSorting: false,
    renderCell: ({ rowId, row }, h) =>
      h.button
        .class(className(styles.actionButton))
        .attrs({ type: "button", "aria-label": `Actions for ${row.name}` })
        .on("click", Message.ClickedRowActions({ rowId }))
        .children(icon(MoreHorizontal, h)),
  },
]);

const activeSortLabel = (model: Model): string =>
  Option.match(model.sorting, {
    onNone: () => "Not sorted",
    onSome: (sorting) => {
      const header =
        columns.find((column) => column.id === sorting.columnId)?.header ?? sorting.columnId;
      return `${header} ${sorting.direction === "Ascending" ? "ascending" : "descending"}`;
    },
  });

const detail = (contact: Contact, h: Html.H<Message>): View.Content<Message> =>
  h.aside
    .class(className(styles.detail))
    .attrs({
      "aria-label": `${contact.name} details`,
      "data-contact-detail": contact.id,
    })
    .children(
      h.div
        .class(className(styles.detailHeader))
        .children(
          h.div.children(
            h.h2.class(className(styles.detailTitle)).children(contact.name),
            h.div
              .class(className(styles.detailCompany))
              .children(`${contact.title} at ${contact.company}`),
          ),
          h.a
            .class(className(styles.detailClose))
            .attrs({ href: dataTablePath(), "aria-label": "Close person details" })
            .children(icon(X, h)),
        ),
      h.div.class(className(styles.detailList)).children(
        ...[
          ["Email", contact.email],
          ["Location", contact.city],
          ["Lifecycle", contact.status],
          ["Connection", contact.relationship],
          ["Last contacted", formatLastContact(contact.lastContactMinutes)],
        ].map(([label, value]) =>
          h.div.children(
            h.div.class(className(styles.detailLabel)).children(label ?? ""),
            h.div.class(className(styles.detailValue)).children(value ?? ""),
          ),
        ),
      ),
    );

export const dataTableView = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const query = model.query.trim().toLowerCase();
  const filtered =
    query === ""
      ? contacts
      : contacts.filter((contact) =>
          [contact.name, contact.company, contact.email, contact.title, contact.city].some(
            (value) => value.toLowerCase().includes(query),
          ),
        );
  const sorting = Option.getOrUndefined(model.sorting);
  const rows = DataTable.sortRows(filtered, columns, sorting);
  const active = contacts.find((contact) => contact.id === model.activeContactId);
  return h.div.class(className(styles.viewport)).children(
    h.section
      .class(className(styles.card))
      .attr("data-data-table-demo", "true")
      .children(
        h.div.class(className(styles.viewBar)).children(
          h.button
            .attr("type", "button")
            .class(className(styles.button))
            .children(
              icon(SlidersHorizontal, h),
              "Recently contacted people",
              icon(ChevronDown, h),
            ),
          h.div.class(className(styles.spacer)),
          h.span.children(icon(Search, h)),
          h.input
            .class(className(styles.search))
            .attrs({
              type: "search",
              "aria-label": "Search people",
              placeholder: "Search people",
            })
            .value(model.query)
            .on("input", ({ value: query }) => Message.ChangedQuery({ query })),
          h.select
            .class(className(styles.button))
            .attr("aria-label", "Table density")
            .value(model.density)
            .on("change", ({ value: density }) =>
              Message.ChangedDensity({
                density: density === "Comfortable" ? "Comfortable" : "Compact",
              }),
            )
            .children(
              h.option.attr("value", "Compact").children("Compact rows"),
              h.option.attr("value", "Comfortable").children("Comfortable rows"),
            ),
          h.button
            .attr("type", "button")
            .class(className(styles.button))
            .on("click", Message.ClickedExport())
            .children(icon(Download, h), "Export"),
          h.button
            .attr("type", "button")
            .class(className(styles.button, styles.primaryButton))
            .on("click", Message.ClickedCreate())
            .children(icon(Plus, h), "New person"),
        ),
        h.div
          .class(className(styles.chipBar))
          .children(
            ...(model.selectedRowIds.length > 0
              ? [
                  h.div
                    .class(className(styles.bulk))
                    .children(
                      `${model.selectedRowIds.length} selected`,
                      h.button
                        .attr("type", "button")
                        .class(className(styles.button))
                        .on("click", Message.ClearedSelection())
                        .children("Clear selection"),
                      h.button
                        .attr("type", "button")
                        .class(className(styles.button))
                        .children("Add to list"),
                    ),
                ]
              : [
                  h.span
                    .class(className(styles.chip))
                    .children(icon(Settings2, h), "View settings"),
                  h.span
                    .class(className(styles.chip))
                    .children(`Sorted by ${activeSortLabel(model)}`),
                  h.span
                    .class(className(styles.chip))
                    .children(icon(Filter, h), `${rows.length} people`),
                ]),
          ),
        h.div.class(className(styles.tableFrame)).children(
          DataTable.view(
            {
              id: "people-resources",
              label: "People resources",
              columns,
              rows,
              getRowId: (contact) => contact.id,
              getRowLabel: (contact) => contact.name,
              ...(sorting === undefined ? {} : { sorting }),
              onSortingChange: (next) =>
                Message.ChangedSorting({
                  sorting: next === undefined ? Option.none() : Option.some(next),
                }),
              selectedRowIds: model.selectedRowIds,
              onSelectedRowsChange: (rowIds) => Message.ChangedSelection({ rowIds }),
              density: model.density,
              emptyText: "No people match this view.",
            },
            h,
          ),
        ),
        ...(active === undefined ? [] : [detail(active, h)]),
      ),
  );
};

export const view = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  dataTableView(model, h);
