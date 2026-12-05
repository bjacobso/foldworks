import { Effect, Schema as S } from "effect";
import { Command, Component, type Router, UiStruct } from "effect/ui";
import { Agent } from "@foldworks/agent";
import { PdfAnnotator } from "@foldworks/pdf-annotator";
import { ArticleEditor } from "../editor/demo";
import { Sidebar } from "@foldworks/sidebar";

import { update as updateDocs } from "../docs/update";
import { update as updateDocumentAnalysis } from "../document-analysis/update";
import { Message as DocumentAnalysisMessage } from "../document-analysis/message";
import { update as updateOrchestrator } from "../orchestrator/update";

import { update as updateCodeEditor } from "../code-editor/update";
import { update as updateWorkbench } from "../workbench/update";
import { update as updateDataGrid } from "../data-grid/update";
import { setActiveContact, type Model as DataTableModel } from "../data-table/model";
import { setExample as setDataGridExample } from "../data-grid/model";
import { update as updateDataTable } from "../data-table/update";
import { update as updateDiffViewer } from "../diff-viewer/update";
import type { Model as DiffViewerModel } from "../diff-viewer/model";
import { serializeWorkspace, writePersistedWorkspace } from "../document-storage";
import { OutMessage as FormOutMessage } from "../form-builder/message";
import { loadExample, setMode, update as updateForm } from "../form-builder/update";
import { Message as PdfViewerMessage } from "../pdf-viewer/message";
import { update as updatePdfViewer } from "../pdf-viewer/update";
import { update as updateQueryBuilder } from "../query-builder/update";
import { update as updateOutliner } from "../outliner/update";
import { applyTheme, ThemeName } from "../theme";
import { Message as StatechartMessage } from "../statechart/message";
import { update as updateStatechart } from "../statechart/update";
import { update as updateThemeBuilder } from "../theme-builder/update";
import { Message as ThemeBuilderMessage } from "../theme-builder/message";
import { update as updateUiKit } from "../ui-kit/update";
import { OutMessage as WorkflowOutMessage } from "../workflow/message";
import { setOrientation, update as updateWorkflow } from "../workflow/update";
import {
  AppNavigation,
  dataTablePersonFromRoute,
  formStateFromRoute,
  dataGridExampleFromRoute,
  workflowOrientationFromRoute,
} from "./route";
import { Message } from "./message";
import type { Model } from "./model";

export type AppCommand = Command.Command<Message | Component.Noop, Router.Push>;

export type UpdateReturn = Readonly<{
  model: Model;
  commands?: ReadonlyArray<AppCommand> | undefined;
}>;

const mapCommands = <ChildMessage>(
  commands: ReadonlyArray<Command.Command<ChildMessage | Component.Noop>> | undefined,
  toParentMessage: (message: ChildMessage) => Message,
): ReadonlyArray<AppCommand> =>
  commands === undefined
    ? []
    : commands.map((command) =>
        Command.map(command, (value): Message | Component.Noop =>
          Component.isNoop(value) ? Component.noop : toParentMessage(value),
        ),
      );

const ScrollDocsToTop = Command.make("ScrollDocsToTop", {}, () =>
  Effect.sync(() => {
    if (typeof window !== "undefined" && typeof document !== "undefined") {
      window.requestAnimationFrame(() => {
        document.querySelector("[data-docs-page] > *")?.scrollIntoView({ block: "start" });
      });
    }
    return Component.noop;
  }),
);

const foldChild = <ChildModel, ChildMessage, ChildOutMessage = never>(config: {
  readonly update: (
    model: ChildModel,
    message: ChildMessage,
  ) => Readonly<{
    model: ChildModel;
    commands?: ReadonlyArray<Command.Command<ChildMessage | Component.Noop>> | undefined;
    outMessage?: ChildOutMessage | undefined;
  }>;
  readonly read: (model: Model) => ChildModel;
  readonly write: (model: Model, child: ChildModel) => Model;
  readonly toParentMessage: (message: ChildMessage) => Message;
  readonly foldOutMessage?: (outMessage: ChildOutMessage) => (model: Model) => UpdateReturn;
}) => {
  return (model: Model, message: ChildMessage): UpdateReturn => {
    const result = config.update(config.read(model), message);
    const nextModel = config.write(model, result.model);
    const childCommands = mapCommands(result.commands, config.toParentMessage);
    if (result.outMessage !== undefined && config.foldOutMessage !== undefined) {
      const folded = config.foldOutMessage(result.outMessage)(nextModel);
      const merged = [...childCommands, ...(folded.commands ?? [])];
      return merged.length > 0
        ? { model: folded.model, commands: merged }
        : { model: folded.model };
    }
    return childCommands.length > 0
      ? { model: nextModel, commands: childCommands }
      : { model: nextModel };
  };
};

const ApplyTheme = Command.make(
  "ApplyTheme",
  {
    args: {
      name: ThemeName,
      preference: S.Literals(["System", "Light", "Dark"]),
      systemIsDark: S.Boolean,
    },
  },
  ({ name, preference, systemIsDark }) =>
    Effect.sync(() => {
      applyTheme(name, preference, systemIsDark);
      return Message.CompletedApplyTheme();
    }),
);

const PersistWorkspace = Command.make(
  "PersistWorkspace",
  { args: { json: S.String } },
  ({ json }) =>
    Effect.sync(() =>
      Message.CompletedPersistWorkspace({ succeeded: writePersistedWorkspace(json) }),
    ),
);

const persist = (model: Model, announcement: string): UpdateReturn => {
  const next = UiStruct.evolve(model, {
    persistenceStatus: () => "Saving" as const,
    revision: (value) => value + 1,
    announcement: () => announcement,
  });
  return {
    model: next,
    commands: [
      PersistWorkspace.make({
        json: serializeWorkspace({
          version: 1,
          workflow: next.workflowEditor.document,
          forms: next.formEditor.documents,
        }),
      }),
    ],
  };
};

const foldWorkflow = foldChild({
  update: updateWorkflow,
  read: (model) => model.workflowEditor,
  write: (model, workflowEditor) =>
    UiStruct.evolve(model, { workflowEditor: () => workflowEditor }),
  toParentMessage: (message) => Message.GotWorkflowEditorMessage({ message }),
  foldOutMessage:
    (outMessage: WorkflowOutMessage) =>
    (model: Model): UpdateReturn =>
      WorkflowOutMessage.match(outMessage, {
        Changed: () => persist(model, model.workflowEditor.announcement),
        RequestedOrientation: ({ orientation }) => ({
          model,
          commands: [AppNavigation.Workflow.push({ search: { orientation } }).pipe(Command.asNoop)],
        }),
      }),
});

const foldForm = foldChild({
  update: updateForm,
  read: (model) => model.formEditor,
  write: (model, formEditor) => UiStruct.evolve(model, { formEditor: () => formEditor }),
  toParentMessage: (message) => Message.GotFormEditorMessage({ message }),
  foldOutMessage:
    (outMessage: FormOutMessage) =>
    (model: Model): UpdateReturn =>
      FormOutMessage.match(outMessage, {
        Changed: () => persist(model, model.formEditor.announcement),
        RequestedRoute: ({ exampleId, mode }) => ({
          model,
          commands: [
            AppNavigation.FormBuilder.push({ search: { example: exampleId, mode } }).pipe(
              Command.asNoop,
            ),
          ],
        }),
      }),
});

const foldStatechart = foldChild({
  update: updateStatechart,
  read: (model) => model.statechart,
  write: (model, statechart) => UiStruct.evolve(model, { statechart: () => statechart }),
  toParentMessage: (message) => Message.GotStatechartMessage({ message }),
});

const foldThemeBuilder = foldChild({
  update: updateThemeBuilder,
  read: (model) => model.themeBuilder,
  write: (model, themeBuilder) => ({ ...model, themeBuilder }),
  toParentMessage: (message) => Message.GotThemeBuilderMessage({ message }),
});

/** Commands to run when a route is entered, after its child state exists. */
export const enterRoute = (model: Model): UpdateReturn =>
  model.route._tag === "Theme"
    ? foldThemeBuilder(model, ThemeBuilderMessage.Initialize())
    : model.route._tag === "Statechart"
      ? foldStatechart(model, StatechartMessage.ClickedFit())
      : model.route._tag === "PdfViewer"
        ? enterPdfViewer(model)
        : model.route._tag === "DocumentAnalysis"
          ? foldDocumentAnalysis(model, DocumentAnalysisMessage.Initialize())
          : { model };

const foldCodeEditor = foldChild({
  update: updateCodeEditor,
  read: (model) => model.codeEditor,
  write: (model, codeEditor) => ({ ...model, codeEditor }),
  toParentMessage: (message) => Message.GotCodeEditorMessage({ message }),
});

const foldDocs = foldChild({
  update: updateDocs,
  read: (model) => model.docs,
  write: (model, docs) => ({ ...model, docs }),
  toParentMessage: (message) => Message.GotDocsMessage({ message }),
});

const foldOrchestrator = foldChild({
  update: updateOrchestrator,
  read: (model) => model.orchestrator,
  write: (model, orchestrator) => ({ ...model, orchestrator }),
  toParentMessage: (message) => Message.GotOrchestratorMessage({ message }),
});

const foldAgent = foldChild({
  update: Agent.update,
  read: (model) => model.agent,
  write: (model, agent) => ({ ...model, agent }),
  toParentMessage: (message) => Message.GotAgentMessage({ message }),
});

const foldWorkbench = foldChild({
  update: updateWorkbench,
  read: (model) => model.workbench,
  write: (model, workbench) => ({ ...model, workbench }),
  toParentMessage: (message) => Message.GotWorkbenchMessage({ message }),
});

const foldDataGrid = foldChild({
  update: updateDataGrid,
  read: (model) => model.dataGridDemo,
  write: (model, dataGridDemo) => UiStruct.evolve(model, { dataGridDemo: () => dataGridDemo }),
  toParentMessage: (message) => Message.GotDataGridDemoMessage({ message }),
});

const foldDataTable = foldChild({
  update: updateDataTable,
  read: (model) => model.dataTableDemo,
  write: (model, dataTableDemo: DataTableModel) => ({ ...model, dataTableDemo }),
  toParentMessage: (message) => Message.GotDataTableDemoMessage({ message }),
});

const foldDiffViewer = foldChild({
  update: updateDiffViewer,
  read: (model) => model.diffViewerDemo,
  write: (model, diffViewerDemo: DiffViewerModel) => ({ ...model, diffViewerDemo }),
  toParentMessage: (message) => Message.GotDiffViewerDemoMessage({ message }),
});

const foldUiKit = foldChild({
  update: updateUiKit,
  read: (model) => model.uiKit,
  write: (model, uiKit) => UiStruct.evolve(model, { uiKit: () => uiKit }),
  toParentMessage: (message) => Message.GotUiKitMessage({ message }),
});

const foldQueryBuilder = foldChild({
  update: updateQueryBuilder,
  read: (model) => model.queryBuilderDemo,
  write: (model, queryBuilderDemo) =>
    UiStruct.evolve(model, { queryBuilderDemo: () => queryBuilderDemo }),
  toParentMessage: (message) => Message.GotQueryBuilderDemoMessage({ message }),
});

const foldOutliner = foldChild({
  update: updateOutliner,
  read: (model) => model.outlinerDemo,
  write: (model, outlinerDemo) => UiStruct.evolve(model, { outlinerDemo: () => outlinerDemo }),
  toParentMessage: (message) => Message.GotOutlinerDemoMessage({ message }),
});

const foldPdfAnnotator = foldChild({
  update: PdfAnnotator.update,
  read: (model) => model.pdfAnnotator,
  write: (model, pdfAnnotator) => UiStruct.evolve(model, { pdfAnnotator: () => pdfAnnotator }),
  toParentMessage: (message) => Message.GotPdfAnnotatorMessage({ message }),
});

const foldPdfViewer = foldChild({
  update: updatePdfViewer,
  read: (model) => model.pdfViewerDemo,
  write: (model, pdfViewerDemo) => UiStruct.evolve(model, { pdfViewerDemo: () => pdfViewerDemo }),
  toParentMessage: (message) => Message.GotPdfViewerDemoMessage({ message }),
});

const foldDocumentAnalysis = foldChild({
  update: updateDocumentAnalysis,
  read: (model) => model.documentAnalysis,
  write: (model, documentAnalysis) => ({ ...model, documentAnalysis }),
  toParentMessage: (message) => Message.GotDocumentAnalysisMessage({ message }),
});

// Generate the sample PDF the first time the viewer demo opens.
const enterPdfViewer = (model: Model): UpdateReturn =>
  model.pdfViewerDemo.viewer.document._tag === "Empty"
    ? foldPdfViewer(model, PdfViewerMessage.RequestedSample())
    : { model };

const foldEditor = foldChild({
  update: ArticleEditor.update,
  read: (model) => model.editor,
  write: (model, editor) => ({ ...model, editor }),
  toParentMessage: (message) => Message.GotEditorMessage({ message }),
  foldOutMessage:
    () =>
    (model: Model): UpdateReturn => ({ model }),
});

const foldSidebar = foldChild({
  update: Sidebar.update,
  read: (model) => model.sidebar,
  write: (model, sidebar) => UiStruct.evolve(model, { sidebar: () => sidebar }),
  toParentMessage: (message) => Message.GotSidebarMessage({ message }),
});

const applyRoute = (model: Model, route: Model["route"]): Model => {
  let next: Model = UiStruct.evolve(model, { route: () => route });
  if (
    route._tag === "Docs" &&
    (model.route._tag !== "Docs" ||
      (model.route.search.package ?? "") !== (route.search.package ?? ""))
  ) {
    next = {
      ...next,
      docs: {
        ...next.docs,
        explorer: (route.search.package ?? "") === "ui" ? "editable-text" : "sidebar",
        events: [],
      },
    };
  }
  next = {
    ...next,
    dataTableDemo: setActiveContact(next.dataTableDemo, dataTablePersonFromRoute(route)),
    dataGridDemo: setDataGridExample(next.dataGridDemo, dataGridExampleFromRoute(route)),
  };
  if (model.route._tag === "Agent" && route._tag !== "Agent" && Agent.isActive(next.agent)) {
    next = { ...next, agent: Agent.update(next.agent, Agent.Message.Stopped()).model };
  }
  if (route._tag === "Workflow") {
    const workflowEditor = setOrientation(next.workflowEditor, workflowOrientationFromRoute(route));
    return workflowEditor === next.workflowEditor
      ? next
      : UiStruct.evolve(next, {
          workflowEditor: () => workflowEditor,
          revision: (value) => value + 1,
        });
  }
  if (route._tag !== "FormBuilder") return next;

  const { exampleId, mode } = formStateFromRoute(route);
  const previousEditor = next.formEditor;
  if (previousEditor.exampleId !== exampleId) {
    next = UiStruct.evolve(next, { formEditor: (editor) => loadExample(editor, exampleId) });
  }
  if (next.formEditor.mode !== mode) {
    next = UiStruct.evolve(next, { formEditor: (editor) => setMode(editor, mode) });
  }
  return next.formEditor === previousEditor
    ? next
    : UiStruct.evolve(next, { revision: (value) => value + 1 });
};

export const update = (model: Model, message: Message): UpdateReturn =>
  Message.match(message, {
    CompletedApplyTheme: () => ({ model }),
    CompletedPersistWorkspace: ({ succeeded }) => ({
      model: UiStruct.evolve(model, {
        persistenceStatus: () => (succeeded ? "Saved" : "Error"),
        announcement: () =>
          succeeded ? "Changes saved locally." : "Changes could not be saved in this browser.",
      }),
    }),
    ChangedSystemTheme: ({ isDark }) => {
      const next = UiStruct.evolve(model, { systemIsDark: () => isDark });
      return model.themePreference === "System"
        ? {
            model: next,
            commands: [
              ApplyTheme.make({
                name: model.themeName,
                preference: "System",
                systemIsDark: isDark,
              }),
            ],
          }
        : { model: next };
    },
    SelectedThemeName: ({ name }) => ({
      model: UiStruct.evolve(model, { themeName: () => name }),
      commands: [
        ApplyTheme.make({
          name,
          preference: model.themePreference,
          systemIsDark: model.systemIsDark,
        }),
      ],
    }),
    SelectedThemePreference: ({ preference }) => ({
      model: UiStruct.evolve(model, { themePreference: () => preference }),
      commands: [
        ApplyTheme.make({
          name: model.themeName,
          preference,
          systemIsDark: model.systemIsDark,
        }),
      ],
    }),
    ChangedRoute: ({ route }) => {
      const next = applyRoute(model, route);
      if (next.route._tag !== model.route._tag || next.route._tag === "Theme") {
        return enterRoute(next);
      }
      const docsPage = (r: Model["route"]) =>
        r._tag === "Docs" ? `${r.search.package ?? ""}/${r.search.module ?? ""}` : undefined;
      const isNewDocsPage =
        docsPage(next.route) !== undefined && docsPage(next.route) !== docsPage(model.route);
      return isNewDocsPage ? { model: next, commands: [ScrollDocsToTop.make()] } : { model: next };
    },
    GotDocsMessage: ({ message }) => foldDocs(model, message),
    GotOrchestratorMessage: ({ message }) => foldOrchestrator(model, message),
    GotAgentMessage: ({ message }) => foldAgent(model, message),
    GotWorkflowEditorMessage: ({ message: childMessage }) => foldWorkflow(model, childMessage),
    GotFormEditorMessage: ({ message: childMessage }) => foldForm(model, childMessage),
    GotStatechartMessage: ({ message: childMessage }) => foldStatechart(model, childMessage),
    GotCodeEditorMessage: ({ message }) => foldCodeEditor(model, message),
    GotWorkbenchMessage: ({ message }) => foldWorkbench(model, message),
    GotDataGridDemoMessage: ({ message: childMessage }) => foldDataGrid(model, childMessage),
    GotDataTableDemoMessage: ({ message: childMessage }) => foldDataTable(model, childMessage),
    GotDiffViewerDemoMessage: ({ message: childMessage }) => foldDiffViewer(model, childMessage),
    GotQueryBuilderDemoMessage: ({ message: childMessage }) =>
      foldQueryBuilder(model, childMessage),
    GotOutlinerDemoMessage: ({ message: childMessage }) => foldOutliner(model, childMessage),
    GotPdfAnnotatorMessage: ({ message: childMessage }) => foldPdfAnnotator(model, childMessage),
    GotDocumentAnalysisMessage: ({ message }) => foldDocumentAnalysis(model, message),
    GotPdfViewerDemoMessage: ({ message: childMessage }) => foldPdfViewer(model, childMessage),
    GotEditorMessage: ({ message }) => foldEditor(model, message),
    GotSidebarMessage: ({ message: childMessage }) => foldSidebar(model, childMessage),
    GotThemeBuilderMessage: ({ message }) => foldThemeBuilder(model, message),
    GotUiKitMessage: ({ message: childMessage }) => foldUiKit(model, childMessage),
    GotGenerativeUiAction: ({ intent }) => ({
      model: UiStruct.evolve(model, {
        announcement: () =>
          `${intent.action.replaceAll("_", " ")} requested from ${intent.elementId}.`,
      }),
    }),
  });
