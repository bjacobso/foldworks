import type { LucideIconData } from "@lucide/icons";
import {
  ArrowRight,
  Blocks,
  Bot,
  Braces,
  CheckCircle2,
  FileText,
  History,
  Keyboard,
  Layers3,
  ListChecks,
  ListFilter,
  ListTree,
  Network,
  PanelLeft,
  Table2,
  Workflow,
  FolderGit2,
  FileDiff,
  Sparkles,
  TextCursorInput,
} from "@lucide/icons";
import { render } from "@foldworks/generative-ui/core";
import { foldworksRegistry } from "@foldworks/generative-ui/foldworks";
import { Avatar, Badge, Card, Chart, Icon, Progress } from "@foldworks/ui";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import {
  editorRouter,
  agentRouter,
  codeEditorRouter,
  codebaseRouter,
  diffViewerRouter,
  dataTablePath,
  dataGridPath,
  formBuilderPath,
  outlinerRouter,
  pdfAnnotatorRouter,
  pdfViewerRouter,
  queryBuilderRouter,
  statechartRouter,
  uiKitRouter,
  workbenchRouter,
  workflowPath,
} from "../app/route";
import { Message } from "../app/message";
import { releaseSpec, releaseSpecPreview } from "../generative-ui/spec";
import { layers } from "../stack";
import { className, styles } from "./styles";

type Package = Readonly<{
  description: string;
  href: string;
  icon: LucideIconData;
}>;

const packages: Readonly<Record<string, Package>> = {
  ui: {
    description: "Semantic tokens, themes, and accessible components for product surfaces.",
    href: uiKitRouter(),
    icon: Blocks,
  },
  sidebar: {
    description: "Responsive application chrome with controlled navigation state.",
    href: "/",
    icon: PanelLeft,
  },
  keyboard: {
    description: "Typed scoped commands and platform-aware shortcuts with Effect UI lifecycles.",
    href: uiKitRouter(),
    icon: Keyboard,
  },
  history: {
    description: "Reusable undo, redo, and bounded document history for controlled models.",
    href: workflowPath("Vertical"),
    icon: History,
  },
  "text-intelligence": {
    description: "Hover, completion, highlighting, and diagnostics shared by text surfaces.",
    href: codeEditorRouter(),
    icon: TextCursorInput,
  },
  diagram: {
    description: "Compound graphs with cycles, notes, layered layout, and canvas interaction.",
    href: statechartRouter(),
    icon: Network,
  },
  pdf: {
    description: "PDF rendering, page geometry, and composable page surfaces.",
    href: pdfViewerRouter(),
    icon: FileText,
  },
  editor: {
    description: "Native rich-text editing, Markdown, and extensible document blocks.",
    href: editorRouter(),
    icon: FileText,
  },
  "code-editor": {
    description: "Code editing, syntax highlighting, and live diagnostics in a versioned document.",
    href: codeEditorRouter(),
    icon: Braces,
  },
  outliner: {
    description:
      "Keyboard-first outlines with natural indenting, folding, hoisting, and drag and drop.",
    href: outlinerRouter(),
    icon: ListTree,
  },
  "data-table": {
    description:
      "Resource-first CRUD tables with links, sorting, bulk selection, density, and pinned columns.",
    href: dataTablePath(),
    icon: Table2,
  },
  "data-grid": {
    description:
      "Pinned columns, virtualized rows, ordering, range selection, copy/paste, and editing.",
    href: dataGridPath(),
    icon: Table2,
  },
  "query-builder": {
    description: "Recursive conditions with validation and structured drag and drop.",
    href: queryBuilderRouter(),
    icon: ListFilter,
  },
  "form-builder": {
    description: "Multi-page, multi-actor forms with editable and runnable modes.",
    href: formBuilderPath("Handoff", "Editor"),
    icon: ListChecks,
  },
  workflow: {
    description: "Structured workflows with branches, layout, history, and inspectors.",
    href: workflowPath("Vertical"),
    icon: Workflow,
  },
  review: {
    description: "Compose local change requests with anchored threads and host-owned persistence.",
    href: diffViewerRouter(),
    icon: FileDiff,
  },
  "diff-viewer": {
    description: "Review-grade unified and split diffs with line selection, threads, and progress.",
    href: diffViewerRouter(),
    icon: FileDiff,
  },
  "pdf-viewer": {
    description: "Read PDF pages with navigation, zoom, and overlay hotspots.",
    href: pdfViewerRouter(),
    icon: FileText,
  },
  "pdf-annotator": {
    description: "Annotate and export real PDF documents.",
    href: pdfAnnotatorRouter(),
    icon: FileText,
  },
  agent: {
    description:
      "Composable chat UI with streaming conversations, tool states, approvals, cancellation, and retry.",
    href: agentRouter(),
    icon: Bot,
  },
  "generative-ui": {
    description: "Schema-checked agent interfaces rendered through a closed component catalog.",
    href: "#generative-ui",
    icon: Sparkles,
  },
  codebase: {
    description: "A live repository workbench for documentation, source, history, and Git diffs.",
    href: codebaseRouter(),
    icon: FolderGit2,
  },
};

const packageCount = layers.reduce((count, layer) => count + layer.packageIds.length, 0);

const link = <Message>(
  label: string,
  href: string,
  kind: "primary" | "secondary",
  h: Html.H<Message>,
): View.Content<Message> =>
  h.a
    .class(className(kind === "primary" ? styles.primaryLink : styles.secondaryLink))
    .attr("href", href)
    .children(label, Icon.view({ icon: ArrowRight, size: 15 }, h));

const person = <Message>(
  name: string,
  role: string,
  fallback: string,
  status: string,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div.class(className(styles.teamRow)).children(
    Avatar.view({ alt: name, fallback, size: "sm", sx: styles.teamAvatar }, h),
    h.span.class(className(styles.teamName)).children(name),
    h.span.class(className(styles.teamRole)).children(role),
    Badge.view(
      {
        label: status,
        tone: status === "Ready" ? "success" : "neutral",
        dot: true,
        sx: styles.teamStatus,
      },
      h,
    ),
  );

const componentPreview = <Message>(h: Html.H<Message>): View.Content<Message> =>
  h.div.class(className(styles.preview)).children(
    h.div
      .class(className(styles.previewHeader))
      .children(
        h.span.class(className(styles.previewTitle)).children("Release overview"),
        Badge.view({ label: "Live components", tone: "info", dot: true }, h),
      ),
    h.div.class(className(styles.previewGrid)).children(
      Card.view(
        {
          title: "Launch readiness",
          description: "Across product, legal, and operations",
          sx: styles.previewCard,
          children: [
            h.div.class(className(styles.metric)).children("82%"),
            Progress.view({ value: 82, ariaLabel: "Launch readiness" }, h),
            h.div
              .class(className(styles.metricMeta))
              .children(h.span("14 of 17 checks"), h.span("On track")),
          ],
        },
        h,
      ),
      Card.view(
        {
          title: "Owners",
          description: "Current handoff",
          sx: styles.previewCard,
          children: [
            h.div
              .class(className(styles.teamList))
              .children(
                person("Maya Chen", "Product", "MC", "Ready", h),
                person("Alex Morgan", "Legal", "AM", "Review", h),
                person("Inez Silva", "Operations", "IS", "Ready", h),
              ),
          ],
        },
        h,
      ),
      Card.view(
        {
          title: "Workflow volume",
          description: "Runs completed over the last seven days",
          sx: styles.chartCard,
          action: [Badge.view({ label: "+18%", tone: "success" }, h)],
          children: [
            Chart.view(
              {
                ariaLabel: "Workflow volume for the last seven days",
                values: [42, 65, 52, 79, 68, 83, 91],
              },
              h,
            ),
          ],
        },
        h,
      ),
    ),
  );

const sectionIntro = <Message>(
  label: string,
  title: string,
  description: string,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .class(className(styles.sectionIntro))
    .children(
      h.div.class(className(styles.sectionLabel)).children(label),
      h.h2.class(className(styles.sectionTitle)).children(title),
      h.p.class(className(styles.sectionDescription)).children(description),
    );

const stack = <Message>(h: Html.H<Message>): View.Content<Message> =>
  h.ol
    .class(className(styles.stack))
    .attr("aria-label", "The Foldworks stack, from top to bottom")
    .children(
      ...layers.map((layer) =>
        h.li
          .class(
            className(
              styles.stackLayer,
              layer.id === "Workbenches" && styles.stackLayerTop,
              layer.id === "Tokens" && styles.stackLayerBase,
            ),
          )
          .children(
            h.span.class(className(styles.stackIndex)).children(layer.index),
            h.div
              .class(className(styles.stackCopy))
              .children(
                h.h3.class(className(styles.stackName)).children(layer.title),
                h.p.class(className(styles.stackSummary)).children(layer.summary),
              ),
            h.div
              .class(className(styles.stackChips))
              .children(
                ...layer.examples.map((name) =>
                  h.span.class(className(styles.chip)).children(name),
                ),
              ),
          ),
      ),
    );

const packageCard = <Message>(
  id: string,
  item: Package,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.a
    .class(className(styles.packageCard))
    .attr("href", item.href)
    .attr("aria-label", `@foldworks/${id}: ${item.description}`)
    .children(
      h.span
        .class(className(styles.packageIcon))
        .children(Icon.view({ icon: item.icon, size: 17 }, h)),
      h.span
        .class(className(styles.packageName))
        .children(`@foldworks/${id}`, Icon.view({ icon: ArrowRight, size: 14 }, h)),
      h.p.class(className(styles.packageDescription)).children(item.description),
    );

const catalog = <Message>(h: Html.H<Message>): View.Content<Message> =>
  h.div.class(className(styles.catalog)).children(
    ...layers
      .filter((layer) => layer.packageIds.length > 0)
      .map((layer) =>
        h.div.class(className(styles.catalogGroup)).children(
          h.h3.class(className(styles.catalogHeading)).children(layer.title),
          h.div.class(className(styles.packageGrid)).children(
            ...layer.packageIds.flatMap((id) => {
              const item = packages[id];
              return item === undefined ? [] : [packageCard(id, item, h)];
            }),
          ),
        ),
      ),
  );

const principle = <Message>(
  icon: LucideIconData,
  title: string,
  description: string,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.article
    .class(className(styles.principle))
    .children(
      h.span.class(className(styles.packageIcon)).children(Icon.view({ icon, size: 17 }, h)),
      h.h3.class(className(styles.principleHeading)).children(title),
      h.p.class(className(styles.principleText)).children(description),
    );

const generativeUiDemo = (h: Html.H<Message>): View.Content<Message> =>
  h.div.class(className(styles.generativeDemo)).children(
    h.div
      .class(className(styles.generativeSource))
      .children(
        h.div
          .class(className(styles.generativePrompt))
          .children(
            h.span.class(className(styles.generativePromptLabel)).children("Agent request"),
            h.p
              .class(className(styles.generativePromptText))
              .children("Show release readiness, the owner checks, and safe next actions."),
          ),
        h.div
          .class(className(styles.generativeContract))
          .children(
            Badge.view({ label: "Effect Schema validated", tone: "success", dot: true }, h),
            h.span("10 components · 2 actions · no generated code"),
          ),
        h.pre
          .class(className(styles.generativeCode))
          .attr("tabindex", "0")
          .children(h.code(releaseSpecPreview)),
      ),
    h.div.class(className(styles.generativeResult)).children(
      h.div
        .class(className(styles.generativeResultHeader))
        .children(
          h.span("Rendered result"),
          Badge.view({ label: "Same MCP contract", tone: "info" }, h),
        ),
      h.div.class(className(styles.generativeCanvas)).children(
        render(
          {
            spec: releaseSpec,
            registry: foldworksRegistry<Message>(),
            toMessage: (intent) => Message.GotGenerativeUiAction({ intent }),
          },
          h,
        ),
      ),
    ),
  );

export const view = (h: Html.H<Message>): View.Content<Message> =>
  h.div
    .class(className(styles.viewport))
    .attr("data-home-page", "true")
    .children(
      h.div.class(className(styles.content)).children(
        h.section
          .class(className(styles.hero))
          .attr("aria-label", "Foldworks overview")
          .children(
            h.div
              .class(className(styles.heroCopy))
              .children(
                h.div
                  .class(className(styles.eyebrow))
                  .children(
                    Icon.view({ icon: Layers3, size: 15 }, h),
                    "A standard library for Effect UI interfaces",
                  ),
                h.h2
                  .class(className(styles.title))
                  .children("The UI standard library, from tokens to workbenches."),
                h.p
                  .class(className(styles.lead))
                  .children(
                    "Foldworks is a higher-order shadcn. It starts with the buttons, dialogs, and theme tokens you expect, then keeps going: grids, editors, outliners, diagrams, diff review, PDF annotation, and agent surfaces. Every layer shares one token contract, one state model, and the same accessibility bar.",
                  ),
                h.div
                  .class(className(styles.actions))
                  .children(
                    link("Read the documentation", "/docs", "primary", h),
                    link("Explore the UI system", uiKitRouter(), "secondary", h),
                    link("Open the Workers workbench", workbenchRouter(), "secondary", h),
                    link("Try the agent playground", agentRouter(), "secondary", h),
                    link("View on GitHub", "https://github.com/bjacobso/foldworks", "secondary", h),
                  ),
                h.div
                  .class(className(styles.heroMeta))
                  .children(
                    h.span
                      .class(className(styles.metaItem))
                      .children(
                        Icon.view({ icon: Layers3, size: 14 }, h),
                        `${packageCount} packages, ${layers.length} layers`,
                      ),
                    h.span
                      .class(className(styles.metaItem))
                      .children(
                        Icon.view({ icon: Braces, size: 14 }, h),
                        "Controlled state throughout",
                      ),
                    h.span
                      .class(className(styles.metaItem))
                      .children(
                        Icon.view({ icon: CheckCircle2, size: 14 }, h),
                        "Accessible by default",
                      ),
                  ),
              ),
            componentPreview(h),
          ),

        h.section
          .class(className(styles.section))
          .attr("aria-labelledby", "stack-title")
          .children(
            h.div
              .class(className(styles.sectionIntro))
              .children(
                h.div.class(className(styles.sectionLabel)).children("Top to bottom"),
                h.h2
                  .class(className(styles.sectionTitle))
                  .id("stack-title")
                  .children("Component kits stop at the button. Foldworks keeps going."),
                h.p
                  .class(className(styles.sectionDescription))
                  .children(
                    "Component kits give you the bottom of the stack and leave the hard parts to you. Foldworks covers the whole stack, and each layer is built only from the layers beneath it, so your theme and your state model reach the data grid as surely as they reach the button.",
                  ),
              ),
            stack(h),
          ),

        h.section
          .class(className(styles.section))
          .id("generative-ui")
          .attr("aria-labelledby", "generative-ui-title")
          .children(
            h.div
              .class(className(styles.sectionIntro))
              .children(
                h.div.class(className(styles.sectionLabel)).children("Generative UI"),
                h.h2
                  .class(className(styles.sectionTitle))
                  .id("generative-ui-title")
                  .children("Agents choose from the library. Your application keeps control."),
                h.p
                  .class(className(styles.sectionDescription))
                  .children(
                    "Because every layer has a typed contract, an agent can compose them too. The model returns JSON, not markup or event code. Effect Schema validates it, Effect UI renders registered components, and interactions return typed intents to the host.",
                  ),
              ),
            generativeUiDemo(h),
          ),

        h.section
          .class(className(styles.section))
          .attr("aria-labelledby", "packages-title")
          .children(
            h.div
              .class(className(styles.sectionIntro))
              .children(
                h.div.class(className(styles.sectionLabel)).children("The library"),
                h.h2
                  .class(className(styles.sectionTitle))
                  .id("packages-title")
                  .children("Take one layer, or the whole stack."),
                h.p
                  .class(className(styles.sectionDescription))
                  .children(
                    "Every package installs on its own and follows the same state, accessibility, styling, and composition rules. Each one links to a live example.",
                  ),
              ),
            catalog(h),
          ),

        h.section
          .class(className(styles.section))
          .attr("aria-label", "One contract at every layer")
          .children(
            sectionIntro(
              "One contract at every layer",
              "Higher-order, without losing control.",
              "The shadcn bargain still holds: you own the theme and the state, and the library supplies the hard behavior. Foldworks applies that bargain to whole applications.",
              h,
            ),
            h.div
              .class(className(styles.principles))
              .children(
                principle(
                  Braces,
                  "Your state, every time",
                  "Every primitive is an Effect UI model, message, and update. A data grid is as controlled, testable, and replayable as a checkbox.",
                  h,
                ),
                principle(
                  Layers3,
                  "Your tokens, every surface",
                  "Semantic CSS variables and StyleX reach every layer. Switch from Shadcn to Polaris and the diff viewer, outliner, and PDF annotator change with the buttons.",
                  h,
                ),
                principle(
                  CheckCircle2,
                  "The details included",
                  "Keyboard commands, focus management, undo history, validation, and responsive behavior ship with each primitive.",
                  h,
                ),
              ),
          ),
      ),
    );
