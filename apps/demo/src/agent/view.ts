import { Agent } from "@foldworks/agent";
import { TreeDiff, type TreeDiffNode } from "@foldworks/ui";
import type { View } from "effect/ui";
import { type Html, Markdown, MarkdownParser } from "effect/ui/html";

import { className, styles as s } from "./styles";

type Message = Agent.Message;
type Model = Agent.Model;

const SUGGESTION = "Inspect the release setup and update the launch checklist.";

const models: ReadonlyArray<Agent.ModelOption> = [
  {
    id: "atlas-fast",
    label: "Atlas Fast",
    provider: "Local fixture",
    description: "Quick responses with compact tool summaries",
  },
  {
    id: "atlas-balanced",
    label: "Atlas Balanced",
    provider: "Local fixture",
    description: "Balanced planning and implementation detail",
  },
  {
    id: "atlas-reasoning",
    label: "Atlas Reasoning",
    provider: "Local fixture",
    description: "Deeper analysis with deliberate tool use",
  },
];

const item = (
  id: string,
  label: string,
  children: ReadonlyArray<TreeDiffNode> = [],
): TreeDiffNode => ({ id, label, children });

/** The launch checklist before and after the proposed edit, by item. */
const checklistBefore: ReadonlyArray<TreeDiffNode> = [
  item("checklist", "Launch checklist", [
    item("tag", "Tag the release"),
    item("deploy", "Deploy to production"),
    item("announce", "Announce in #releases"),
  ]),
];
const checklistAfter: ReadonlyArray<TreeDiffNode> = [
  item("checklist", "Launch checklist", [
    item("verify", "Verify the build", [
      item("test", "pnpm test"),
      item("typecheck", "pnpm typecheck"),
      item("build", "pnpm build"),
    ]),
    item("tag", "Tag the release"),
    item("deploy", "Deploy to production once checks pass"),
    item("announce", "Announce in #releases"),
  ]),
];

const renderMarkdown = (part: Agent.TextPart, h: Html.H<Message>): View.Content<Message> => {
  try {
    return Markdown.view(h, MarkdownParser.parseMarkdown(part.text), {
      views: {
        Paragraph: (builder, _paragraph, content) =>
          builder.p.class(className(s.paragraph)).children(...content),
        Heading: (builder, { level }, content) =>
          level === 1
            ? builder.h2.class(className(s.heading)).children(...content)
            : builder.h3.class(className(s.heading)).children(...content),
        InlineCode: (builder, { value }) => builder.code.class(className(s.code)).children(value),
        CodeBlock: (builder, { value }) =>
          builder.pre.class(className(s.pre)).children(builder.code(value)),
        List: (builder, { isOrdered }, items) =>
          isOrdered
            ? builder.ol.class(className(s.list)).children(...items)
            : builder.ul.class(className(s.list)).children(...items),
        ListItem: (builder, _item, blocks) =>
          builder.li.class(className(s.listItem)).children(...blocks),
      },
    }).class(className(s.markdown));
  } catch {
    return h.p.class(className(s.paragraph)).children(part.text);
  }
};

export const view = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  Agent.Chat.view(
    {
      model,
      models,
      toParentMessage: (message) => message,
      renderText: renderMarkdown,
      empty: {
        title: "See an agent run, one event at a time.",
        description:
          "Watch streamed text, tool inputs, results, and a human permission checkpoint. Everything is deterministic and stays in this browser.",
        suggestion: {
          label: "Run the release checklist example",
          prompt: SUGGESTION,
        },
      },
      composer: {
        placeholder: "Ask the simulated agent to inspect the project…",
      },
      failureTitle: "The simulated stream failed",
      permission: {
        note: "Simulation only — no real action will run.",
        allowLabel: "Accept",
        denyLabel: "Discard",
        renderDetails: (_part, builder) => [
          builder.p
            .class(className(s.permissionDetail))
            .children(
              "Target: ",
              builder.code.class(className(s.code)).children("docs/launch-checklist.md"),
            ),
          TreeDiff.view(builder, {
            label: "Proposed checklist change",
            before: checklistBefore,
            after: checklistAfter,
          }),
        ],
        resolutionText: (part) =>
          part.status === "Denied"
            ? "Change discarded. No file was changed."
            : part.status === "Cancelled"
              ? "Request cancelled before execution."
              : "Change accepted for this simulated call.",
      },
    },
    h,
  );
