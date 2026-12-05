import { Schema as S } from "effect";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { expect, it } from "vitest";
import { Comment, Thread } from "./data";
import * as Threads from "./threads";

const render = (
  renderView: (h: Html.H<Threads.Message>) => View.Content<Threads.Message>,
): Locator.Node => {
  const Component = Html.component({
    name: "ReviewThreadsTest",
    model: S.Struct({}),
    message: Threads.Message,
  }).make({
    init: () => ({}),
    update: ($) => $.model,
    view: (h) => renderView(h),
  });
  return HtmlScene.start(Component, {}).view as Locator.Node;
};

const initial = Threads.init({ id: "review" });
const comment = {
  id: "c",
  author: { id: "u", name: "Reviewer" },
  body: "Plain <script>\ntext",
  createdAt: "2026-10-16",
};
const thread = {
  id: "t",
  anchor: { path: "flags.json" },
  status: "open" as const,
  comments: [comment],
};
it("decodes generic anchors and comments", () => {
  expect(S.decodeUnknownSync(Thread(S.Struct({ path: S.String })))(thread)).toEqual(thread);
  expect(S.is(Comment)({ ...comment, author: "wrong" })).toBe(false);
});
it("retains failed drafts and protects newer typing against delayed acknowledgements", () => {
  let model = Threads.update(
    initial,
    Threads.Message.ChangedDraft({ draftKey: "a", value: "draft" }),
  ).model;
  const submitted = Threads.update(
    model,
    Threads.Message.Submitted({ draftKey: "a", kind: "create", targetId: "anchor" }),
  );
  expect(submitted.outMessage).toMatchObject({
    _tag: "RequestedCreateThread",
    anchorKey: "anchor",
    body: "draft",
  });
  expect(submitted.model.drafts.a).toBe("draft");
  model = Threads.update(
    model,
    Threads.Message.ChangedDraft({ draftKey: "a", value: "new draft" }),
  ).model;
  expect(
    Threads.update(model, Threads.Message.Committed({ draftKey: "a", body: "draft" })).model.drafts
      .a,
  ).toBe("new draft");
  expect(
    Threads.update(model, Threads.Message.Committed({ draftKey: "a", body: "new draft" })).model
      .drafts.a,
  ).toBeUndefined();
});
it("keeps drafts when cancelling and emits host-owned mutations", () => {
  const model = {
    ...initial,
    composerKey: "reply:t",
    drafts: { "reply:t": "reply" },
    returnFocusId: "gutter",
  };
  expect(Threads.update(model, Threads.Message.Cancelled()).model.drafts).toEqual(model.drafts);
  expect(Threads.update(model, Threads.Message.Cancelled()).commands).toHaveLength(1);
  for (const kind of ["reply", "edit"] as const)
    expect(
      Threads.update(model, Threads.Message.Submitted({ draftKey: "reply:t", kind, targetId: "t" }))
        .outMessage?._tag,
    ).toBe(kind === "reply" ? "RequestedReply" : "RequestedEdit");
  expect(
    Threads.update(model, Threads.Message.RequestedResolve({ threadId: "t" })).outMessage?._tag,
  ).toBe("RequestedResolve");
});
it("renders pending-safe plain text, resolved expansion, composer keys and a single list tab stop", () => {
  const config = { model: initial, toMessage: (m: Threads.Message) => m, thread };
  expect(Locator.tag("script").all(render((h) => Threads.threadView(config, h)))).toHaveLength(0);
  expect(
    Locator.className("fk-review__comment").all(
      render((h) =>
        Threads.threadView({ ...config, thread: { ...thread, status: "resolved" } }, h),
      ),
    ),
  ).toHaveLength(0);
  const list = render((h) =>
    Threads.listView(
      { ...config, threads: [thread, { ...thread, id: "t2" }], groupBy: (t) => t.anchor.path },
      h,
    ),
  );
  expect(Locator.attr("tabindex", "0").all(list)).toHaveLength(1);
  expect(Locator.attr("role", "option").all(list)).toHaveLength(2);
  const composer = render((h) =>
    Threads.composerView({ ...config, draftKey: "new", targetId: "new", kind: "create" }, h),
  );
  expect(Locator.tag("textarea").all(composer)).toHaveLength(1);
});

it("retains newer suggestion edits across acknowledgements and clears matching suggestion drafts", () => {
  let model = Threads.update(
    initial,
    Threads.Message.ChangedDraft({ draftKey: "s", value: "Try this" }),
  ).model;
  model = Threads.update(
    model,
    Threads.Message.ToggledSuggestion({ draftKey: "s", enabled: true, value: "old" }),
  ).model;
  model = Threads.update(
    model,
    Threads.Message.ChangedSuggestion({ draftKey: "s", value: "newer" }),
  ).model;
  const suggestion = { path: "f", startLine: 1, endLine: 1, expected: "old", replacement: "saved" };
  expect(
    Threads.update(
      model,
      Threads.Message.Committed({ draftKey: "s", body: "Try this", suggestion }),
    ).model.suggestionDrafts.s,
  ).toBe("newer");
  const committed = Threads.update(
    model,
    Threads.Message.Committed({
      draftKey: "s",
      body: "Try this",
      suggestion: { ...suggestion, replacement: "newer" },
    }),
  ).model;
  expect(committed.suggestionKeys).toEqual([]);
  expect(committed.suggestionDrafts.s).toBeUndefined();
});

it("submits current suggestion text even before a view refresh", () => {
  let model = {
    ...initial,
    drafts: { s: "Try this" },
    suggestionKeys: ["s"],
    suggestionDrafts: { s: "fresh replacement" },
  };
  const result = Threads.update(
    model,
    Threads.Message.Submitted({
      draftKey: "s",
      targetId: "anchor",
      kind: "create",
      suggestionAnchor: { path: "f", startLine: 1, endLine: 1, expected: "old" },
    }),
  );
  expect(result.outMessage).toMatchObject({ suggestion: { replacement: "fresh replacement" } });
});

it("retains a draft if the suggestion was removed during its save", () => {
  const model = {
    ...initial,
    drafts: { s: "body" },
    suggestionKeys: [],
    suggestionDrafts: { s: "replacement" },
  };
  const saved = {
    path: "f",
    startLine: 1,
    endLine: 1,
    expected: "old",
    replacement: "replacement",
  };
  expect(
    Threads.update(
      model,
      Threads.Message.Committed({ draftKey: "s", body: "body", suggestion: saved }),
    ).model.drafts.s,
  ).toBe("body");
});
