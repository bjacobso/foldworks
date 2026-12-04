import { Option, Schema as S } from "effect";
import { Route, Router } from "effect/ui";

import { DataGridExample } from "../data-grid/example";
import { FormExampleId, FormMode } from "../form-builder/model";

export type Demo =
  | "Docs"
  | "Home"
  | "Editor"
  | "Orchestrator"
  | "Agent"
  | "CodeEditor"
  | "Codebase"
  | "DiffViewer"
  | "Workbench"
  | "Workflow"
  | "Statechart"
  | "DataTable"
  | "DataGrid"
  | "FormBuilder"
  | "QueryBuilder"
  | "Outliner"
  | "PdfAnnotator"
  | "PdfViewer"
  | "DocumentAnalysis"
  | "UiKit"
  | "Theme";

export const WorkflowOrientation = S.Literals(["Vertical", "Horizontal"]);
export type WorkflowOrientation = typeof WorkflowOrientation.Type;

export const AppRoute = Route.union({
  Docs: Route.make("/docs", {
    search: {
      package: S.optional(S.String),
      module: S.optional(S.String),
    },
  }),
  Home: Route.make("/"),
  Editor: Route.make("/editor"),
  Agent: Route.make("/agent"),
  Orchestrator: Route.make("/orchestrator"),
  CodeEditor: Route.make("/code-editor"),
  Codebase: Route.make("/codebase"),
  DiffViewer: Route.make("/diff-viewer"),
  Workbench: Route.make("/workbench"),
  Workflow: Route.make("/workflow", {
    search: { orientation: S.optional(WorkflowOrientation) },
  }),
  Statechart: Route.make("/statechart"),
  DataTable: Route.make("/data-table", {
    search: { person: S.optional(S.String) },
  }),
  DataGrid: Route.make("/data-grid", {
    search: { example: S.optional(DataGridExample) },
  }),
  FormBuilder: Route.make("/form-builder", {
    search: {
      example: S.optional(FormExampleId),
      mode: S.optional(FormMode),
    },
  }),
  QueryBuilder: Route.make("/query-builder"),
  Outliner: Route.make("/outliner"),
  PdfAnnotator: Route.make("/pdf-annotator"),
  PdfViewer: Route.make("/pdf-viewer"),
  DocumentAnalysis: Route.make("/document-analysis"),
  UiKit: Route.make("/ui-kit"),
  Theme: Route.make("/theme"),
  NotFound: Route.make("/*"),
});
export type AppRoute = typeof AppRoute.Type;

export const AppNavigation = Router.navigable(AppRoute);

export const docsRouter = (
  search?: Readonly<{ package?: string | undefined; module?: string | undefined }>,
): string => AppRoute.Docs.href(search === undefined ? {} : { search });
export const homeRouter = (): string => AppRoute.Home.href();
export const editorRouter = (): string => AppRoute.Editor.href();
export const agentRouter = (): string => AppRoute.Agent.href();
export const orchestratorRouter = (): string => AppRoute.Orchestrator.href();
export const codeEditorRouter = (): string => AppRoute.CodeEditor.href();
export const codebaseRouter = (): string => AppRoute.Codebase.href();
export const diffViewerRouter = (): string => AppRoute.DiffViewer.href();
export const workbenchRouter = (): string => AppRoute.Workbench.href();
export const statechartRouter = (): string => AppRoute.Statechart.href();
export const queryBuilderRouter = (): string => AppRoute.QueryBuilder.href();
export const outlinerRouter = (): string => AppRoute.Outliner.href();
export const pdfAnnotatorRouter = (): string => AppRoute.PdfAnnotator.href();
export const pdfViewerRouter = (): string => AppRoute.PdfViewer.href();
export const documentAnalysisRouter = (): string => AppRoute.DocumentAnalysis.href();
export const uiKitRouter = (): string => AppRoute.UiKit.href();
export const themeRouter = (): string => AppRoute.Theme.href();

const toPathAndSearch = (url: string): string => {
  if (url.startsWith("/")) return url;
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
};

export const urlToAppRoute = (url: string): AppRoute => {
  const pathAndSearch = toPathAndSearch(url);
  return Option.getOrElse(AppRoute.parse(pathAndSearch), () =>
    AppRoute.NotFound({ params: { "*": pathAndSearch } }),
  );
};

export const demoFromRoute = (route: AppRoute): Demo => {
  switch (route._tag) {
    case "Docs":
      return "Docs";
    case "Home":
      return "Home";
    case "Editor":
      return "Editor";
    case "Orchestrator":
      return "Orchestrator";
    case "Agent":
      return "Agent";
    case "CodeEditor":
      return "CodeEditor";
    case "Codebase":
      return "Codebase";
    case "DiffViewer":
      return "DiffViewer";
    case "Workbench":
      return "Workbench";
    case "DataTable":
      return "DataTable";
    case "DataGrid":
      return "DataGrid";
    case "FormBuilder":
      return "FormBuilder";
    case "QueryBuilder":
      return "QueryBuilder";
    case "Outliner":
      return "Outliner";
    case "PdfAnnotator":
      return "PdfAnnotator";
    case "DocumentAnalysis":
      return "DocumentAnalysis";
    case "PdfViewer":
      return "PdfViewer";
    case "Theme":
      return "Theme";
    case "UiKit":
      return "UiKit";
    case "Workflow":
      return "Workflow";
    case "Statechart":
      return "Statechart";
    case "NotFound":
      return "Home";
  }
};

export const formStateFromRoute = (
  route: AppRoute,
): Readonly<{
  exampleId: FormExampleId;
  mode: FormMode;
}> =>
  route._tag === "FormBuilder"
    ? {
        exampleId: route.search.example ?? "Handoff",
        mode: route.search.mode ?? "Editor",
      }
    : { exampleId: "Handoff", mode: "Editor" };

export const workflowOrientationFromRoute = (route: AppRoute): WorkflowOrientation =>
  route._tag === "Workflow" ? (route.search.orientation ?? "Vertical") : "Vertical";

export const workflowPath = (orientation: WorkflowOrientation): string =>
  AppRoute.Workflow.href({ search: { orientation } });

export const dataTablePath = (personId?: string): string =>
  AppRoute.DataTable.href(personId === undefined ? {} : { search: { person: personId } });

export const dataGridPath = (example: DataGridExample = "Worksheet"): string =>
  AppRoute.DataGrid.href(example === "Worksheet" ? {} : { search: { example } });

export const dataGridExampleFromRoute = (route: AppRoute): DataGridExample =>
  route._tag === "DataGrid" ? (route.search.example ?? "Worksheet") : "Worksheet";

export const dataTablePersonFromRoute = (route: AppRoute): string =>
  route._tag === "DataTable" ? (route.search.person ?? "") : "";

export const formBuilderPath = (exampleId: FormExampleId, mode: FormMode): string =>
  AppRoute.FormBuilder.href({ search: { example: exampleId, mode } });
