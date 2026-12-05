import { Schema } from "effect";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { expect, it } from "vitest";
import { ReviewSubmit, ReviewerList } from "./submission";
import { threadView, init } from "./threads";

const render = (renderView: (h: Html.H<string>) => View.Content<string>): Locator.Node => {
  const Component = Html.component({
    name: "ReviewSubmissionTest",
    model: Schema.Struct({}),
    message: Schema.String,
  }).make({
    init: () => ({}),
    update: ($) => $.model,
    view: (h) => renderView(h),
  });
  return HtmlScene.start(Component, {}).view as Locator.Node;
};

it("restricts verdicts and disables submission for a disallowed choice", () => {
  const root = render((h) =>
    ReviewSubmit.view(
      {
        summary: "",
        verdict: "approve",
        pendingCount: 2,
        allowedVerdicts: ["comment"],
        onSummaryChange: () => "summary",
        onVerdictChange: () => "verdict",
        onSubmit: "submit",
      },
      h,
    ),
  );
  expect(Locator.tag("button").all(root)).toHaveLength(2);
  expect(
    Locator.tag("button")
      .all(root)
      .filter((node) => node.attrs?.disabled !== undefined || node.props?.disabled === true),
  ).toHaveLength(1);
  const reviewerRoot = render((h) =>
    ReviewerList.view(
      {
        reviewers: [
          {
            author: { id: "r", name: "Reviewer" },
            required: true,
            ownedFileCount: 2,
            verdict: "request-changes",
          },
        ],
      },
      h,
    ),
  );
  expect(Locator.attr("data-verdict", "request-changes").all(reviewerRoot)).toHaveLength(1);
});
it("shows pending suggestions and exposes application only when supplied by the host", () => {
  const thread = {
    id: "t",
    anchor: 1,
    status: "open" as const,
    comments: [
      {
        id: "c",
        author: { id: "r", name: "R" },
        createdAt: "today",
        body: "Use this",
        pending: true,
        suggestion: { path: "f", startLine: 1, endLine: 1, expected: "a", replacement: "b" },
      },
    ],
  };
  const root = render((h) =>
    threadView(
      {
        model: init({ id: "t" }),
        thread,
        toMessage: () => "message",
        onApplySuggestion: () => "apply",
      },
      h,
    ),
  );
  expect(Locator.tag("ins").all(root)).toHaveLength(1);
  expect(Locator.className("fk-diff-viewer").all(root)).toHaveLength(1);
});
