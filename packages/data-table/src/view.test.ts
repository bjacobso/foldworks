import { Schema as S } from "effect";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { expect, it } from "vitest";

import { defineColumns } from "./core";
import { view } from "./view";

const renderView = <Message = never>(renderFn: (h: Html.H<Message>) => View.Content<Message>) => {
  const Component = Html.component({
    name: "TestDataTableView",
    model: S.Struct({}),
    message: S.Any as S.Codec<Message, any, never, never>,
  }).make({
    init: () => ({}),
    update: ($) => $.model,
    view: (h) => renderFn(h),
  });
  return HtmlScene.start(Component, {}).view as Locator.Node;
};

it("replaces records with decorative shared skeletons while the table is busy", () => {
  const root = renderView((h) =>
    view(
      {
        id: "people",
        label: "People",
        columns: defineColumns<{ id: string; name: string }>()([
          { id: "name", header: "Name", accessor: (row) => row.name },
        ]),
        rows: [{ id: "one", name: "Ada" }],
        getRowId: (row) => row.id,
        onSelectedRowsChange: () => "selected" as never,
        isLoading: true,
        loadingRowCount: 2,
      },
      h,
    ),
  );

  expect(
    Locator.and(Locator.tag("table"), Locator.attr("aria-busy", "true")).all(root),
  ).toHaveLength(1);
  expect(
    Locator.and(Locator.tag("tr"), Locator.attr("aria-hidden", "true")).all(root),
  ).toHaveLength(2);
  expect(Locator.attr("role", "status").all(root)).toHaveLength(0);
  const skeletons = Locator.inside(
    Locator.tag("tbody"),
    Locator.and(Locator.tag("div"), Locator.attr("aria-hidden", "true")),
  ).all(root);
  expect(skeletons).toHaveLength(4);
  for (const skeleton of skeletons) {
    expect(skeleton.attrs?.class ?? "").not.toBe("");
  }
  const textSkeletons = Locator.inside(
    Locator.attr("data-cell-column-id", "name"),
    Locator.and(Locator.tag("div"), Locator.attr("aria-hidden", "true")),
  ).all(root);
  expect(textSkeletons).toHaveLength(2);
  const styleAttr = textSkeletons[0]?.attrs?.style ?? "";
  expect(styleAttr).toContain("width:min(75%, 140px)");
  expect(styleAttr).toContain("height:10px");
  expect(Locator.textOf(root)).not.toContain("Ada");
});
