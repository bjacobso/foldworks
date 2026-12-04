import { Match } from "effect";
import { Component, Mount, View } from "effect/ui";
import type { Html } from "effect/ui/html";
import * as stylex from "@stylexjs/stylex";

import {
  Blocks,
  Bot,
  Braces,
  FileSearch,
  FileText,
  FolderGit2,
  FileDiff,
  House,
  ListFilter,
  ListChecks,
  Monitor,
  Moon,
  Network,
  Palette,
  Sun,
  Table2,
  Workflow as WorkflowIcon,
} from "@lucide/icons";
import { Badge, Icon, Select, Toolbar } from "@foldworks/ui";
import { PdfAnnotator } from "@foldworks/pdf-annotator";
import { ArticleEditor } from "../editor/demo";
import { Sidebar } from "@foldworks/sidebar";

import { view as agentView } from "../agent/view";
import { view as codeEditorView } from "../code-editor/view";
import { view as codebaseView } from "../codebase/view";
import { view as diffViewerView } from "../diff-viewer/view";
import { view as workbenchView } from "../workbench/view";
import { contacts } from "../data-table/contacts";
import { view as dataTableView } from "../data-table/view";
import { view as dataGridView } from "../data-grid/demo";
import { countRows, coverageRows } from "../data-grid/coverage-rows";
import { people } from "../data-grid/rows";
import { view as formEditorView } from "../form-builder/view";
import { view as homeView } from "../home/view";
import { view as pdfViewerView } from "../pdf-viewer/view";
import { view as queryBuilderView } from "../query-builder/view";
import { statechartSummary, view as statechartView } from "../statechart/view";
import { view as uiKitView } from "../ui-kit/view";
import { allNodes } from "../workflow/graph";
import {
  editorRouter,
  agentRouter,
  dataTablePath,
  dataGridPath,
  codeEditorRouter,
  codebaseRouter,
  diffViewerRouter,
  workbenchRouter,
  demoFromRoute,
  formBuilderPath,
  homeRouter,
  pdfAnnotatorRouter,
  pdfViewerRouter,
  queryBuilderRouter,
  statechartRouter,
  uiKitRouter,
  workflowPath,
  type Demo,
} from "./route";
import { className, styles } from "../workflow/styles";
import { view as workflowEditorView } from "../workflow/view";
import { Message } from "./message";
import type { Model } from "./model";

const mapHandler = <A, B>(handler: View.Handler<A, any>, f: (a: A) => B): View.Handler<B, any> =>
  typeof handler === "function"
    ? (payload: unknown) => {
        const result = (handler as (payload: unknown) => A | undefined)(payload);
        return result === undefined ? undefined : f(result);
      }
    : f(handler);

const mapNode = <A, B>(node: View.Node<A>, f: (a: A) => B): View.Node<B> => {
  if (node._tag === "Child") {
    return {
      ...node,
      onEmit: (event: unknown) => {
        const result = node.onEmit(event);
        return result === undefined ? undefined : f(result);
      },
    } as unknown as View.Node<B>;
  }
  if (node._tag !== "Element") return node as unknown as View.Node<B>;
  const handlers: Record<string, View.Handler<B, any>> = {};
  for (const [event, handler] of Object.entries(node.handlers)) {
    handlers[event] = mapHandler(handler, f);
  }
  const owned = node.owned?.map((layer) => {
    const layerHandlers: Record<string, View.Handler<B, any>> = {};
    for (const [event, handler] of Object.entries(layer.handlers)) {
      layerHandlers[event] = mapHandler(handler, f);
    }
    return { ...layer, handlers: layerHandlers };
  });
  return {
    ...node,
    handlers,
    mount:
      node.mount === undefined
        ? undefined
        : Mount.map(node.mount, (value): B | Component.Noop =>
            Component.isNoop(value) ? Component.noop : f(value as A),
          ),
    owned,
    children: node.children.map((child) => mapNode(child, f)),
  };
};

const submodel = <ChildModel, ChildMessage>(
  slotId: string,
  model: ChildModel,
  render: (model: ChildModel, h: Html.H<ChildMessage>) => View.Content<ChildMessage>,
  toParentMessage: (message: ChildMessage) => Message,
  h: Html.H<Message>,
): View.Content<Message> => {
  const mapped = mapNode(
    View.toNode(render(model, h as unknown as Html.H<ChildMessage>)),
    toParentMessage,
  );
  return mapped._tag === "Element" && mapped.elementKey === undefined
    ? { ...mapped, elementKey: slotId }
    : mapped;
};

const submodelWithInputs = <ChildModel, ChildInputs, ChildMessage>(
  slotId: string,
  model: ChildModel,
  inputs: ChildInputs,
  render: (
    model: ChildModel,
    inputs: ChildInputs,
    h: Html.H<ChildMessage>,
  ) => View.Content<ChildMessage>,
  toParentMessage: (message: ChildMessage) => Message,
  h: Html.H<Message>,
): View.Content<Message> => {
  const mapped = mapNode(
    View.toNode(render(model, inputs, h as unknown as Html.H<ChildMessage>)),
    toParentMessage,
  );
  return mapped._tag === "Element" && mapped.elementKey === undefined
    ? { ...mapped, elementKey: slotId }
    : mapped;
};

const compact = "@media (max-width: 640px)";

const toolbarStyles = stylex.create({
  root: {
    flexWrap: { default: "nowrap", [compact]: "wrap" },
    rowGap: "8px",
  },
  copy: {
    flexBasis: "auto",
    flexGrow: { default: 0, [compact]: 1 },
    flexShrink: 1,
  },
  actions: {
    marginLeft: "auto",
  },
  title: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  description: {
    display: { default: "block", [compact]: "none" },
  },
  badge: {
    display: { default: "inline-flex", [compact]: "none" },
  },
});

const toolbarSelectStyles = stylex.create({
  root: {
    alignItems: "center",
    display: "inline-flex",
    flexShrink: 0,
    position: "relative",
  },
  icon: {
    color: "var(--muted-foreground)",
    left: { default: "10px", [compact]: "50%" },
    pointerEvents: "none",
    position: "absolute",
    top: "50%",
    transform: { default: "translateY(-50%)", [compact]: "translate(-50%, -50%)" },
  },
  select: {
    appearance: { default: null, [compact]: "none" },
    color: { default: null, [compact]: "transparent" },
    minHeight: { default: null, [compact]: "36px" },
    paddingLeft: { default: "32px", [compact]: 0 },
    paddingRight: { default: null, [compact]: 0 },
  },
  theme: { width: { default: "190px", [compact]: "36px" } },
  appearance: { width: { default: "118px", [compact]: "36px" } },
});

const appearanceIcon = (preference: Model["themePreference"]): Icon.IconData =>
  preference === "Light" ? Sun : preference === "Dark" ? Moon : Monitor;

/** A native select with a leading icon that collapses to an icon button on phones. */
const iconSelect = (
  icon: Icon.IconData,
  width: stylex.StyleXStyles,
  config: Select.ControlConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.span.class(className(toolbarSelectStyles.root)).children(
    h.span
      .class(className(toolbarSelectStyles.icon))
      .attr("aria-hidden", "true")
      .children(Icon.view({ icon, size: 15 }, h)),
    Select.control(
      {
        ...config,
        sx: toolbarSelectStyles.select,
        slotProps: { root: { sx: width } },
      },
      h,
    ),
  );

const toolbarBadge = (
  config: Badge.ViewConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => Badge.view({ ...config, sx: toolbarStyles.badge }, h);

const activeAnnouncement = (model: Model): string => {
  const demo = demoFromRoute(model.route);
  return demo === "Workflow"
    ? model.workflowEditor.announcement
    : demo === "Statechart"
      ? model.statechart.announcement
      : demo === "FormBuilder"
        ? model.formEditor.announcement
        : demo === "QueryBuilder"
          ? model.queryBuilderDemo.announcement
          : demo === "PdfAnnotator"
            ? model.pdfAnnotator.announcement
            : demo === "PdfViewer"
              ? ""
              : demo === "UiKit"
                ? model.uiKit.announcement
                : demo === "Agent"
                  ? ""
                  : demo === "DataTable"
                    ? model.dataTableDemo.announcement
                    : model.announcement;
};

const navigationGroups = (model: Model): ReadonlyArray<Sidebar.NavigationGroup> => {
  const demo = demoFromRoute(model.route);
  return [
    {
      id: "overview",
      label: "Overview",
      items: [
        {
          id: "home",
          label: "Home",
          href: homeRouter(),
          icon: House,
          isActive: demo === "Home",
        },
      ],
    },
    {
      id: "reference-applications",
      label: "Reference applications",
      items: [
        {
          id: "agent",
          label: "Agent playground",
          href: agentRouter(),
          icon: Bot,
          isActive: demo === "Agent",
        },
        {
          id: "codebase",
          label: "Codebase workbench",
          href: codebaseRouter(),
          icon: FolderGit2,
          isActive: demo === "Codebase",
        },
        {
          id: "diff-viewer",
          label: "Diff review",
          href: diffViewerRouter(),
          icon: FileDiff,
          isActive: demo === "DiffViewer",
        },
        {
          id: "workbench",
          label: "Workers workbench",
          href: workbenchRouter(),
          icon: Table2,
          isActive: demo === "Workbench",
        },
      ],
    },
    {
      id: "foundation",
      label: "Foundation",
      items: [
        {
          id: "ui",
          label: "@foldworks/ui",
          href: uiKitRouter(),
          icon: Blocks,
          isActive: demo === "UiKit",
        },
      ],
    },
    {
      id: "application-primitives",
      label: "Application primitives",
      items: [
        {
          id: "editor",
          label: "Document editor",
          href: editorRouter(),
          icon: FileText,
          isActive: demo === "Editor",
        },
        {
          id: "code-editor",
          label: "Code editor",
          href: codeEditorRouter(),
          icon: Braces,
          isActive: demo === "CodeEditor",
        },
        {
          id: "data-table",
          label: "Data table",
          href: dataTablePath(),
          icon: Table2,
          isActive: demo === "DataTable",
        },
        {
          id: "data-grid",
          label: "Data grid",
          href: dataGridPath(),
          icon: Table2,
          isActive: demo === "DataGrid",
        },
        {
          id: "query-builder",
          label: "Query builder",
          href: queryBuilderRouter(),
          icon: ListFilter,
          isActive: demo === "QueryBuilder",
        },
        {
          id: "form-builder",
          label: "Form builder",
          href: formBuilderPath(model.formEditor.exampleId, model.formEditor.mode),
          icon: ListChecks,
          isActive: demo === "FormBuilder",
        },
        {
          id: "workflow",
          label: "Workflow builder",
          href: workflowPath(model.workflowEditor.workflow.orientation),
          icon: WorkflowIcon,
          isActive: demo === "Workflow",
        },
        {
          id: "statechart",
          label: "Statechart editor",
          href: statechartRouter(),
          icon: Network,
          isActive: demo === "Statechart",
        },
        {
          id: "pdf-annotator",
          label: "PDF annotator",
          href: pdfAnnotatorRouter(),
          icon: FileText,
          isActive: demo === "PdfAnnotator",
        },
        {
          id: "pdf-viewer",
          label: "PDF viewer",
          href: pdfViewerRouter(),
          icon: FileSearch,
          isActive: demo === "PdfViewer",
        },
      ],
    },
  ];
};

const childRegion = (
  model: Model,
  region: "Palette" | "Toolbar" | "Content" | "Overlay",
  h: Html.H<Message>,
): View.Input<Message> => {
  const demo = demoFromRoute(model.route);
  if (demo === "Workflow") {
    return submodelWithInputs(
      `workflow-${region.toLowerCase()}`,
      model.workflowEditor,
      { region },
      workflowEditorView,
      (message) => Message.GotWorkflowEditorMessage({ message }),
      h,
    );
  }
  if (demo === "Statechart") {
    return region === "Overlay"
      ? null
      : submodelWithInputs(
          `statechart-${region.toLowerCase()}`,
          model.statechart,
          { region },
          statechartView,
          (message) => Message.GotStatechartMessage({ message }),
          h,
        );
  }
  if (demo === "FormBuilder") {
    return submodelWithInputs(
      `form-${region.toLowerCase()}`,
      model.formEditor,
      { region },
      formEditorView,
      (message) => Message.GotFormEditorMessage({ message }),
      h,
    );
  }
  return null;
};

const persistenceBadge = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  model.persistenceStatus === "Saved"
    ? Badge.view({ label: "Saved locally", tone: "success", dot: true }, h)
    : model.persistenceStatus === "Saving"
      ? Badge.view({ label: "Saving", dot: true }, h)
      : Badge.view({ label: "Save failed", tone: "danger", dot: true }, h);

const toolbar = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const demo = demoFromRoute(model.route);
  const title =
    demo === "Editor"
      ? "Document editor"
      : demo === "Agent"
        ? "Interactive agent"
        : demo === "CodeEditor"
          ? "Code editor"
          : demo === "Codebase"
            ? "Codebase workbench"
            : demo === "DiffViewer"
              ? "Code review"
              : demo === "Workbench"
                ? "Workers workbench"
                : demo === "Workflow"
                  ? "Candidate workflow"
                  : demo === "Statechart"
                    ? "Statechart"
                    : demo === "DataTable"
                      ? "People"
                      : demo === "DataGrid"
                        ? model.dataGridDemo.example === "Coverage"
                          ? "Coverage matrix"
                          : "Headcount worksheet"
                        : demo === "FormBuilder"
                          ? model.formEditor.document.title
                          : demo === "QueryBuilder"
                            ? "Employee query"
                            : demo === "PdfAnnotator"
                              ? "PDF annotator"
                              : demo === "PdfViewer"
                                ? "Onboarding packet review"
                                : demo === "Home"
                                  ? "Foldworks"
                                  : "@foldworks/ui";
  const description =
    demo === "Editor"
      ? "Native Effect UI editing · Markdown · Custom blocks"
      : demo === "Agent"
        ? "Streaming · tool calls · human approval"
        : demo === "CodeEditor"
          ? "Configuration · Scripts · Syntax highlighting"
          : demo === "Codebase"
            ? "Living documentation · source · history · Git diffs"
            : demo === "DiffViewer"
              ? "Split and unified diffs · line comments · review progress"
              : demo === "Workbench"
                ? "Inspect · Explain · Preview · Apply · History"
                : demo === "Workflow"
                  ? `${allNodes(model.workflowEditor.document).length} nodes · structured auto-layout`
                  : demo === "Statechart"
                    ? statechartSummary(model.statechart)
                    : demo === "DataTable"
                      ? `${contacts.length} people · resource-first CRUD table`
                      : demo === "DataGrid"
                        ? model.dataGridDemo.example === "Coverage"
                          ? `${countRows(coverageRows).toLocaleString("en-US")} rows · row groups · gap highlighting`
                          : `${people.length} rows · cell editing · spreadsheet controls`
                        : demo === "FormBuilder"
                          ? `${model.formEditor.document.sections.length} sections · ${model.formEditor.document.actors.length} actors`
                          : demo === "QueryBuilder"
                            ? "Configured attributes · recursive groups · live validation"
                            : demo === "PdfAnnotator"
                              ? `${model.pdfAnnotator.annotations.length} annotations · drag, resize, and export`
                              : demo === "PdfViewer"
                                ? "Read-only pages · overlay hotspots · crop boxes and rotation"
                                : demo === "Home"
                                  ? "Polished application primitives for Effect UI and StyleX"
                                  : "61 application primitives · Effect UI behavior · StyleX";
  return Toolbar.view(
    {
      title,
      description,
      sx: toolbarStyles.root,
      slotProps: {
        copy: { sx: toolbarStyles.copy },
        actions: { sx: toolbarStyles.actions },
        title: { sx: toolbarStyles.title },
        description: { sx: toolbarStyles.description },
      },
      actions: [
        ...(demo === "Editor"
          ? [toolbarBadge({ label: "Native editor preview", dot: true }, h)]
          : demo === "Agent"
            ? [toolbarBadge({ label: "Simulated", tone: "info", dot: true }, h)]
            : demo === "Workflow" || demo === "FormBuilder"
              ? [persistenceBadge(model, h), childRegion(model, "Toolbar", h)]
              : demo === "Statechart"
                ? [childRegion(model, "Toolbar", h)]
                : demo === "CodeEditor"
                  ? [toolbarBadge({ label: "Live diagnostics", tone: "info", dot: true }, h)]
                  : demo === "Codebase"
                    ? [toolbarBadge({ label: "Read-only fixture", tone: "info", dot: true }, h)]
                    : demo === "DiffViewer"
                      ? [
                          toolbarBadge(
                            { label: "Interactive prototype", tone: "info", dot: true },
                            h,
                          ),
                        ]
                      : demo === "Workbench"
                        ? [toolbarBadge({ label: "Reference workspace", dot: true }, h)]
                        : demo === "DataTable"
                          ? [
                              toolbarBadge(
                                {
                                  label: "Semantic table + controlled data",
                                  tone: "info",
                                  dot: true,
                                },
                                h,
                              ),
                            ]
                          : demo === "DataGrid"
                            ? [
                                toolbarBadge(
                                  {
                                    label:
                                      model.dataGridDemo.example === "Coverage"
                                        ? "Virtualized row groups"
                                        : "Excel-like grid",
                                    tone: "info",
                                    dot: true,
                                  },
                                  h,
                                ),
                              ]
                            : demo === "QueryBuilder"
                              ? [
                                  toolbarBadge(
                                    { label: "Validates as you edit", tone: "success", dot: true },
                                    h,
                                  ),
                                ]
                              : demo === "PdfAnnotator"
                                ? [
                                    toolbarBadge(
                                      {
                                        label: "Effect UI drag + PDF export",
                                        tone: "info",
                                        dot: true,
                                      },
                                      h,
                                    ),
                                  ]
                                : demo === "PdfViewer"
                                  ? [
                                      toolbarBadge(
                                        { label: "Read-only viewer", tone: "info", dot: true },
                                        h,
                                      ),
                                    ]
                                  : demo === "Home"
                                    ? []
                                    : [
                                        toolbarBadge(
                                          { label: "61 primitives", tone: "info", dot: true },
                                          h,
                                        ),
                                        toolbarBadge({ label: "StyleX + Effect UI" }, h),
                                      ]),
        iconSelect(
          Palette,
          toolbarSelectStyles.theme,
          {
            value: model.themeName,
            ariaLabel: "Theme",
            onChange: (name) =>
              Message.SelectedThemeName({
                name: name as Model["themeName"],
              }),
            options: [
              { value: "Shadcn", label: "shadcn/ui" },
              { value: "Blueprint", label: "Palantir Blueprint" },
              { value: "Office", label: "Microsoft Office" },
              { value: "Fluent2", label: "Microsoft Fluent 2" },
              { value: "Google", label: "Google" },
              { value: "Apple", label: "Apple" },
              { value: "Polaris", label: "Shopify Polaris 2" },
            ],
          },
          h,
        ),
        iconSelect(
          appearanceIcon(model.themePreference),
          toolbarSelectStyles.appearance,
          {
            value: model.themePreference,
            ariaLabel: "Appearance",
            onChange: (preference) =>
              Message.SelectedThemePreference({
                preference: preference as Model["themePreference"],
              }),
            options: [
              { value: "System", label: "System" },
              { value: "Light", label: "Light" },
              { value: "Dark", label: "Dark" },
            ],
          },
          h,
        ),
      ],
    },
    h,
  );
};

const content = (model: Model, h: Html.H<Message>): View.Input<Message> => {
  const demo = demoFromRoute(model.route);
  if (demo === "Home") return homeView(h);
  if (demo === "Editor") {
    return submodel(
      "document-editor",
      model.editor,
      ArticleEditor.view,
      (message) => Message.GotEditorMessage({ message }),
      h,
    );
  }
  if (demo === "Agent") {
    return submodel(
      "agent-content",
      model.agent,
      agentView,
      (message) => Message.GotAgentMessage({ message }),
      h,
    );
  }
  if (demo === "CodeEditor") {
    const isDark =
      model.themePreference === "Dark" ||
      (model.themePreference === "System" && model.systemIsDark);
    return submodelWithInputs(
      "code-editor-content",
      model.codeEditor,
      { isDark },
      codeEditorView,
      (message) => Message.GotCodeEditorMessage({ message }),
      h,
    );
  }
  if (demo === "Codebase") return codebaseView(h);
  if (demo === "DiffViewer") {
    return submodel(
      "diff-viewer-content",
      model.diffViewerDemo,
      diffViewerView,
      (message) => Message.GotDiffViewerDemoMessage({ message }),
      h,
    );
  }
  if (demo === "Workbench") {
    return submodel(
      "workbench-content",
      model.workbench,
      workbenchView,
      (message) => Message.GotWorkbenchMessage({ message }),
      h,
    );
  }
  if (
    demo === "Workflow" ||
    demo === "Statechart" ||
    (demo === "FormBuilder" && model.formEditor.mode === "Editor")
  ) {
    const paletteLabel =
      demo === "Workflow" ? "Workflow nodes" : demo === "Statechart" ? "States" : "Form fields";
    return h.div.class(className(styles.editorWorkspace)).children(
      h.aside
        .class(className(styles.editorPalette))
        .attr("aria-label", paletteLabel)
        .children(childRegion(model, "Palette", h)),
      childRegion(model, "Content", h),
    );
  }
  if (demo === "FormBuilder") {
    return childRegion(model, "Content", h);
  }
  if (demo === "DataTable") {
    return submodel(
      "data-table-content",
      model.dataTableDemo,
      dataTableView,
      (message) => Message.GotDataTableDemoMessage({ message }),
      h,
    );
  }
  if (demo === "DataGrid") {
    return submodel(
      "data-grid-content",
      model.dataGridDemo,
      dataGridView,
      (message) => Message.GotDataGridDemoMessage({ message }),
      h,
    );
  }
  if (demo === "QueryBuilder") {
    return submodel(
      "query-builder-content",
      model.queryBuilderDemo,
      queryBuilderView,
      (message) => Message.GotQueryBuilderDemoMessage({ message }),
      h,
    );
  }
  if (demo === "PdfAnnotator") {
    return submodel(
      "pdf-annotator-content",
      model.pdfAnnotator,
      PdfAnnotator.view,
      (message) => Message.GotPdfAnnotatorMessage({ message }),
      h,
    );
  }
  if (demo === "PdfViewer") {
    return submodel(
      "pdf-viewer-content",
      model.pdfViewerDemo,
      pdfViewerView,
      (message) => Message.GotPdfViewerDemoMessage({ message }),
      h,
    );
  }
  return submodel(
    "ui-kit-content",
    model.uiKit,
    uiKitView,
    (message) => Message.GotUiKitMessage({ message }),
    h,
  );
};

export const documentTitle = (demo: Demo): string =>
  Match.value(demo).pipe(
    Match.when("Editor", () => "Document editor · Foldworks"),
    Match.when("Agent", () => "Interactive agent · Foldworks"),
    Match.when("CodeEditor", () => "Code editor · Foldworks"),
    Match.when("Codebase", () => "Codebase workbench · Foldworks"),
    Match.when("DiffViewer", () => "Code review · Foldworks"),
    Match.when("Workbench", () => "Workers workbench · Foldworks"),
    Match.when("Home", () => "Foldworks · Application primitives for Effect UI and StyleX"),
    Match.when("DataTable", () => "Data table · Foldworks"),
    Match.when("DataGrid", () => "Data grid · Foldworks"),
    Match.when("FormBuilder", () => "Form builder · Foldworks"),
    Match.when("QueryBuilder", () => "Query builder · Foldworks"),
    Match.when("PdfAnnotator", () => "PDF annotator · Foldworks"),
    Match.when("PdfViewer", () => "PDF viewer · Foldworks"),
    Match.when("UiKit", () => "UI components · Foldworks"),
    Match.when("Workflow", () => "Workflow · Foldworks"),
    Match.when("Statechart", () => "Statechart · Foldworks"),
    Match.exhaustive,
  );

export const view = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const demo = demoFromRoute(model.route);
  const preview = demo === "FormBuilder" && model.formEditor.mode === "Preview";
  return h.main.class(className(styles.app)).children(
    preview
      ? h.section.class(className(styles.workspace)).children(toolbar(model, h), content(model, h))
      : Sidebar.view(
          {
            model: model.sidebar,
            toParentMessage: (message) => Message.GotSidebarMessage({ message }),
            brand: {
              title: "Foldworks",
              description: "Effect UI + StyleX",
              href: homeRouter(),
              icon: Blocks,
            },
            groups: navigationGroups(model),
            header: toolbar(model, h),
            content: content(model, h),
            footer: {
              title: "Application primitives",
              description: "Seventeen Foldworks packages",
              icon: Blocks,
            },
            ariaLabel: "Foldworks navigation",
            variant: "inset",
            collapsible: "icon",
          },
          h,
        ),
    demo === "Workflow" || demo === "FormBuilder" ? childRegion(model, "Overlay", h) : null,
    h.div
      .class(className(styles.srOnly))
      .attr("aria-live", "assertive")
      .children(activeAnnouncement(model)),
  );
};
