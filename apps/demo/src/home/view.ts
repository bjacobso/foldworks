import type { LucideIconData } from "@lucide/icons";
import {
  ArrowRight,
  Blocks,
  Bot,
  Braces,
  CheckCircle2,
  FileText,
  History,
  Layers3,
  ListChecks,
  ListFilter,
  Network,
  PanelLeft,
  Table2,
  Workflow,
  FolderGit2,
  FileDiff,
  Sparkles,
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
import { className, styles } from "./styles";

type Package = Readonly<{
  name: string;
  category: "Foundation" | "Application primitive";
  description: string;
  href: string;
  icon: LucideIconData;
}>;

const packages: ReadonlyArray<Package> = [
  {
    name: "@foldworks/keyboard",
    category: "Foundation",
    description: "Typed scoped commands and platform-aware shortcuts with Foldkit lifecycles.",
    href: uiKitRouter(),
    icon: Blocks,
  },
  {
    name: "@foldworks/editor",
    category: "Application primitive",
    description: "Native rich-text editing, Markdown, and extensible document blocks.",
    href: editorRouter(),
    icon: FileText,
  },
  {
    name: "@foldworks/ui",
    category: "Foundation",
    description: "Themeable, accessible interface components for product surfaces.",
    href: uiKitRouter(),
    icon: Blocks,
  },
  {
    name: "@foldworks/sidebar",
    category: "Foundation",
    description: "Responsive application chrome with controlled navigation state.",
    href: "/",
    icon: PanelLeft,
  },
  {
    name: "@foldworks/agent",
    category: "Application primitive",
    description:
      "Composable chat UI with streaming conversations, tool states, approvals, cancellation, and retry.",
    href: agentRouter(),
    icon: Bot,
  },
  {
    name: "@foldworks/code-editor",
    category: "Application primitive",
    description: "Code editing, syntax highlighting, and live diagnostics in a versioned document.",
    href: codeEditorRouter(),
    icon: Braces,
  },
  {
    name: "@foldworks/codebase",
    category: "Application primitive",
    description: "A live repository workbench for documentation, source, history, and Git diffs.",
    href: codebaseRouter(),
    icon: FolderGit2,
  },
  {
    name: "@foldworks/diff-viewer",
    category: "Application primitive",
    description: "Review-grade unified and split diffs with line selection, threads, and progress.",
    href: diffViewerRouter(),
    icon: FileDiff,
  },
  {
    name: "@foldworks/data-table",
    category: "Application primitive",
    description:
      "Resource-first CRUD tables with links, sorting, bulk selection, density, and pinned columns.",
    href: dataTablePath(),
    icon: Table2,
  },
  {
    name: "@foldworks/data-grid",
    category: "Application primitive",
    description:
      "Pinned columns, virtualized rows, ordering, range selection, copy/paste, and editing.",
    href: dataGridPath(),
    icon: Table2,
  },
  {
    name: "@foldworks/query-builder",
    category: "Application primitive",
    description: "Recursive conditions with validation and structured drag and drop.",
    href: queryBuilderRouter(),
    icon: ListFilter,
  },
  {
    name: "@foldworks/form-builder",
    category: "Application primitive",
    description: "Multi-page, multi-actor forms with editable and runnable modes.",
    href: formBuilderPath("Handoff", "Editor"),
    icon: ListChecks,
  },
  {
    name: "@foldworks/diagram",
    category: "Foundation",
    description: "Compound graphs with cycles, notes, layered layout, and canvas interaction.",
    href: statechartRouter(),
    icon: Network,
  },
  {
    name: "@foldworks/workflow",
    category: "Application primitive",
    description: "Structured workflows with branches, layout, history, and inspectors.",
    href: workflowPath("Vertical"),
    icon: Workflow,
  },
  {
    name: "@foldworks/pdf",
    category: "Foundation",
    description: "PDF rendering, page geometry, and composable page surfaces.",
    href: pdfViewerRouter(),
    icon: FileText,
  },
  {
    name: "@foldworks/pdf-annotator",
    category: "Application primitive",
    description: "Annotate and export real PDF documents.",
    href: pdfAnnotatorRouter(),
    icon: FileText,
  },
  {
    name: "@foldworks/pdf-viewer",
    category: "Application primitive",
    description: "Read PDF pages with navigation, zoom, and overlay hotspots.",
    href: pdfViewerRouter(),
    icon: FileText,
  },
  {
    name: "@foldworks/history",
    category: "Foundation",
    description: "Reusable undo, redo, and bounded document history for controlled models.",
    href: workflowPath("Vertical"),
    icon: History,
  },
  {
    name: "@foldworks/generative-ui",
    category: "Application primitive",
    description: "Schema-checked agent interfaces rendered through a closed component catalog.",
    href: "#generative-ui",
    icon: Sparkles,
  },
];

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

const comparison = <Message>(h: Html.H<Message>): View.Content<Message> =>
  h.div
    .class(className(styles.comparison))
    .children(
      h.article
        .class(className(styles.comparisonColumn))
        .children(
          h.h3
            .class(className(styles.comparisonHeading))
            .children(Icon.view({ icon: Blocks, size: 18 }, h), "UI components"),
          h.p
            .class(className(styles.comparisonText))
            .children(
              "Focused building blocks that own presentation and a small interaction contract. Compose them to create a consistent interface.",
            ),
          h.div
            .class(className(styles.chips))
            .children(
              ...["Button", "Dialog", "Select", "Table", "Tooltip"].map((name) =>
                h.span.class(className(styles.chip)).children(name),
              ),
            ),
        ),
      h.article
        .class(className(styles.comparisonColumn, styles.comparisonApplication))
        .children(
          h.h3
            .class(className(styles.comparisonHeading))
            .children(Icon.view({ icon: Layers3, size: 18 }, h), "Application primitives"),
          h.p
            .class(className(styles.comparisonText))
            .children(
              "Complete product capabilities with domain models, messages, updates, accessibility, and composition points—not just a styled surface.",
            ),
          h.div
            .class(className(styles.chips))
            .children(
              ...[
                "DataTable",
                "DataGrid",
                "QueryBuilder",
                "FormBuilder",
                "Workflow",
                "PdfAnnotator",
                "PdfViewer",
              ].map((name) => h.span.class(className(styles.chip)).children(name)),
            ),
        ),
    );

const packageCard = <Message>(item: Package, h: Html.H<Message>): View.Content<Message> =>
  h.a
    .class(className(styles.packageCard))
    .attr("href", item.href)
    .attr("aria-label", `${item.name}: ${item.description}`)
    .children(
      h.span
        .class(className(styles.packageIcon))
        .children(Icon.view({ icon: item.icon, size: 17 }, h)),
      h.span.class(className(styles.packageCategory)).children(item.category),
      h.span
        .class(className(styles.packageName))
        .children(item.name, Icon.view({ icon: ArrowRight, size: 14 }, h)),
      h.p.class(className(styles.packageDescription)).children(item.description),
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
                  .children(Icon.view({ icon: Blocks, size: 15 }, h), "Foldkit + StyleX"),
                h.h2
                  .class(className(styles.title))
                  .children("Application primitives for ambitious teams."),
                h.p
                  .class(className(styles.lead))
                  .children(
                    "Foldworks is a collection of polished, controlled building blocks for ambitious web applications—from interface components to complete editors and structured workflows.",
                  ),
                h.div
                  .class(className(styles.actions))
                  .children(
                    link("Open the Workers workbench", workbenchRouter(), "primary", h),
                    link("Try the agent playground", agentRouter(), "secondary", h),
                    link("Explore the UI system", uiKitRouter(), "secondary", h),
                    link("View on GitHub", "https://github.com/bjacobso/foldworks", "secondary", h),
                  ),
                h.div
                  .class(className(styles.heroMeta))
                  .children(
                    h.span
                      .class(className(styles.metaItem))
                      .children(
                        Icon.view({ icon: CheckCircle2, size: 14 }, h),
                        "Accessible by default",
                      ),
                    h.span
                      .class(className(styles.metaItem))
                      .children(Icon.view({ icon: Braces, size: 14 }, h), "Controlled state"),
                    h.span
                      .class(className(styles.metaItem))
                      .children(
                        Icon.view({ icon: Layers3, size: 14 }, h),
                        "Themeable CSS variables",
                      ),
                  ),
              ),
            componentPreview(h),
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
                  .children("Agents choose from a catalog. Your application keeps control."),
                h.p
                  .class(className(styles.sectionDescription))
                  .children(
                    "The model returns JSON—not markup or event code. Effect Schema validates the contract, Foldkit renders registered components, and interactions return typed intents to the host.",
                  ),
              ),
            generativeUiDemo(h),
          ),

        h.section
          .class(className(styles.section))
          .attr("aria-labelledby", "primitives-title")
          .children(
            h.div
              .class(className(styles.sectionIntro))
              .children(
                h.div.class(className(styles.sectionLabel)).children("A useful boundary"),
                h.h2
                  .class(className(styles.sectionTitle))
                  .id("primitives-title")
                  .children("Components compose the interface. Primitives run the application."),
                h.p
                  .class(className(styles.sectionDescription))
                  .children(
                    "Foldworks keeps low-level UI flexible while packaging the difficult behavior that every serious product eventually has to build.",
                  ),
              ),
            comparison(h),
          ),

        h.section
          .class(className(styles.section))
          .attr("aria-labelledby", "packages-title")
          .children(
            h.div
              .class(className(styles.sectionIntro))
              .children(
                h.div.class(className(styles.sectionLabel)).children("The collection"),
                h.h2
                  .class(className(styles.sectionTitle))
                  .id("packages-title")
                  .children("Start small. Compose upward."),
                h.p
                  .class(className(styles.sectionDescription))
                  .children(
                    "Each package stands on its own and shares the same state, accessibility, styling, and composition philosophy.",
                  ),
              ),
            h.div
              .class(className(styles.packageGrid))
              .children(...packages.map((item) => packageCard(item, h))),
          ),

        h.section
          .class(className(styles.section))
          .attr("aria-label", "Built from first principles")
          .children(
            sectionIntro(
              "Built from first principles",
              "Predictable behavior without giving up design control.",
              "Foldworks separates state, behavior, and styling so the same primitives can fit your product instead of dictating it.",
              h,
            ),
            h.div
              .class(className(styles.principles))
              .children(
                principle(
                  Braces,
                  "Foldkit behavior",
                  "Models and messages make every state transition explicit, testable, and controlled by the host application.",
                  h,
                ),
                principle(
                  Layers3,
                  "StyleX styling",
                  "Static styles and semantic CSS variables provide strong defaults with shadcn-like theme portability.",
                  h,
                ),
                principle(
                  CheckCircle2,
                  "Product-ready details",
                  "Keyboard interaction, focus management, validation, history, and responsive behavior ship together.",
                  h,
                ),
              ),
          ),
      ),
    );
