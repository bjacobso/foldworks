import { Component, Mount, View } from "effect/ui";
import type { Html } from "effect/ui/html";
import * as stylex from "@stylexjs/stylex";

import { view as documentAnalysisView } from "../document-analysis/view";
import { view as docsView, catalog as docsCatalog } from "../docs/view";
import { docsPath } from "../docs/catalog";
import { groupPackages, packageIcon } from "../docs/packages";
import { type LayerId, layers } from "../stack";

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
  ListTree,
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

import { view as orchestratorView } from "../orchestrator/view";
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
import { view as outlinerView } from "../outliner/view";
import { view as pdfViewerView } from "../pdf-viewer/view";
import { view as queryBuilderView } from "../query-builder/view";
import { statechartSummary, view as statechartView } from "../statechart/view";
import { view as themeBuilderView } from "../theme-builder/view";
import { view as uiKitView } from "../ui-kit/view";
import { allNodes } from "../workflow/graph";
import {
  editorRouter,
  agentRouter,
  orchestratorRouter,
  dataTablePath,
  dataGridPath,
  codeEditorRouter,
  codebaseRouter,
  diffViewerRouter,
  workbenchRouter,
  demoFromRoute,
  formBuilderPath,
  homeRouter,
  outlinerRouter,
  pdfAnnotatorRouter,
  pdfViewerRouter,
  documentAnalysisRouter,
  queryBuilderRouter,
  statechartRouter,
  uiKitRouter,
  themeRouter,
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

const mapNode = <A, B>(node: View.Node<A, any>, f: (a: A) => B): View.Node<B> => {
  if (node._tag === "Child") {
    const childView = node.view;
    return {
      ...node,
      onEmit: (event: unknown) => {
        const result = node.onEmit(event);
        return result === undefined ? undefined : f(result);
      },
      ...(childView === undefined
        ? {}
        : {
            view: (parts: unknown) => mapNode(View.toNode(childView(parts)), f),
          }),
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
  if (model.route._tag === "Docs") {
    const activePackage = model.route.search.package;
    return [
      {
        id: "docs",
        label: "Documentation",
        items: [
          {
            id: "docs-home",
            label: "All packages",
            href: docsPath(),
            icon: Blocks,
            isActive: activePackage === undefined,
          },
          { id: "demo-home", label: "Demos & examples", href: homeRouter(), icon: House },
        ],
      },
      ...groupPackages(docsCatalog).map((group) => ({
        id: `docs-${group.id}`,
        label: group.title,
        items: group.packages.map((pkg) => ({
          id: pkg.id,
          label: pkg.id,
          href: docsPath(pkg.id),
          icon: packageIcon(pkg.id),
          isActive: activePackage === pkg.id,
        })),
      })),
    ];
  }
  const docsItem = (packageId: string, label: string): Sidebar.NavigationItem => ({
    id: packageId,
    label,
    href: docsPath(packageId),
    icon: packageIcon(packageId),
  });
  // Every entry opens the best place to see one part of the stack: a live demo
  // where one exists, otherwise the package reference for headless behavior.
  const itemsByLayer: Readonly<Record<LayerId, ReadonlyArray<Sidebar.NavigationItem>>> = {
    Workbenches: [
      {
        id: "forma",
        label: "Forma workbench",
        href: "/forma/",
        external: true,
        icon: ListTree,
      },
      {
        id: "orchestrator",
        label: "Outline workspace",
        href: orchestratorRouter(),
        icon: ListTree,
        isActive: demo === "Orchestrator",
      },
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
        id: "workbench",
        label: "Workers workbench",
        href: workbenchRouter(),
        icon: Table2,
        isActive: demo === "Workbench",
      },
    ],
    ApplicationPrimitives: [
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
        id: "outliner",
        label: "Outliner",
        href: outlinerRouter(),
        icon: ListTree,
        isActive: demo === "Outliner",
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
        id: "diff-viewer",
        label: "Diff review",
        href: diffViewerRouter(),
        icon: FileDiff,
        isActive: demo === "DiffViewer",
      },
      {
        id: "document-analysis",
        label: "Document analysis",
        href: documentAnalysisRouter(),
        icon: FileSearch,
        isActive: demo === "DocumentAnalysis",
      },
      {
        id: "pdf-viewer",
        label: "PDF viewer",
        href: pdfViewerRouter(),
        icon: FileSearch,
        isActive: demo === "PdfViewer",
      },
      {
        id: "pdf-annotator",
        label: "PDF annotator",
        href: pdfAnnotatorRouter(),
        icon: FileText,
        isActive: demo === "PdfAnnotator",
      },
    ],
    Behaviors: [
      {
        id: "statechart",
        label: "Statechart editor",
        href: statechartRouter(),
        icon: Network,
        isActive: demo === "Statechart",
      },
      docsItem("keyboard", "Keyboard commands"),
      docsItem("history", "Undo history"),
      docsItem("text-intelligence", "Text intelligence"),
      docsItem("pdf", "PDF rendering"),
    ],
    Components: [
      {
        id: "ui",
        label: "UI system",
        href: uiKitRouter(),
        icon: Blocks,
        isActive: demo === "UiKit",
      },
    ],
    // The builder exposes the same token layer as the theme picker.
    Tokens: [
      {
        id: "theme",
        label: "Theme builder",
        href: themeRouter(),
        icon: Palette,
        isActive: demo === "Theme",
      },
    ],
  };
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
        {
          id: "documentation",
          label: "Documentation",
          href: docsPath(),
          icon: FileText,
          isActive: demo === "Docs",
        },
      ],
    },
    ...layers
      .filter((layer) => itemsByLayer[layer.id].length > 0)
      .map((layer) => ({ id: layer.id, label: layer.title, items: itemsByLayer[layer.id] })),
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

const docsDescription = (model: Model): string => {
  if (model.route._tag !== "Docs") return "";
  const packageId = model.route.search.package;
  const moduleId = model.route.search.module;
  return packageId === undefined
    ? `${docsCatalog.length} packages · APIs · messages · state machines`
    : `@foldworks/${packageId}${moduleId === undefined ? "" : ` › ${moduleId}`}`;
};

const toolbar = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const demo = demoFromRoute(model.route);
  const title =
    demo === "Docs"
      ? "Documentation"
      : demo === "Editor"
        ? "Document editor"
        : demo === "Agent"
          ? "Interactive agent"
          : demo === "CodeEditor"
            ? "Code editor"
            : demo === "Codebase"
              ? "Codebase workbench"
              : demo === "DiffViewer"
                ? "Change request"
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
                              : demo === "Outliner"
                                ? "Outliner"
                                : demo === "Orchestrator"
                                  ? "Outline workspace"
                                  : demo === "PdfAnnotator"
                                    ? "PDF annotator"
                                    : demo === "DocumentAnalysis"
                                      ? "Document analysis"
                                      : demo === "PdfViewer"
                                        ? "Onboarding packet review"
                                        : demo === "Home"
                                          ? "Foldworks"
                                          : "@foldworks/ui";
  const description =
    demo === "Docs"
      ? docsDescription(model)
      : demo === "Editor"
        ? "Native Effect UI editing · Markdown · Custom blocks"
        : demo === "Agent"
          ? "Streaming · tool calls · human approval"
          : demo === "CodeEditor"
            ? "Configuration · Scripts · Syntax highlighting"
            : demo === "Codebase"
              ? "Living documentation · source · history · Git diffs"
              : demo === "DiffViewer"
                ? "Local configuration · review · checks · merge history"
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
                              : demo === "Outliner"
                                ? "Indent · reorder · fold · hoist · drag and drop"
                                : demo === "Orchestrator"
                                  ? "Notes · threads · context · results"
                                  : demo === "PdfAnnotator"
                                    ? `${model.pdfAnnotator.annotations.length} annotations · drag, resize, and export`
                                    : demo === "DocumentAnalysis"
                                      ? "Source evidence · highlighted text · prose comparison · graph exploration"
                                      : demo === "PdfViewer"
                                        ? "Read-only pages · overlay hotspots · crop boxes and rotation"
                                        : demo === "Home"
                                          ? "The UI standard library for Effect UI and StyleX"
                                          : "61 components · Effect UI behavior · StyleX";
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
                      ? [toolbarBadge({ label: "Local simulation", tone: "info", dot: true }, h)]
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
                              : demo === "Outliner"
                                ? [
                                    toolbarBadge(
                                      { label: "Keyboard first", tone: "info", dot: true },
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
                                    : demo === "DocumentAnalysis"
                                      ? [
                                          toolbarBadge(
                                            { label: "Synthetic corpus", tone: "info" },
                                            h,
                                          ),
                                        ]
                                      : demo === "Home" || demo === "Docs"
                                        ? []
                                        : [
                                            toolbarBadge(
                                              { label: "61 components", tone: "info", dot: true },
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
  if (model.route._tag === "Docs") {
    return submodelWithInputs(
      "docs-content",
      model.docs,
      {
        packageId: model.route.search.package ?? "",
        moduleId: model.route.search.module ?? "",
      },
      docsView,
      (message) => Message.GotDocsMessage({ message }),
      h,
    );
  }
  if (demo === "Theme") {
    return submodel(
      "theme-builder-content",
      model.themeBuilder,
      themeBuilderView,
      (message) => Message.GotThemeBuilderMessage({ message }),
      h,
    );
  }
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
  if (demo === "Orchestrator") {
    return submodel(
      "orchestrator-content",
      model.orchestrator,
      orchestratorView,
      (message) => Message.GotOrchestratorMessage({ message }),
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
  if (demo === "Outliner") {
    return submodel(
      "outliner-content",
      model.outlinerDemo,
      outlinerView,
      (message) => Message.GotOutlinerDemoMessage({ message }),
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
  if (demo === "DocumentAnalysis") {
    return submodel(
      "document-analysis-content",
      model.documentAnalysis,
      documentAnalysisView,
      (message) => Message.GotDocumentAnalysisMessage({ message }),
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

const demoTitles: Readonly<Record<Demo, string>> = {
  Docs: "Documentation · Foldworks",
  Editor: "Document editor · Foldworks",
  Orchestrator: "Outline workspace · Foldworks",
  Agent: "Interactive agent · Foldworks",
  CodeEditor: "Code editor · Foldworks",
  Codebase: "Codebase workbench · Foldworks",
  DiffViewer: "Change request · Foldworks",
  Workbench: "Workers workbench · Foldworks",
  Home: "Foldworks · The UI standard library for Effect UI and StyleX",
  DataTable: "Data table · Foldworks",
  DataGrid: "Data grid · Foldworks",
  FormBuilder: "Form builder · Foldworks",
  QueryBuilder: "Query builder · Foldworks",
  Outliner: "Outliner · Foldworks",
  PdfAnnotator: "PDF annotator · Foldworks",
  DocumentAnalysis: "Document analysis · Foldworks",
  PdfViewer: "PDF viewer · Foldworks",
  UiKit: "UI components · Foldworks",
  Theme: "Theme builder · Foldworks",
  Workflow: "Workflow · Foldworks",
  Statechart: "Statechart · Foldworks",
};

export const documentTitle = (demo: Demo): string => demoTitles[demo];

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
            header: demo === "Theme" ? null : toolbar(model, h),
            content: content(model, h),
            footer: {
              title: "UI standard library",
              description: `${docsCatalog.length} Foldworks packages`,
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
