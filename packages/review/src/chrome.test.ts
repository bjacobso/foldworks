import { Schema } from "effect";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { expect, it } from "vitest";
import { CheckList, checkSummary, MergeReadiness, ChangeRequestHeader } from "./chrome";
import * as Files from "./files";

const render = (renderView: (h: Html.H<string>) => View.Content<string>): Locator.Node => {
  const Component = Html.component({
    name: "ReviewChromeTest",
    model: Schema.Struct({}),
    message: Schema.String,
  }).make({
    init: () => ({}),
    update: ($) => $.model,
    view: (h) => renderView(h),
  });
  return HtmlScene.start(Component, {}).view as Locator.Node;
};

const files = [
  {
    path: "config/a.json",
    status: "modified" as const,
    additions: 2,
    deletions: 1,
    openThreads: 2,
  },
  { path: "config/b.json", status: "added" as const, additions: 4, deletions: 0, viewed: true },
];
it("aggregates directory counts and filters viewed files without owning them", () => {
  const model = Files.init({ id: "files", files });
  expect(Files.fileNodes(files)[0]!.label).toContain("+6 −1 · 2 open threads");
  expect(Files.visibleFiles({ ...model, onlyUnviewed: true }, { files })).toHaveLength(1);
  expect(Files.fileNodes(files, "flat")).toHaveLength(2);
  expect(
    Files.update(model, Files.Message.RequestedViewed({ path: files[0]!.path, viewed: true }), {
      files,
    }).outMessage,
  ).toMatchObject({ _tag: "RequestedViewed", viewed: true });
  const root = render((h) => Files.view({ model, files, toMessage: () => "files" }, h));
  expect(Locator.attr("role", "tree").all(root)).toHaveLength(1);
  expect(
    Locator.and(Locator.tag("input"), Locator.attr("type", "checkbox")).all(root),
  ).toHaveLength(3);
});
it("summarizes all check statuses and provides optional details and rerun intent", () => {
  const checks = [
    { id: "s", name: "Schema", status: "failed" as const },
    { id: "p", name: "Policy", status: "passed" as const },
  ];
  expect(checkSummary(checks)).toBe("1 failed, 1 passed");
  const root = render((h) =>
    CheckList.view(
      { checks, onRerun: () => "rerun", renderDetails: () => h.p.children("Local validator") },
      h,
    ),
  );
  expect(Locator.tag("details").all(root)).toHaveLength(2);
  expect(Locator.tag("button").all(root)).toHaveLength(2);
});
it("uses host merge availability even when displayed requirements differ", () => {
  const root = render((h) =>
    MergeReadiness.view(
      {
        requirements: [
          {
            id: "r",
            label: "Approval",
            outcome: "met",
            reason: "Reviewed",
            children: [{ id: "c", label: "Owner", outcome: "met", reason: "Confirmed" }],
          },
        ],
        canMerge: false,
        onMerge: "merge",
        strategies: [{ id: "custom", label: "Apply configuration" }],
        strategy: "custom",
        onStrategyChange: () => "strategy",
      },
      h,
    ),
  );
  expect(
    Locator.tag("button")
      .all(root)
      .filter((node) => node.attrs?.disabled !== undefined || node.props?.disabled === true),
  ).toHaveLength(1);
  expect(Locator.tag("select").all(root)).toHaveLength(1);
  const headerRoot = render((h) =>
    ChangeRequestHeader.view(
      {
        title: "Enable flag",
        status: "draft",
        author: { id: "a", name: "Author" },
        baseLabel: "saved",
        headLabel: "draft",
      },
      h,
    ),
  );
  expect(Locator.tag("header").all(headerRoot)).toHaveLength(1);
});
