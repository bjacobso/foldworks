import { Agent } from "@foldworks/agent";
import { CodeEditor } from "@foldworks/code-editor";
import { Outliner, walk, type RowDecoration } from "@foldworks/outliner";
import { ChangeSetPreview, TreeDiff, ValueTree } from "@foldworks/ui";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { hoverFact, sourceOffsetAtRow, summary, viewOf } from "./adapter.js";
import { lexicalTokens, spansOf } from "./decorations.js";
import { mapViewContent } from "./host-command.js";
import { hoverContent } from "./intelligence-view.js";
import { Message } from "./message.js";
import type { Model } from "./model.js";
import { brackets } from "./notation.js";
import { policy } from "./update.js";
import { preview } from "./values.js";

const diffNodes = (
  rows: ReadonlyArray<import("@formalang/host/types").OutlineItem>,
): ReadonlyArray<import("@foldworks/ui").TreeDiffNode> =>
  rows.map((row) => ({ id: row.id, label: row.text, children: diffNodes(row.children) }));

const outlineMessage = (message: Outliner.Message): Message =>
  (message as { _tag?: string })._tag === "Inspect"
    ? (message as unknown as Message)
    : Message.GotOutlinerMessage({ message });

/**
 * Each row's highlighting and problems. A row shows the analysis while its
 * text is the text that was analyzed, and its syntax alone otherwise.
 */
const decorations = (model: Model): Readonly<Record<string, RowDecoration>> => {
  const rows = model.analysis === null ? undefined : viewOf(model.analysis).rows;
  const result: Record<string, RowDecoration> = {};
  for (const node of walk(model.outline.items)) {
    const row = rows?.get(node.id);
    result[node.id] =
      row === undefined || row.layout.text !== node.text
        ? { spans: spansOf(node.text, lexicalTokens(node.text)) }
        : {
            spans: spansOf(node.text, row.tokens),
            ...(row.diagnostics.length === 0 ? {} : { diagnostics: row.diagnostics }),
            ...(row.tone === undefined ? {} : { tone: row.tone }),
          };
  }
  if (model.notation === "Brackets") {
    const markers = brackets(model.outline.items, {
      scopeId: model.outline.scopeId,
      focusId: model.outline.focus?.id ?? null,
    });
    for (const [id, decoration] of markers) result[id] = { ...result[id], ...decoration };
  }
  return result;
};

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

const stats = (model: Model): string => {
  if (model.sourceDirty)
    return model.sourceError === null ? "Reading source…" : "Source has parse errors";
  if (model.analysis === null || model.analysis.revision !== model.outline.revision)
    return model.document === null ? "Reading…" : "Analyzing…";
  const { forms, errors, warnings } = summary(model.analysis);
  return [plural(forms, "form"), plural(errors, "error"), plural(warnings, "warning")].join(" · ");
};

const symbolDetails = (model: Model, h: Html.H<Message>): ReadonlyArray<View.Content<Message>> => {
  const analysis = model.analysis;
  if (analysis === null || model.inspector === null) return [];
  const declarations = analysis.definitions.filter(
    (definition) => definition.formNodeId === model.inspector,
  );
  const links = declarations.flatMap((definition) =>
    (analysis.references[definition.key] ?? []).map((id) => ({ id, name: definition.name })),
  );
  const row = analysis.rows.find((row) => row.id === model.inspector);
  const uses = new Set(
    (row?.nodes ?? []).flatMap((node) => analysis.symbols[node.nodeId]?.definition ?? []),
  );
  const targets = analysis.definitions.filter((definition) => uses.has(definition.key));
  return [
    ...(targets.length === 0
      ? []
      : [
          h.h3.children("Uses"),
          h.div.class("wb__links").children(
            ...targets.map((definition) =>
              h.button
                .attr("type", "button")
                .on("click", Message.GoToDefinition({ key: definition.key }))
                .children(
                  definition.nodeId === null
                    ? `${definition.name} · ${definition.sourceId}`
                    : definition.name,
                ),
            ),
          ),
        ]),
    ...(links.length === 0
      ? []
      : [
          h.h3.children("References"),
          h.div
            .class("wb__links")
            .children(
              ...links.map(({ id, name }) =>
                h.button
                  .attr("type", "button")
                  .on("click", Message.RevealNode({ id }))
                  .children(`${name} use`),
              ),
            ),
        ]),
  ];
};

export const view = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const outlineH = h as unknown as Html.H<Outliner.Message>;
  return (
    h.div
      .class("wb")
      .key(model.id)
      .on(
        "keydown",
        (event: Html.KeyPayload) => (event.key === "F12" ? Message.DefinitionAtCaret() : undefined),
        { preventDefault: true },
      )
      .attr("data-workbench", model.id)
      .attr("data-source-dirty", String(model.sourceDirty))
      // Whether the facts on screen describe the current text, for hosts and tests.
      .attr("data-analyzed", String(model.analysis?.revision === model.outline.revision))
      .children(
        h.section
          .class(`wb__window${model.inspector === null ? "" : " wb--inspecting"}`)
          .attr("aria-label", "Program")
          .children(
            h.header
              .class("wb__titlebar")
              .children(
                h.span.class("wb__name").children(model.title),
                h.span.class("wb__stats").attr("aria-live", "polite").children(stats(model)),
              ),
            h.nav
              .class("wb__toolbar")
              .attr("aria-label", "Notation")
              .children(
                h.button
                  .attr("type", "button")
                  .disabled(
                    model.runBusy ||
                      model.run?.status === "pending" ||
                      model.sourceDirty ||
                      model.analysis?.revision !== model.outline.revision ||
                      model.analysis?.diagnostics.some(
                        (diagnostic) =>
                          diagnostic.severity === "error" && diagnostic.phase !== "evaluate",
                      ) === true ||
                      (model.analysis?.brokenRows.length ?? 0) > 0,
                  )
                  .on("click", Message.Run())
                  .children(model.runBusy ? "Running…" : "Run"),
                h.button
                  .attr("type", "button")
                  .on(
                    "click",
                    Message.SetPane({ pane: model.pane === "outline" ? "source" : "outline" }),
                  )
                  .children(model.pane === "outline" ? "Source" : "Back to outline"),
                ...(["Outline", "Brackets"] as const).map((notation) =>
                  h.button
                    .attr("type", "button")
                    .attr("aria-pressed", model.notation === notation ? "true" : "false")
                    .on("click", Message.SetNotation({ notation }))
                    .children(notation),
                ),
                h.button
                  .attr("type", "button")
                  .on("click", Message.DefinitionAtCaret())
                  .attr("title", "Go to definition (F12)")
                  .children("Definition ↗"),
              ),
            h.nav
              .class("wb__toolbar")
              .attr("aria-label", "Refactorings")
              .children(
                h.input
                  .attr("type", "text")
                  .attr("aria-label", "Refactoring name or wrapper")
                  .value(model.editArgument)
                  .attr("placeholder", "Name or wrapper")
                  .on("input", ({ value }) => Message.EditArgument({ value })),
                ...(["wrap", "unwrap", "raise", "splice", "rename", "extract"] as const).map(
                  (action) =>
                    h.button
                      .attr("type", "button")
                      .disabled(
                        model.editBusy ||
                          model.analysis?.revision !== model.outline.revision ||
                          model.sourceDirty,
                      )
                      .on("click", Message.Refactor({ action }))
                      .children(`${action[0]!.toUpperCase()}${action.slice(1)}`),
                ),
                h.button
                  .attr("type", "button")
                  .on(
                    "click",
                    Message.GotOutlinerMessage({ message: Outliner.Message.ClickedUndo() }),
                  )
                  .children("Undo"),
                h.button
                  .attr("type", "button")
                  .on(
                    "click",
                    Message.GotOutlinerMessage({ message: Outliner.Message.ClickedRedo() }),
                  )
                  .children("Redo"),
              ),
            h.section
              .class("wb__assistant")
              .attr("aria-label", "Assistant")
              .children(
                h.div
                  .class("wb__assistant-heading")
                  .children(h.strong.children("Assistant"), h.span.children(model.assistantName)),
                h.div.class("wb__toolbar").children(
                  h.input
                    .attr("type", "text")
                    .attr("aria-label", "Assistant request")
                    .value(model.prompt)
                    .on("input", ({ value }) => Message.SetPrompt({ value })),
                  h.button
                    .attr("type", "button")
                    .disabled(
                      model.editBusy ||
                        model.sourceDirty ||
                        model.analysis?.revision !== model.outline.revision,
                    )
                    .on("click", Message.AskAssistant())
                    .children(model.editBusy ? "Analyzing proposal…" : "Propose"),
                ),
                ...(model.assistantReply === null
                  ? []
                  : [h.p.attr("role", "status").children(model.assistantReply)]),
              ),
            ...(model.proposal === null
              ? []
              : [
                  h.div.class("wb__review").children(
                    ChangeSetPreview.view(
                      {
                        label: model.proposal.title,
                        basis: `${model.proposal.proposer} · revision ${model.proposal.basis}`,
                        content: [
                          TreeDiff.view(
                            {
                              label: "Structural diff",
                              before: diffNodes(model.outline.items),
                              after: diffNodes(model.proposal.rows),
                            },
                            h,
                          ),
                        ],
                        consequences: model.proposal.consequences,
                        notices: [
                          "Capabilities are not performed during preview.",
                          ...(model.proposal.consequences.length === 0
                            ? ["No diagnostic, observed value, or capability changes."]
                            : []),
                        ],
                        actions: [
                          h.button
                            .class("wb__action")
                            .attr("type", "button")
                            .on("click", Message.AcceptProposal())
                            .children("Accept"),
                          h.button
                            .class("wb__action")
                            .attr("type", "button")
                            .on("click", Message.DiscardProposal())
                            .children("Discard"),
                        ],
                      },
                      h,
                    ),
                  ),
                ]),
            ...(model.run?.call == null
              ? []
              : [
                  h.div.class("wb__review").children(
                    Agent.PermissionRequest.view(
                      {
                        part: {
                          _tag: "Tool",
                          callId: model.run.call.callId,
                          name: model.run.call.name,
                          input: "",
                          output: "",
                          status: "WaitingApproval",
                          permissionReason: `${model.run.purity} capability · ${model.run.description}`,
                        },
                        onDecision: (decision) =>
                          Message.DecideCapability({ allow: decision === "Allow" }),
                        presentation: {
                          renderDetails: () => [
                            h.code.children(
                              `${model.run!.call!.name} ${model.run!.call!.args.map((value) => preview(value)).join(" ")}`,
                            ),
                          ],
                        },
                      },
                      h,
                    ),
                  ),
                ]),
            ...(model.run?.printed == null
              ? []
              : [
                  h.p
                    .class("wb__run-result")
                    .attr("role", "status")
                    .children(`Run completed: ${model.run.printed}`),
                ]),
            ...(model.failure === null
              ? []
              : [h.p.class("wb-error").attr("role", "alert").children(model.failure)]),
            h.div.class("wb__page").children(
              model.pane === "source"
                ? [
                    CodeEditor.view(
                      {
                        model: model.source,
                        label: "Forma source",
                        showToolbar: false,
                        showInspector: false,
                        toParentMessage: (message) => Message.GotSourceMessage({ message }),
                        highlights:
                          model.inspector === null
                            ? []
                            : (model.analysis?.rows
                                .filter((row) => row.id === model.inspector)
                                .map((row) => ({
                                  from: row.start,
                                  to: row.end,
                                  kind: "inspected",
                                })) ?? []),
                        hover: ({ offset, document }) => {
                          if (
                            model.analysis === null ||
                            document.text !== model.analysis.document.source
                          )
                            return null;
                          const fact = hoverFact(model.analysis, offset);
                          return fact === null
                            ? null
                            : { from: fact.from, to: fact.to, content: hoverContent(fact, h) };
                        },
                      },
                      h,
                    ),
                    ...(model.sourceError === null
                      ? []
                      : [h.p.attr("role", "alert").class("wb-error").children(model.sourceError)]),
                  ]
                : [
                    mapViewContent(
                      `${model.id}-outline`,
                      Outliner.view(
                        model.outline,
                        {
                          ...policy,
                          label: "Program",
                          spellcheck: false,
                          decorations: decorations(model),
                          hover: ({ id, offset, text }) => {
                            const analysis = model.analysis;
                            const layout = analysis?.rows.find((layout) => layout.id === id);
                            if (analysis == null || layout == null || layout.text !== text)
                              return null;
                            const fact = hoverFact(analysis, sourceOffsetAtRow(layout, offset));
                            if (fact === null) return null;
                            const node = layout.nodes.find((node) => node.nodeId === fact.nodeId);
                            return {
                              from: node?.from ?? 0,
                              to: node?.to ?? text.length,
                              content: hoverContent(fact, outlineH),
                            };
                          },
                          // Placeholders stay while the next revision is analyzed: removing
                          // them re-renders the rows around the caret and drops its focus.
                          placeholders: (parentId) =>
                            parentId === null ? [] : (model.analysis?.slots[parentId] ?? []),
                          rowAccessory: (row) => {
                            if (
                              model.analysis?.rows.find((layout) => layout.id === row.id)?.text !==
                              row.text
                            )
                              return null;
                            const observed = model.analysis?.values[row.id];
                            const type = model.analysis?.types[row.id];
                            const requirements = model.analysis?.requirements[row.id] ?? [];
                            if (row.text.trimStart().startsWith(";")) return null;
                            return outlineH.button
                              .class("wb__value")
                              .attr("type", "button")
                              .on(
                                "click",
                                Message.Inspect({ id: row.id }) as unknown as Outliner.Message,
                              )
                              .attr("aria-label", `Inspect ${row.text}`)
                              .children(
                                ...(observed?.value == null
                                  ? []
                                  : [
                                      outlineH.span
                                        .class("wb__preview")
                                        .children(
                                          preview(observed.value) +
                                            (observed.count > 1 ? ` ×${observed.count}` : ""),
                                        ),
                                    ]),
                                ...(type === undefined
                                  ? [
                                      outlineH.small
                                        .class("wb__type")
                                        .children(
                                          observed?.value == null
                                            ? "Not evaluated"
                                            : "Type unavailable",
                                        ),
                                    ]
                                  : [outlineH.small.class("wb__type").children(type)]),
                                ...(requirements.length === 0
                                  ? []
                                  : [
                                      outlineH.small
                                        .class("wb__requirements")
                                        .children(`Requires ${requirements.join(", ")}`),
                                    ]),
                              );
                          },
                        },
                        outlineH,
                      ),
                      outlineMessage,
                    ),
                  ],
            ),
            ...(model.inspector === null
              ? []
              : [
                  h.aside
                    .class("wb__inspector")
                    .attr("aria-label", "Inspector")
                    .children(
                      h.h2.children("Inspector"),
                      h.button
                        .class("wb__close")
                        .attr("type", "button")
                        .on("click", Message.CloseInspector())
                        .children("Close"),
                      h.code.children(
                        model.analysis?.rows.find((row) => row.id === model.inspector)?.text ??
                          "Form",
                      ),
                      h.p.children(model.analysis?.types[model.inspector] ?? "Type unavailable"),
                      h.p.children(
                        `Requires: ${(model.analysis?.requirements[model.inspector] ?? []).join(", ") || "none"}`,
                      ),
                      h.p.children(
                        model.analysis?.values[model.inspector]?.failure ??
                          (model.analysis?.values[model.inspector]?.origin === "elaboration"
                            ? "Elaborated declaration"
                            : `${model.analysis?.values[model.inspector]?.count ?? 0} evaluations`),
                      ),
                      ...symbolDetails(model, h),
                      ValueTree.view(
                        {
                          model: model.valueTree,
                          nodes: model.valueNodes,
                          label: "Value",
                          toParentMessage: (message) => Message.GotValueMessage({ message }),
                        },
                        h,
                      ),
                    ),
                ]),
          ),
      )
  );
};
