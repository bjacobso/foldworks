import { expect, it, vi } from "vitest";

import { TransactionTimeline } from "./operational";
import * as Tree from "./tree";
import { findAll, render } from "./view.test.helpers";

it("keeps transaction entries compatible and renders each host activity body once", () => {
  const entry = {
    id: "e",
    title: "Review",
    actor: "Reviewer",
    timestamp: "today",
    context: "local",
    changes: [],
    kind: "review",
  };
  let callCount = 0;
  const html = render((h) => {
    const renderBody = vi.fn(() => h.p("Review submitted"));
    const view = TransactionTimeline.view({ label: "Activity", entries: [entry], renderBody }, h);
    callCount = renderBody.mock.calls.length;
    return view;
  });
  expect(findAll(html, '[data-entry-kind="review"]')).toHaveLength(1);
  expect(callCount).toBe(1);
});

it("renders a checkable tree with viewed state and hidden editing actions", () => {
  const html = render<string>((h) =>
    Tree.view(
      {
        model: Tree.init({ id: "files" }),
        nodes: [
          {
            id: "f",
            label: "file.json",
            branch: false,
            parentId: null,
            renamable: false,
            movable: false,
          },
        ],
        label: "Files",
        toParentMessage: () => "tree",
        checkedIds: ["f"],
        onCheckedChange: () => "viewed",
        showActions: false,
      },
      h,
    ),
  );
  expect(findAll(html, '[aria-checked="true"]')).toHaveLength(1);
  expect(findAll(html, '[role="group"]')).toHaveLength(0);
});
