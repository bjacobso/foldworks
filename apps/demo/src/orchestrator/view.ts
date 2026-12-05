import { Component, Mount, View } from "effect/ui";
import type { Html } from "effect/ui/html";
import {
  ArrowUpRight,
  Bot,
  ChevronsDownUp,
  ChevronsUpDown,
  CircleCheck,
  Focus,
  Play,
  Plus,
  Redo2,
  Undo2,
  X,
} from "@lucide/icons";
import { Agent } from "@foldworks/agent";
import { Outliner, ancestors, find, walk, type Row } from "@foldworks/outliner";
import { History } from "@foldworks/history";
import {
  Badge,
  Button,
  DateInput,
  Icon,
  SegmentedControl,
  SplitView,
  TreeDiff,
} from "@foldworks/ui";
import { decorations } from "../outliner/mentions";
import { contextFor, dateInputFor, statusOf, type Model, type Thread } from "./model";
import { Message } from "./message";

const outlineMessage = (message: Outliner.Message) => Message.GotOutlineMessage({ message });

const mapHandler = <A, B>(handler: View.Handler<A, any>, f: (a: A) => B): View.Handler<B, any> =>
  typeof handler === "function"
    ? (payload: unknown) => {
        const result = (handler as (payload: unknown) => A | undefined)(payload);
        return result === undefined ? undefined : f(result);
      }
    : f(handler);

const mapOutlinerNode = (
  node: View.Node<Outliner.Message>,
  hostNodes: WeakSet<object>,
): View.Node<Message> => {
  if (hostNodes.has(node)) return node as unknown as View.Node<Message>;
  if (node._tag === "Child") {
    return {
      ...node,
      onEmit: (event: unknown) => {
        const result = node.onEmit(event);
        return result === undefined ? undefined : outlineMessage(result);
      },
    } as unknown as View.Node<Message>;
  }
  if (node._tag !== "Element") return node as unknown as View.Node<Message>;
  const handlers: Record<string, View.Handler<Message, any>> = {};
  for (const [event, handler] of Object.entries(node.handlers)) {
    handlers[event] = mapHandler(handler, outlineMessage);
  }
  const owned = node.owned?.map((layer) => {
    const layerHandlers: Record<string, View.Handler<Message, any>> = {};
    for (const [event, handler] of Object.entries(layer.handlers)) {
      layerHandlers[event] = mapHandler(handler, outlineMessage);
    }
    return { ...layer, handlers: layerHandlers };
  });
  return {
    ...node,
    handlers,
    mount:
      node.mount === undefined
        ? undefined
        : Mount.map(node.mount, (value): Message | Component.Noop =>
            Component.isNoop(value) ? Component.noop : outlineMessage(value as Outliner.Message),
          ),
    owned,
    children: node.children.map((child) => mapOutlinerNode(child, hostNodes)),
  };
};

const toneFor = (status: string): Badge.Tone =>
  status === "Working"
    ? "info"
    : status === "Needs you"
      ? "warning"
      : status === "Ready"
        ? "success"
        : status === "Failed"
          ? "danger"
          : "muted";

const badge = (status: string, h: Html.H<Message>): View.Content<Message> =>
  Badge.view({ label: status, tone: toneFor(status), dot: true }, h);

const dateLabel = (value: string): string => {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(
        date,
      );
};

const accessory = (model: Model, row: Row, h: Html.H<Message>): View.Content<Message> => {
  const thread = model.threads[row.id];
  const descendants = walk(find(model.outline.items, row.id)?.children ?? []).flatMap((child) =>
    model.threads[child.id] ? [model.threads[child.id]!] : [],
  );
  const needing = descendants.filter((child) => statusOf(child) === "Needs you").length;
  const working = descendants.filter((child) => statusOf(child) === "Working").length;
  const date = model.dates[row.id];
  return h.div.class("orchestrator__accessory").children(
    ...(date
      ? [h.span.class("orchestrator__date").attr("title", `Due ${date}`).children(dateLabel(date))]
      : []),
    ...(thread
      ? [
          Button.view(
            {
              label: statusOf(thread),
              ariaLabel: `Open thread: ${row.text}`,
              variant: "ghost",
              size: "xs",
              attrs: {
                "data-thread-status": statusOf(thread),
                "data-thread-id": row.id,
              },
              onClick: Message.OpenedNode({ id: row.id }),
              children: [
                h.span
                  .class(
                    `orchestrator__dot orchestrator__dot--${statusOf(thread).toLowerCase().replaceAll(" ", "-")}`,
                  )
                  .attr("aria-hidden", "true"),
              ],
            },
            h,
          ),
        ]
      : needing || working
        ? [
            h.span
              .class("orchestrator__rollup")
              .attr("title", "Activity in this branch")
              .children(needing ? `${needing} needs you` : `${working} working`),
          ]
        : [
            h.span.class("orchestrator__open-note").children(
              Button.view(
                {
                  icon: ArrowUpRight,
                  ariaLabel: `Open details: ${row.text}`,
                  variant: "ghost",
                  size: "xs",
                  onClick: Message.OpenedNode({ id: row.id }),
                },
                h,
              ),
            ),
          ]),
  );
};

const folded = (
  model: Model,
  row: Row,
  h: Html.H<Message>,
): Readonly<{ label: string; content: View.Content<Message> }> | null => {
  const thread = model.threads[row.id];
  if (!thread || !model.showFoldedViews) return null;
  return {
    label: `${row.text} summary`,
    content: h.div.class("orchestrator__folded").children(
      h.p.children(thread.result || thread.summary),
      h.div.class("orchestrator__row").children(
        h.span
          .class("orchestrator__muted")
          .children(
            thread.prompt
              ? `${thread.context.length} context sources`
              : `${contextFor(model, row.id).length} context sources available`,
          ),
        Button.view(
          {
            label: thread.agent.transcript.length ? "Open thread" : "Start task",
            icon: thread.agent.transcript.length ? ArrowUpRight : Play,
            variant: "ghost",
            size: "xs",
            onClick: thread.agent.transcript.length
              ? Message.OpenedNode({ id: row.id })
              : Message.StartedThread({ id: row.id }),
          },
          h,
        ),
      ),
    ),
  };
};

const outlinePane = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const hostNodes = new WeakSet<object>();
  const markHost = (content: View.Content<Message>): View.Content<Outliner.Message> => {
    const node = View.toNode(content);
    hostNodes.add(node);
    return node as unknown as View.Content<Outliner.Message>;
  };

  const outlinerNode = mapOutlinerNode(
    View.toNode(
      Outliner.view(
        model.outline,
        {
          label: "Launch notebook outline",
          decorations: decorations(model.outline.items),
          rowAccessory: (row: Row) => markHost(accessory(model, row, h)),
          foldedView: (row: Row) => {
            const summary = folded(model, row, h);
            return summary === null
              ? null
              : { label: summary.label, content: markHost(summary.content) };
          },
          placeholders: (parentId: string | null) =>
            parentId === null ||
            parentId === model.outline.scopeId ||
            (find(model.outline.items, parentId)?.children.length ?? 0) > 0
              ? [{ key: "note", label: "Add a thought or a task…" }]
              : [],
        },
        h as unknown as Html.H<Outliner.Message>,
      ),
    ),
    hostNodes,
  );
  const keyedOutliner =
    outlinerNode._tag === "Element" && outlinerNode.elementKey === undefined
      ? { ...outlinerNode, elementKey: "orchestrator-outline" }
      : outlinerNode;

  return h.section
    .class("orchestrator__document")
    .attr("aria-label", "Workspace outline")
    .children(
      h.div.class("orchestrator__document-header").children(
        h.div.children(
          h.p.class("orchestrator__eyebrow").children("PERSONAL WORKSPACE"),
          h.h1.children("Launch notebook"),
          h.p
            .class("orchestrator__subtitle")
            .children("Think in bullets. Put a thought in motion."),
        ),
        Button.view(
          {
            label: "New thread",
            icon: Plus,
            variant: "outline",
            size: "sm",
            onClick: Message.AddedThread(),
          },
          h,
        ),
      ),
      h.div
        .class("orchestrator__tools")
        .attr("role", "toolbar")
        .attr("aria-label", "Workspace tools")
        .children(
          Button.view(
            {
              icon: Undo2,
              ariaLabel: "Undo outline edit",
              variant: "ghost",
              size: "icon",
              isDisabled: !History.canUndo(model.outline.history),
              onClick: outlineMessage(Outliner.Message.ClickedUndo()),
            },
            h,
          ),
          Button.view(
            {
              icon: Redo2,
              ariaLabel: "Redo outline edit",
              variant: "ghost",
              size: "icon",
              isDisabled: !History.canRedo(model.outline.history),
              onClick: outlineMessage(Outliner.Message.ClickedRedo()),
            },
            h,
          ),
          Button.view(
            {
              icon: ChevronsDownUp,
              ariaLabel: "Collapse all branches",
              variant: "ghost",
              size: "icon",
              onClick: outlineMessage(Outliner.Message.SetAllCollapsed({ collapsed: true })),
            },
            h,
          ),
          Button.view(
            {
              icon: ChevronsUpDown,
              ariaLabel: "Expand all branches",
              variant: "ghost",
              size: "icon",
              onClick: outlineMessage(Outliner.Message.SetAllCollapsed({ collapsed: false })),
            },
            h,
          ),
          h.span.class("orchestrator__tool-spacer"),
          Button.view(
            {
              label: model.showFoldedViews ? "Summaries on" : "Summaries off",
              variant: "ghost",
              size: "xs",
              onClick: Message.ToggledFoldedViews(),
            },
            h,
          ),
        ),
      h.div.class("orchestrator__outline").children(keyedOutliner),
      h.footer
        .class("orchestrator__document-footer")
        .children(
          h.span.children("Enter a new bullet"),
          h.span.children("Tab to nest"),
          h.span.children("/agent to attach a thread"),
        ),
    );
};

const contextView = (
  model: Model,
  id: string,
  thread: Thread | undefined,
  h: Html.H<Message>,
): View.Content<Message> => {
  const captured = !!thread?.prompt;
  const sources = captured ? thread.context : contextFor(model, id);
  return h.div
    .class("orchestrator__detail-body")
    .attr("data-context-view", "true")
    .children(
      h.h3.children(captured ? "Context used for this run" : "Context for the next run"),
      h.p
        .class("orchestrator__muted")
        .children(
          captured
            ? "Captured when the run started. A new run picks up your latest outline."
            : "Parent briefs, notes marked #context, and this bullet’s children. Other threads stay separate.",
        ),
      ...(sources.length
        ? [
            h.ul.class("orchestrator__context-list").children(
              ...sources.map((source) =>
                h.li.children(
                  h.p.children(source.text),
                  Button.view(
                    {
                      label: "Reveal in outline",
                      variant: "link",
                      size: "xs",
                      isDisabled: !find(model.outline.items, source.id),
                      onClick: outlineMessage(Outliner.Message.Reveal({ id: source.id })),
                    },
                    h,
                  ),
                ),
              ),
            ),
          ]
        : [
            h.p.children(
              "No context yet. Nest notes under this bullet or add #context to a note in its parent branch.",
            ),
          ]),
    );
};

const resultView = (
  model: Model,
  id: string,
  thread: Thread,
  h: Html.H<Message>,
): View.Content<Message> => {
  const promoted = find(model.outline.items, `${id}-result`)?.text === `Result: ${thread.result}`;
  return h.div
    .class("orchestrator__detail-body")
    .attr("data-result-view", "true")
    .children(
      Icon.view({ icon: CircleCheck, size: 24 }, h),
      h.h3.children(thread.result ? "A result you can keep" : "Results land here"),
      h.p
        .class("orchestrator__result-text")
        .children(
          thread.result ||
            "Start the thread, review its recommendation, and accept it to create a result.",
        ),
      ...(thread.result
        ? [
            Button.view(
              {
                label: promoted ? "Added to outline" : "Add result to outline",
                icon: Plus,
                variant: "outline",
                size: "sm",
                isDisabled: promoted,
                onClick: Message.PromotedResult({ id }),
              },
              h,
            ),
            h.p
              .class("orchestrator__muted")
              .children(
                "Adds an editable child bullet. You can undo it with the outline’s undo button.",
              ),
          ]
        : []),
    );
};

const chatView = (
  model: Model,
  id: string,
  thread: Thread,
  h: Html.H<Message>,
): View.Content<Message> =>
  Agent.Chat.view(
    {
      model: thread.agent,
      models: [
        {
          id: "local-balanced",
          label: "Local simulation",
          provider: "Local simulation",
          description: "Try a task with your outline as context.",
        },
      ],
      toParentMessage: (message) => Message.GotThreadMessage({ id, message }),
      empty: {
        title: "Give this thought a little momentum.",
        description: "Start from the bullet’s brief, then steer the conversation here.",
        suggestion: {
          label: "Start this task",
          prompt: find(model.outline.items, id)?.text ?? "Explore this task",
        },
      },
      composer: { placeholder: "Give a direction or ask a follow-up…" },
      permission: {
        allowLabel: "Accept result",
        denyLabel: "Discard",
        note: "Keeps a result in this thread. Add it to the outline whenever you choose.",
        renderDetails: (part, builder) => {
          let recommendation = "Review the recommendation above.";
          try {
            recommendation = JSON.parse(part.input).recommendation ?? recommendation;
          } catch {
            /* Streamed inputs may be incomplete. */
          }
          return [
            TreeDiff.view(
              {
                label: "Proposed thread result",
                before: [],
                after: [{ id: "result", label: recommendation, children: [] }],
              },
              builder,
            ),
          ];
        },
      },
    },
    h,
  );

const detailPane = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const id = model.selectedId;
  const node = id ? find(model.outline.items, id) : undefined;
  if (!id || !node)
    return h.aside
      .class("orchestrator__detail orchestrator__detail--empty")
      .attr("aria-label", "Thread details")
      .children(
        h.div
          .class("orchestrator__welcome")
          .children(
            Icon.view({ icon: Bot, size: 28 }, h),
            h.h2.children("A thread for any thought."),
            h.p.children(
              "Open a task to see its conversation, context, and result. Keep your notes and your work together.",
            ),
            h.div
              .class("orchestrator__welcome-step")
              .children(h.span.children("01"), h.p.children("Write a bullet in your own words.")),
            h.div
              .class("orchestrator__welcome-step")
              .children(h.span.children("02"), h.p.children("Type /agent or attach a thread.")),
            h.div
              .class("orchestrator__welcome-step")
              .children(h.span.children("03"), h.p.children("Start it, steer it, fold it away.")),
            h.p.class("orchestrator__muted").children("Local simulation · Saved in this browser"),
          ),
      );
  const thread = model.threads[id];
  const path = ancestors(model.outline.items, id)
    .map((ancestorId) => find(model.outline.items, ancestorId)?.text)
    .filter(Boolean);
  return h.aside
    .class("orchestrator__detail")
    .attr("aria-label", "Thread details")
    .attr("data-detail-node", id)
    .children(
      h.header.class("orchestrator__detail-header").children(
        h.div.class("orchestrator__row").children(
          h.span.class("orchestrator__eyebrow").children(path.join(" / ") || "WORKSPACE"),
          Button.view(
            {
              icon: X,
              ariaLabel: "Close details",
              variant: "ghost",
              size: "xs",
              onClick: Message.ClosedDetail(),
            },
            h,
          ),
        ),
        h.h2.children(node.text),
        h.div.class("orchestrator__row").children(
          ...(thread
            ? [badge(statusOf(thread), h)]
            : [Badge.view({ label: "Note", tone: "muted" }, h)]),
          Button.view(
            {
              label: "Focus branch",
              icon: Focus,
              variant: "ghost",
              size: "xs",
              onClick: outlineMessage(Outliner.Message.Hoisted({ id })),
            },
            h,
          ),
        ),
        h.div.class("orchestrator__due").children(
          DateInput.view(
            {
              model: model.dateInputs[id] ?? dateInputFor(id, model.dates[id]),
              value: DateInput.iso.parse(model.dates[id] ?? "") ?? null,
              label: "Due date",
              toParentMessage: (message) => Message.GotDueDateMessage({ id, message }),
            },
            h,
          ),
        ),
        SegmentedControl.view(
          {
            value: model.detailView,
            ariaLabel: "Detail view",
            options: [
              { value: "Thread", label: "Thread" },
              { value: "Context", label: "Context" },
              { value: "Result", label: "Result", isDisabled: !thread },
            ],
            onChange: (value) => Message.ChangedDetailView({ value }),
          },
          h,
        ),
      ),
      ...(model.detailView === "Context"
        ? [contextView(model, id, thread, h)]
        : model.detailView === "Result" && thread
          ? [resultView(model, id, thread, h)]
          : thread
            ? [h.div.class("orchestrator__chat").children(chatView(model, id, thread, h))]
            : [
                h.div.class("orchestrator__detail-body").children(
                  h.h3.children("Keep it as a note. Or put it to work."),
                  h.p
                    .class("orchestrator__muted")
                    .children(
                      "Attaching a thread keeps this bullet and its notes in place. You choose when to start.",
                    ),
                  Button.view(
                    {
                      label: "Attach a thread",
                      icon: Bot,
                      variant: "outline",
                      size: "sm",
                      onClick: Message.AttachedThread({ id }),
                    },
                    h,
                  ),
                ),
              ]),
    );
};

export const view = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const threads = Object.entries(model.threads)
    .filter(([id]) => find(model.outline.items, id))
    .map(([, thread]) => thread);
  const working = threads.filter((thread) => statusOf(thread) === "Working").length;
  const needing = threads.filter((thread) => statusOf(thread) === "Needs you").length;
  return h.div
    .class("orchestrator")
    .attr("data-orchestrator", "true")
    .children(
      h.div.class("orchestrator__statusbar").children(
        h.span.children(`${threads.length} threads`),
        ...(working ? [badge(`${working} working`, h)] : []),
        ...(needing
          ? [
              Button.view(
                {
                  label: `${needing} needs you`,
                  variant: "ghost",
                  size: "xs",
                  onClick: Message.OpenedNode({
                    id: Object.entries(model.threads).find(
                      ([id, thread]) =>
                        find(model.outline.items, id) && statusOf(thread) === "Needs you",
                    )![0],
                  }),
                },
                h,
              ),
            ]
          : []),
        h.span.class("orchestrator__tool-spacer"),
        h.span.children(
          model.saveState === "Saved"
            ? "Saved locally"
            : "Could not save · browser storage unavailable",
        ),
        Badge.view({ label: "Local simulation", variant: "outline", tone: "muted" }, h),
      ),
      SplitView.view(
        {
          ariaLabel: "Outline workspace",
          collapseBelow: "lg",
          gap: "none",
          panes: [
            {
              key: "outline",
              label: "Outline",
              width: "minmax(320px, 1fr)",
              children: [outlinePane(model, h)],
            },
            {
              key: "detail",
              label: "Details",
              width: "minmax(340px, 430px)",
              children: [detailPane(model, h)],
            },
          ],
        },
        h,
      ),
      h.div
        .class("orchestrator__sr-only")
        .attr("role", "status")
        .attr("aria-live", "polite")
        .children(model.announcement),
    );
};
