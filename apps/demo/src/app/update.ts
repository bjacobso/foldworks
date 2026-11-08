import { update as updateDocumentAnalysis } from "../document-analysis/update";
import { Message as DocumentAnalysisMessage } from "../document-analysis/message";
import { update as updateOrchestrator } from "../orchestrator/update";
import { update as updateDocs } from "../docs/update";
import { Effect, Option, Schema as S } from "effect";
import { Agent } from "@foldworks/agent";
import { PdfAnnotator } from "@foldworks/pdf-annotator";
import { ArticleEditor } from "../editor/demo";
import { Sidebar } from "@foldworks/sidebar";
import { Command, Update } from "foldkit";
import { scrollIntoViewAfterPaint } from "foldkit/dom";
import { UrlRequest, load, pushUrl } from "foldkit/navigation";
import { modifyFields } from "foldkit/struct";
import { toString as urlToString } from "foldkit/url";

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
import { Message as MobileFormMessage } from "../mobile-form/message";
import { update as updateMobileForm } from "../mobile-form/update";
import { OutMessage as WorkflowOutMessage } from "../workflow/message";
import { setOrientation, update as updateWorkflow } from "../workflow/update";
import {
  formBuilderPath,
  dataTablePersonFromRoute,
  formStateFromRoute,
  urlToAppRoute,
  dataGridExampleFromRoute,
  workflowOrientationFromRoute,
  workflowPath,
} from "./route";
import { Message } from "./message";
import type { Model } from "./model";

type UpdateReturn = Update.Return<Model, Message>;

const NavigateInternal = Command.define("NavigateInternal", {
  args: { url: S.String },
  messages: [Message.CompletedNavigateInternal],
  execute: ({ url }) => pushUrl(url).pipe(Effect.as(Message.CompletedNavigateInternal())),
});

const ScrollDocsToTop = Command.define("ScrollDocsToTop", {
  messages: [Message.CompletedNavigateInternal],
  execute: scrollIntoViewAfterPaint("[data-docs-page] > *", { block: "start" }).pipe(
    Effect.ignore,
    Effect.as(Message.CompletedNavigateInternal()),
  ),
});

const LoadExternal = Command.define("LoadExternal", {
  args: { href: S.String },
  messages: [Message.CompletedLoadExternal],
  execute: ({ href }) => load(href).pipe(Effect.as(Message.CompletedLoadExternal())),
});

const ApplyTheme = Command.define("ApplyTheme", {
  args: {
    name: ThemeName,
    preference: S.Literals(["System", "Light", "Dark"]),
    systemIsDark: S.Boolean,
  },
  messages: [Message.CompletedApplyTheme],
  execute: ({ name, preference, systemIsDark }) =>
    Effect.sync(() => {
      applyTheme(name, preference, systemIsDark);
      return Message.CompletedApplyTheme();
    }),
});

const PersistWorkspace = Command.define("PersistWorkspace", {
  args: { json: S.String },
  messages: [Message.CompletedPersistWorkspace],
  execute: ({ json }) =>
    Effect.sync(() =>
      Message.CompletedPersistWorkspace({ succeeded: writePersistedWorkspace(json) }),
    ),
});

const persist = (model: Model, announcement: string): UpdateReturn => {
  const next = modifyFields(model, {
    persistenceStatus: () => "Saving" as const,
    revision: (value) => value + 1,
    announcement: () => announcement,
  });
  return {
    model: next,
    commands: [
      PersistWorkspace({
        json: serializeWorkspace({
          version: 1,
          workflow: next.workflowEditor.document,
          forms: next.formEditor.documents,
        }),
      }),
    ],
  };
};

const foldWorkflow = Update.foldChild({
  update: updateWorkflow,
  read: (model: Model) => Option.some(model.workflowEditor),
  write: (model, workflowEditor) => modifyFields(model, { workflowEditor: () => workflowEditor }),
  toParentMessage: (message) => Message.GotWorkflowEditorMessage({ message }),
  foldOutMessage:
    (outMessage: WorkflowOutMessage) =>
    (model: Model): UpdateReturn =>
      WorkflowOutMessage.match(outMessage, {
        Changed: () => persist(model, model.workflowEditor.announcement),
        RequestedOrientation: ({ orientation }) => ({
          model,
          commands: [NavigateInternal({ url: workflowPath(orientation) })],
        }),
      }),
});

const foldForm = Update.foldChild({
  update: updateForm,
  read: (model: Model) => Option.some(model.formEditor),
  write: (model, formEditor) => modifyFields(model, { formEditor: () => formEditor }),
  toParentMessage: (message) => Message.GotFormEditorMessage({ message }),
  foldOutMessage:
    (outMessage: FormOutMessage) =>
    (model: Model): UpdateReturn =>
      FormOutMessage.match(outMessage, {
        Changed: () => persist(model, model.formEditor.announcement),
        RequestedRoute: ({ exampleId, mode }) => ({
          model,
          commands: [NavigateInternal({ url: formBuilderPath(exampleId, mode) })],
        }),
      }),
});

const foldStatechart = Update.foldChild({
  update: updateStatechart,
  read: (model: Model) => Option.some(model.statechart),
  write: (model, statechart) => modifyFields(model, { statechart: () => statechart }),
  toParentMessage: (message) => Message.GotStatechartMessage({ message }),
});

const foldThemeBuilder = Update.foldChild({
  update: updateThemeBuilder,
  read: (model: Model) => Option.some(model.themeBuilder),
  write: (model, themeBuilder) => ({ ...model, themeBuilder }),
  toParentMessage: (message) => Message.GotThemeBuilderMessage({ message }),
});

const foldMobileForm = Update.foldChild({
  update: updateMobileForm,
  read: (model: Model) => Option.some(model.mobileForm),
  write: (model, mobileForm) => ({ ...model, mobileForm }),
  toParentMessage: (message) => Message.GotMobileFormMessage({ message }),
});

/** Commands to run when a route is entered, after its child state exists. */
export const enterRoute = (model: Model): UpdateReturn =>
  model.route._tag === "MobileForm"
    ? foldMobileForm(model, MobileFormMessage.Initialize())
    : model.route._tag === "Theme"
      ? foldThemeBuilder(model, ThemeBuilderMessage.Initialize())
      : model.route._tag === "Statechart"
        ? foldStatechart(model, StatechartMessage.ClickedFit())
        : model.route._tag === "PdfViewer"
          ? enterPdfViewer(model)
          : model.route._tag === "DocumentAnalysis"
            ? foldDocumentAnalysis(model, DocumentAnalysisMessage.Initialize())
            : { model };

const foldCodeEditor = Update.foldChild({
  update: updateCodeEditor,
  read: (model: Model) => Option.some(model.codeEditor),
  write: (model, codeEditor) => ({ ...model, codeEditor }),
  toParentMessage: (message) => Message.GotCodeEditorMessage({ message }),
});

const foldDocs = Update.foldChild({
  update: updateDocs,
  read: (model: Model) => Option.some(model.docs),
  write: (model, docs) => ({ ...model, docs }),
  toParentMessage: (message) => Message.GotDocsMessage({ message }),
});

const foldOrchestrator = Update.foldChild({
  update: updateOrchestrator,
  read: (model: Model) => Option.some(model.orchestrator),
  write: (model, orchestrator) => ({ ...model, orchestrator }),
  toParentMessage: (message) => Message.GotOrchestratorMessage({ message }),
});

const foldAgent = Update.foldChild({
  update: Agent.update,
  read: (model: Model) => Option.some(model.agent),
  write: (model, agent) => ({ ...model, agent }),
  toParentMessage: (message) => Message.GotAgentMessage({ message }),
});

const foldWorkbench = Update.foldChild({
  update: updateWorkbench,
  read: (model: Model) => Option.some(model.workbench),
  write: (model, workbench) => ({ ...model, workbench }),
  toParentMessage: (message) => Message.GotWorkbenchMessage({ message }),
});

const foldDataGrid = Update.foldChild({
  update: updateDataGrid,
  read: (model: Model) => Option.some(model.dataGridDemo),
  write: (model, dataGridDemo) => modifyFields(model, { dataGridDemo: () => dataGridDemo }),
  toParentMessage: (message) => Message.GotDataGridDemoMessage({ message }),
});

const foldDataTable = Update.foldChild({
  update: updateDataTable,
  read: (model: Model) => Option.some(model.dataTableDemo),
  write: (model, dataTableDemo: DataTableModel) => ({ ...model, dataTableDemo }),
  toParentMessage: (message) => Message.GotDataTableDemoMessage({ message }),
});

const foldDiffViewer = Update.foldChild({
  update: updateDiffViewer,
  read: (model: Model) => Option.some(model.diffViewerDemo),
  write: (model, diffViewerDemo: DiffViewerModel) => ({ ...model, diffViewerDemo }),
  toParentMessage: (message) => Message.GotDiffViewerDemoMessage({ message }),
});

const foldUiKit = Update.foldChild({
  update: updateUiKit,
  read: (model: Model) => Option.some(model.uiKit),
  write: (model, uiKit) => modifyFields(model, { uiKit: () => uiKit }),
  toParentMessage: (message) => Message.GotUiKitMessage({ message }),
});

const foldQueryBuilder = Update.foldChild({
  update: updateQueryBuilder,
  read: (model: Model) => Option.some(model.queryBuilderDemo),
  write: (model, queryBuilderDemo) =>
    modifyFields(model, { queryBuilderDemo: () => queryBuilderDemo }),
  toParentMessage: (message) => Message.GotQueryBuilderDemoMessage({ message }),
});

const foldOutliner = Update.foldChild({
  update: updateOutliner,
  read: (model: Model) => Option.some(model.outlinerDemo),
  write: (model, outlinerDemo) => modifyFields(model, { outlinerDemo: () => outlinerDemo }),
  toParentMessage: (message) => Message.GotOutlinerDemoMessage({ message }),
});

const foldPdfAnnotator = Update.foldChild({
  update: PdfAnnotator.update,
  read: (model: Model) => Option.some(model.pdfAnnotator),
  write: (model, pdfAnnotator) => modifyFields(model, { pdfAnnotator: () => pdfAnnotator }),
  toParentMessage: (message) => Message.GotPdfAnnotatorMessage({ message }),
});

const foldPdfViewer = Update.foldChild({
  update: updatePdfViewer,
  read: (model: Model) => Option.some(model.pdfViewerDemo),
  write: (model, pdfViewerDemo) => modifyFields(model, { pdfViewerDemo: () => pdfViewerDemo }),
  toParentMessage: (message) => Message.GotPdfViewerDemoMessage({ message }),
});

const foldDocumentAnalysis = Update.foldChild({
  update: updateDocumentAnalysis,
  read: (model: Model) => Option.some(model.documentAnalysis),
  write: (model, documentAnalysis) => ({ ...model, documentAnalysis }),
  toParentMessage: (message) => Message.GotDocumentAnalysisMessage({ message }),
});

// Generate the sample PDF the first time the viewer demo opens.
const enterPdfViewer = (model: Model): UpdateReturn =>
  model.pdfViewerDemo.viewer.document._tag === "Empty"
    ? foldPdfViewer(model, PdfViewerMessage.RequestedSample())
    : { model };

const foldEditor = Update.foldChild({
  update: ArticleEditor.update,
  read: (model: Model) => Option.some(model.editor),
  write: (model, editor) => ({ ...model, editor }),
  toParentMessage: (message) => Message.GotEditorMessage({ message }),
  foldOutMessage:
    () =>
    (model: Model): UpdateReturn => ({ model }),
});

const foldSidebar = Update.foldChild({
  update: Sidebar.update,
  read: (model: Model) => Option.some(model.sidebar),
  write: (model, sidebar) => modifyFields(model, { sidebar: () => sidebar }),
  toParentMessage: (message) => Message.GotSidebarMessage({ message }),
});

const applyRoute = (model: Model, route: Model["route"]): Model => {
  let next: Model = modifyFields(model, { route: () => route });
  if (
    route._tag === "Docs" &&
    (model.route._tag !== "Docs" ||
      Option.getOrElse(model.route.package, () => "") !== Option.getOrElse(route.package, () => ""))
  ) {
    next = {
      ...next,
      docs: {
        ...next.docs,
        explorer: Option.getOrElse(route.package, () => "") === "ui" ? "editable-text" : "sidebar",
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
      : modifyFields(next, {
          workflowEditor: () => workflowEditor,
          revision: (value) => value + 1,
        });
  }
  if (route._tag !== "FormBuilder") return next;

  const { exampleId, mode } = formStateFromRoute(route);
  const previousEditor = next.formEditor;
  if (previousEditor.exampleId !== exampleId) {
    next = modifyFields(next, { formEditor: (editor) => loadExample(editor, exampleId) });
  }
  if (next.formEditor.mode !== mode) {
    next = modifyFields(next, { formEditor: (editor) => setMode(editor, mode) });
  }
  return next.formEditor === previousEditor
    ? next
    : modifyFields(next, { revision: (value) => value + 1 });
};

export const update = (model: Model, message: Message): UpdateReturn =>
  Message.match<UpdateReturn>(message, {
    CompletedNavigateInternal: () => ({ model }),
    CompletedLoadExternal: () => ({ model }),
    CompletedApplyTheme: () => ({ model }),
    CompletedPersistWorkspace: ({ succeeded }) => ({
      model: modifyFields(model, {
        persistenceStatus: () => (succeeded ? "Saved" : "Error"),
        announcement: () =>
          succeeded ? "Changes saved locally." : "Changes could not be saved in this browser.",
      }),
    }),
    ChangedSystemTheme: ({ isDark }) => {
      const next = modifyFields(model, { systemIsDark: () => isDark });
      return model.themePreference === "System"
        ? {
            model: next,
            commands: [
              ApplyTheme({
                name: model.themeName,
                preference: "System",
                systemIsDark: isDark,
              }),
            ],
          }
        : { model: next };
    },
    SelectedThemeName: ({ name }) => ({
      model: modifyFields(model, { themeName: () => name }),
      commands: [
        ApplyTheme({
          name,
          preference: model.themePreference,
          systemIsDark: model.systemIsDark,
        }),
      ],
    }),
    SelectedThemePreference: ({ preference }) => ({
      model: modifyFields(model, { themePreference: () => preference }),
      commands: [
        ApplyTheme({
          name: model.themeName,
          preference,
          systemIsDark: model.systemIsDark,
        }),
      ],
    }),
    ClickedLink: ({ request }) =>
      UrlRequest.match<UpdateReturn>(request, {
        Internal: ({ url }) => ({
          model,
          // The Forma workbench has its own runtime and entry point.
          commands: [
            url.pathname === "/forma" || url.pathname.startsWith("/forma/")
              ? LoadExternal({ href: urlToString(url) })
              : NavigateInternal({ url: urlToString(url) }),
          ],
        }),
        External: ({ href }) => ({ model, commands: [LoadExternal({ href })] }),
      }),
    ChangedUrl: ({ url }) => {
      const next = applyRoute(model, urlToAppRoute(url));
      if (next.route._tag !== model.route._tag || next.route._tag === "Theme")
        return enterRoute(next);
      const docsPage = (route: Model["route"]) =>
        route._tag === "Docs"
          ? `${Option.getOrElse(route.package, () => "")}/${Option.getOrElse(route.module, () => "")}`
          : undefined;
      const isNewDocsPage =
        docsPage(next.route) !== undefined && docsPage(next.route) !== docsPage(model.route);
      return isNewDocsPage ? { model: next, commands: [ScrollDocsToTop()] } : { model: next };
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
    GotMobileFormMessage: ({ message }) => foldMobileForm(model, message),
    GotGenerativeUiAction: ({ intent }) => ({
      model: modifyFields(model, {
        announcement: () =>
          `${intent.action.replaceAll("_", " ")} requested from ${intent.elementId}.`,
      }),
    }),
  });
