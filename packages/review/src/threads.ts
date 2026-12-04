import { diffFile, DiffViewer } from "@foldworks/diff-viewer";
import { Effect, Schema as S } from "effect";
import { Command, UiSchema, type View } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { AnchorState, Comment, Thread } from "./data";
import { Suggestion } from "./suggestions";

export const Model = S.Struct({
  id: S.String,
  composerKey: S.String,
  editingCommentId: S.String,
  drafts: S.Record(S.String, S.String),
  suggestionDrafts: S.Record(S.String, S.String),
  suggestionKeys: S.Array(S.String),
  expandedResolved: S.Array(S.String),
  activeThreadId: S.String,
  filter: S.Literals(["all", "open", "resolved", "outdated"]),
  returnFocusId: S.String,
  announcement: S.String,
});
export type Model = typeof Model.Type;
const SuggestionAnchor = S.Struct({
  path: S.String,
  startLine: S.Number,
  endLine: S.Number,
  expected: S.String,
});
export const Message = UiSchema.TaggedEnum({
  OpenedComposer: { draftKey: S.String, returnFocusId: S.String },
  ChangedSuggestion: { draftKey: S.String, value: S.String },
  ToggledSuggestion: { draftKey: S.String, value: S.String, enabled: S.Boolean },
  ChangedDraft: { draftKey: S.String, value: S.String },
  StartedEdit: { commentId: S.String, body: S.String, draftKey: S.String, returnFocusId: S.String },
  Submitted: {
    draftKey: S.String,
    kind: S.Literals(["create", "reply", "edit"]),
    targetId: S.String,
    suggestionAnchor: S.optional(SuggestionAnchor),
  },
  Committed: { draftKey: S.String, body: S.String, suggestion: S.optional(Suggestion) },
  Cancelled: {},
  CompletedFocus: {},
  RequestedDelete: { threadId: S.String, commentId: S.String },
  RequestedResolve: { threadId: S.String },
  RequestedReopen: { threadId: S.String },
  ToggledExpanded: { threadId: S.String },
  ChangedFilter: { filter: S.Literals(["all", "open", "resolved", "outdated"]) },
  ActivatedThread: { threadId: S.String },
  RevealedThread: { threadId: S.String },
});
export type Message = typeof Message.Type;
export const OutMessage = UiSchema.TaggedEnum({
  RequestedCreateThread: {
    draftKey: S.String,
    anchorKey: S.String,
    body: S.String,
    suggestion: S.optional(Suggestion),
  },
  RequestedReply: {
    draftKey: S.String,
    threadId: S.String,
    body: S.String,
    suggestion: S.optional(Suggestion),
  },
  RequestedEdit: { draftKey: S.String, commentId: S.String, body: S.String },
  RequestedDelete: { threadId: S.String, commentId: S.String },
  RequestedResolve: { threadId: S.String },
  RequestedReopen: { threadId: S.String },
  RequestedActivate: { threadId: S.String },
});
export type OutMessage = typeof OutMessage.Type;
export type UpdateResult = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Command<Message>>;
  outMessage?: OutMessage;
}>;
export const init = ({ id }: Readonly<{ id: string }>): Model => ({
  id,
  composerKey: "",
  editingCommentId: "",
  drafts: {},
  suggestionDrafts: {},
  suggestionKeys: [],
  expandedResolved: [],
  activeThreadId: "",
  filter: "all",
  returnFocusId: "",
  announcement: "",
});
const Focus = Command.make("FocusReviewTarget", { args: { id: S.String } }, ({ id }) =>
  Effect.sync(() => {
    if (typeof document === "undefined") return;
    const target = document.getElementById(id);
    if (target instanceof HTMLElement) target.focus();
  }).pipe(Effect.as(Message.CompletedFocus())),
);
// Encode ids once at render time and once in the selector; callers pass raw ids.
export const composerId = (model: Model, key: string): string =>
  encodeURIComponent(`${model.id}-draft-${key}`);
const focus = (id: string) => (id ? [Focus.make({ id })] : []);
export const update = (model: Model, message: Message): UpdateResult =>
  Message.match(message, {
    OpenedComposer: ({ draftKey, returnFocusId }): UpdateResult => ({
      model: { ...model, composerKey: draftKey, editingCommentId: "", returnFocusId },
      commands: focus(composerId(model, draftKey)),
    }),
    ChangedSuggestion: ({ draftKey, value }): UpdateResult => ({
      model: { ...model, suggestionDrafts: { ...model.suggestionDrafts, [draftKey]: value } },
    }),
    ToggledSuggestion: ({ draftKey, value, enabled }): UpdateResult => ({
      model: {
        ...model,
        suggestionKeys: enabled
          ? [...new Set([...model.suggestionKeys, draftKey])]
          : model.suggestionKeys.filter((k) => k !== draftKey),
        suggestionDrafts: {
          ...model.suggestionDrafts,
          [draftKey]: model.suggestionDrafts[draftKey] ?? value,
        },
      },
    }),
    ChangedDraft: ({ draftKey, value }): UpdateResult => ({
      model: { ...model, drafts: { ...model.drafts, [draftKey]: value } },
    }),
    StartedEdit: ({ commentId, body, draftKey, returnFocusId }): UpdateResult => ({
      model: {
        ...model,
        composerKey: draftKey,
        editingCommentId: commentId,
        returnFocusId,
        drafts: { ...model.drafts, [draftKey]: model.drafts[draftKey] ?? body },
      },
      commands: focus(composerId(model, draftKey)),
    }),
    Submitted: ({ draftKey, kind, targetId, suggestionAnchor }): UpdateResult => {
      const body = model.drafts[draftKey] ?? "";
      const currentSuggestion =
        suggestionAnchor && model.suggestionKeys.includes(draftKey)
          ? { ...suggestionAnchor, replacement: model.suggestionDrafts[draftKey] ?? "" }
          : undefined;
      if (!body.trim()) return { model };
      return {
        model,
        outMessage:
          kind === "create"
            ? OutMessage.RequestedCreateThread({
                draftKey,
                anchorKey: targetId,
                body,
                ...(currentSuggestion ? { suggestion: currentSuggestion } : {}),
              })
            : kind === "reply"
              ? OutMessage.RequestedReply({
                  draftKey,
                  threadId: targetId,
                  body,
                  ...(currentSuggestion ? { suggestion: currentSuggestion } : {}),
                })
              : OutMessage.RequestedEdit({ draftKey, commentId: targetId, body }),
      };
    },
    Committed: ({ draftKey, body, suggestion }): UpdateResult => {
      // An acknowledgement for an older save must not erase newer typing.
      if (
        model.drafts[draftKey] !== body ||
        model.suggestionKeys.includes(draftKey) !== (suggestion !== undefined) ||
        (model.suggestionKeys.includes(draftKey) &&
          model.suggestionDrafts[draftKey] !== suggestion?.replacement)
      )
        return { model };
      const drafts = { ...model.drafts };
      delete drafts[draftKey];
      const suggestionDrafts = { ...model.suggestionDrafts };
      delete suggestionDrafts[draftKey];
      const closed = model.composerKey === draftKey;
      return {
        model: {
          ...model,
          drafts,
          suggestionDrafts,
          suggestionKeys: model.suggestionKeys.filter((k) => k !== draftKey),
          composerKey: closed ? "" : model.composerKey,
          editingCommentId: closed ? "" : model.editingCommentId,
          announcement: "Comment saved.",
        },
        commands: closed ? focus(model.returnFocusId) : [],
      };
    },
    Cancelled: (): UpdateResult => ({
      model: {
        ...model,
        composerKey: "",
        editingCommentId: "",
        announcement: "Composer closed. Draft retained.",
      },
      commands: focus(model.returnFocusId),
    }),
    CompletedFocus: (): UpdateResult => ({ model }),
    RequestedDelete: (args): UpdateResult => ({
      model,
      outMessage: OutMessage.RequestedDelete(args),
    }),
    RequestedResolve: (args): UpdateResult => ({
      model: { ...model, announcement: "Resolution requested." },
      outMessage: OutMessage.RequestedResolve(args),
    }),
    RequestedReopen: (args): UpdateResult => ({
      model: { ...model, announcement: "Reopen requested." },
      outMessage: OutMessage.RequestedReopen(args),
    }),
    ToggledExpanded: ({ threadId }): UpdateResult => ({
      model: {
        ...model,
        expandedResolved: model.expandedResolved.includes(threadId)
          ? model.expandedResolved.filter((id) => id !== threadId)
          : [...model.expandedResolved, threadId],
      },
    }),
    ChangedFilter: ({ filter }): UpdateResult => ({
      model: { ...model, filter, activeThreadId: "" },
    }),
    ActivatedThread: ({ threadId }): UpdateResult => ({
      model: { ...model, activeThreadId: threadId },
    }),
    RevealedThread: (args): UpdateResult => ({
      model,
      outMessage: OutMessage.RequestedActivate({ threadId: args.threadId }),
    }),
  });

type Base<Message> = Readonly<{ model: Model; toMessage: (message: MessageType) => Message }>;
type MessageType = Message;
export type ComposerConfig<Message> = Base<Message> &
  Readonly<{
    draftKey: string;
    targetId: string;
    kind: "create" | "reply" | "edit";
    label?: string;
    suggestionAnchor?: Omit<Suggestion, "replacement">;
  }>;
export const composerView = <ParentMessage>(
  config: ComposerConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const { model, draftKey, toMessage } = config;
  const submit = () =>
    toMessage(
      Message.Submitted({
        draftKey,
        targetId: config.targetId,
        kind: config.kind,
        ...(config.suggestionAnchor ? { suggestionAnchor: config.suggestionAnchor } : {}),
      }),
    );
  const onComposerKeyDown = (event: Html.KeyPayload): ParentMessage | undefined =>
    event.key === "Escape"
      ? toMessage(Message.Cancelled())
      : event.key === "Enter" && (event.meta || event.ctrl)
        ? submit()
        : undefined;
  return h.form
    .class("fk-review__composer")
    .on("submit", submit())
    .children(
      h.label.attr("for", composerId(model, draftKey)).children(config.label ?? "Review comment"),
      h.textarea
        .id(composerId(model, draftKey))
        .attr("aria-label", config.label ?? "Review comment")
        .value(model.drafts[draftKey] ?? "")
        .on("input", ({ value }) => toMessage(Message.ChangedDraft({ draftKey, value })))
        .on("keydown", onComposerKeyDown, { preventDefault: true }),
      ...(config.suggestionAnchor
        ? [
            h.button
              .attr("type", "button")
              .attr("aria-pressed", model.suggestionKeys.includes(draftKey) ? "true" : "false")
              .on(
                "click",
                toMessage(
                  Message.ToggledSuggestion({
                    draftKey,
                    enabled: !model.suggestionKeys.includes(draftKey),
                    value: config.suggestionAnchor.expected,
                  }),
                ),
              )
              .children(
                model.suggestionKeys.includes(draftKey) ? "Remove suggestion" : "Add suggestion",
              ),
            model.suggestionKeys.includes(draftKey)
              ? h.textarea
                  .attr("aria-label", "Suggested replacement")
                  .value(model.suggestionDrafts[draftKey] ?? "")
                  .on("input", ({ value }) =>
                    toMessage(Message.ChangedSuggestion({ draftKey, value })),
                  )
                  .on("keydown", onComposerKeyDown, { preventDefault: true })
              : null,
          ]
        : []),
      h.button
        .attr("type", "submit")
        .disabled(!(model.drafts[draftKey] ?? "").trim())
        .children(config.kind === "edit" ? "Save edit" : "Add comment"),
      h.button
        .attr("type", "button")
        .on("click", toMessage(Message.Cancelled()))
        .children("Cancel"),
    );
};
export type ThreadConfig<Anchor, Message> = Base<Message> &
  Readonly<{
    thread: Thread<Anchor>;
    readOnly?: boolean;
    anchorState?: AnchorState;
    label?: string;
    onApplySuggestion?: (suggestion: Suggestion, threadId: string) => Message;
    renderBody?: (comment: Comment) => View.Content<Message>;
    canEdit?: (comment: Comment) => boolean;
    canDelete?: (comment: Comment) => boolean;
  }>;
export const threadView = <Anchor, ParentMessage>(
  config: ThreadConfig<Anchor, ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const { thread, model, toMessage } = config;
  const action = (label: string, message: MessageType, id?: string) => {
    let button = h.button.attr("type", "button").on("click", toMessage(message));
    if (id) button = button.id(id);
    return button.children(label);
  };
  const collapsed = thread.status === "resolved" && !model.expandedResolved.includes(thread.id);
  const replyKey = `reply:${thread.id}`;
  return h.article
    .class("fk-review__thread")
    .attr("data-thread-id", thread.id)
    .attr("data-anchor-state", config.anchorState ?? "current")
    .attr("aria-label", config.label ?? "Review thread")
    .children(
      h.header.children(
        h.strong.children(config.label ?? "Discussion"),
        h.span.children(` · ${thread.status} · ${config.anchorState ?? "current"}`),
        thread.status === "resolved"
          ? action(
              collapsed ? "Show resolved thread" : "Hide resolved thread",
              Message.ToggledExpanded({ threadId: thread.id }),
            )
          : null,
      ),
      ...(!collapsed
        ? [
            ...thread.comments.map((comment) =>
              h.div.class("fk-review__comment").children(
                h.strong.children(comment.author.name),
                h.time.attr("datetime", comment.createdAt).children(comment.createdAt),
                comment.pending ? h.span.children("Pending") : null,
                model.editingCommentId === comment.id && model.composerKey === `edit:${comment.id}`
                  ? composerView(
                      {
                        ...config,
                        draftKey: `edit:${comment.id}`,
                        targetId: comment.id,
                        kind: "edit",
                        label: "Edit comment",
                      },
                      h,
                    )
                  : (config.renderBody?.(comment) ??
                      h.p.class("fk-review__body").children(comment.body)),
                ...(comment.suggestion
                  ? [
                      DiffViewer.view(
                        {
                          file: diffFile({
                            path: comment.suggestion.path,
                            oldText: comment.suggestion.expected + "\n",
                            newText: comment.suggestion.replacement
                              ? comment.suggestion.replacement.replace(/\n$/, "") + "\n"
                              : "",
                          }),
                        },
                        h,
                      ),
                      !config.readOnly && config.onApplySuggestion
                        ? h.button
                            .attr("type", "button")
                            .on("click", config.onApplySuggestion(comment.suggestion, thread.id))
                            .children("Apply suggestion")
                        : null,
                    ]
                  : []),
                !config.readOnly && config.canEdit?.(comment)
                  ? action(
                      "Edit",
                      Message.StartedEdit({
                        commentId: comment.id,
                        body: comment.body,
                        draftKey: `edit:${comment.id}`,
                        returnFocusId: `${model.id}-edit-${comment.id}`,
                      }),
                      `${model.id}-edit-${comment.id}`,
                    )
                  : null,
                !config.readOnly && config.canDelete?.(comment)
                  ? action(
                      "Delete",
                      Message.RequestedDelete({ threadId: thread.id, commentId: comment.id }),
                    )
                  : null,
              ),
            ),
            ...(config.readOnly
              ? []
              : [
                  model.composerKey === replyKey
                    ? composerView(
                        {
                          ...config,
                          draftKey: replyKey,
                          targetId: thread.id,
                          kind: "reply",
                          label: "Reply",
                        },
                        h,
                      )
                    : action(
                        "Reply",
                        Message.OpenedComposer({
                          draftKey: replyKey,
                          returnFocusId: `${model.id}-reply-${thread.id}`,
                        }),
                        `${model.id}-reply-${thread.id}`,
                      ),
                  action(
                    thread.status === "open" ? "Resolve thread" : "Reopen thread",
                    thread.status === "open"
                      ? Message.RequestedResolve({ threadId: thread.id })
                      : Message.RequestedReopen({ threadId: thread.id }),
                  ),
                ]),
          ]
        : []),
      h.div
        .attr("role", "status")
        .attr("aria-live", "polite")
        .class("fk-review__sr")
        .children(model.announcement),
    );
};
export type ListConfig<Anchor, Message> = Base<Message> &
  Readonly<{
    threads: readonly Thread<Anchor>[];
    groupBy: (thread: Thread<Anchor>) => string;
    anchorState?: (thread: Thread<Anchor>) => AnchorState;
  }>;
export const listView = <Anchor, ParentMessage>(
  config: ListConfig<Anchor, ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const { model, toMessage } = config;
  const entries = config.threads.filter(
    (t) =>
      model.filter === "all" ||
      (model.filter === "outdated"
        ? config.anchorState?.(t) === "outdated"
        : t.status === model.filter),
  );
  const active = entries.find((t) => t.id === model.activeThreadId) ?? entries[0];
  const id = (threadId: string) => encodeURIComponent(`${model.id}-list-${threadId}`);
  let listbox = h.div
    .attr("role", "listbox")
    .attr("aria-label", "Review threads")
    .attr("tabindex", "0")
    .on(
      "keydown",
      ({ key }) => {
        if (key === "Enter" && active)
          return toMessage(Message.RevealedThread({ threadId: active.id }));
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(key) || !entries.length)
          return undefined;
        const index = entries.findIndex((t) => t.id === active?.id);
        const next =
          entries[
            key === "Home"
              ? 0
              : key === "End"
                ? entries.length - 1
                : Math.max(0, Math.min(entries.length - 1, index + (key === "ArrowDown" ? 1 : -1)))
          ]!;
        return toMessage(Message.ActivatedThread({ threadId: next.id }));
      },
      { preventDefault: true },
    );
  if (active) listbox = listbox.attr("aria-activedescendant", id(active.id));
  return h.section.class("fk-review__list").children(
    h.div
      .attr("role", "group")
      .attr("aria-label", "Thread filter")
      .children(
        ...(["all", "open", "resolved", "outdated"] as const).map((filter) =>
          h.button
            .attr("type", "button")
            .attr("aria-pressed", model.filter === filter ? "true" : "false")
            .on("click", toMessage(Message.ChangedFilter({ filter })))
            .children(filter),
        ),
      ),
    listbox.children(
      ...[...new Set(entries.map(config.groupBy))].map((group) =>
        h.div
          .attr("role", "group")
          .attr("aria-label", group)
          .children(
            h.h4.children(group),
            ...entries
              .filter((t) => config.groupBy(t) === group)
              .map((t) =>
                h.div
                  .id(id(t.id))
                  .attr("role", "option")
                  .attr("aria-selected", t.id === active?.id ? "true" : "false")
                  .on("click", toMessage(Message.RevealedThread({ threadId: t.id })))
                  .children(
                    `${t.comments[0]?.author.name ?? "Thread"}: ${t.comments[0]?.body ?? ""} · ${t.status} · ${config.anchorState?.(t) ?? "current"}`,
                  ),
              ),
          ),
      ),
    ),
    entries.length ? null : h.p.children("No matching threads."),
  );
};
