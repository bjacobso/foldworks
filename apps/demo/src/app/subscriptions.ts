import { Effect, Stream } from "effect";
import { Router, Subscription } from "effect/ui";
import { PdfAnnotator } from "@foldworks/pdf-annotator";

import { subscriptions as documentAnalysisSubscriptions } from "../document-analysis/subscriptions";
import { subscriptions as orchestratorSubscriptions } from "../orchestrator/subscriptions";

import { subscriptions as agentSubscriptions } from "../agent/subscriptions";
import { subscriptions as workbenchSubscriptions } from "../workbench/subscriptions";
import { subscriptions as dataGridSubscriptions } from "../data-grid/subscriptions";
import { subscriptions as formSubscriptions } from "../form-builder/subscriptions";
import { Message as FormMessage } from "../form-builder/message";
import { subscriptions as queryBuilderSubscriptions } from "../query-builder/subscriptions";
import { SYSTEM_DARK_QUERY } from "../theme";
import { subscriptions as statechartSubscriptions } from "../statechart/subscriptions";
import { Message as StatechartMessage } from "../statechart/message";
import { subscriptions as workflowSubscriptions } from "../workflow/subscriptions";
import { Message as WorkflowMessage } from "../workflow/message";
import { AppRoute, demoFromRoute } from "./route";
import { Message } from "./message";
import type { Model } from "./model";

const liftSubscriptions = <ChildMessage>(
  prefix: string,
  subs: ReadonlyArray<Subscription.Subscription<ChildMessage> | false>,
  toParentMessage: (message: ChildMessage) => Message,
): ReadonlyArray<Subscription.Subscription<Message>> =>
  subs.flatMap((sub) =>
    sub === false
      ? []
      : [Subscription.make(`${prefix}:${sub.key}`, Stream.map(sub.stream, toParentMessage))],
  );

const activeHistoryEditor = (model: Model): "None" | "Workflow" | "Statechart" | "Form" => {
  const demo = demoFromRoute(model.route);
  if (demo === "Workflow") return "Workflow";
  if (demo === "Statechart") return "Statechart";
  if (demo === "FormBuilder" && model.formEditor.mode === "Editor") return "Form";
  return "None";
};

const historyKeyboardSubscription = (model: Model): Subscription.Subscription<Message> | false => {
  const editor = activeHistoryEditor(model);
  if (editor === "None") return false;
  return Subscription.make("historyKeyboard", editor, (activeEditor) =>
    Stream.suspend(() => {
      if (typeof document === "undefined") return Stream.empty;
      return Stream.fromEventListener<KeyboardEvent>(document, "keydown").pipe(
        Stream.filter(
          (event) =>
            event.key.toLowerCase() === "z" &&
            (event.metaKey || event.ctrlKey) &&
            !event.altKey &&
            !event
              .composedPath()
              .some((target) => target instanceof Element && target.matches(".native-editor")),
        ),
        Stream.mapEffect((event) =>
          Effect.sync(() => {
            event.preventDefault();
            if (activeEditor === "Workflow") {
              const child = event.shiftKey
                ? WorkflowMessage.ClickedRedo()
                : WorkflowMessage.ClickedUndo();
              return Message.GotWorkflowEditorMessage({ message: child });
            }
            if (activeEditor === "Statechart") {
              const child = event.shiftKey
                ? StatechartMessage.ClickedRedo()
                : StatechartMessage.ClickedUndo();
              return Message.GotStatechartMessage({ message: child });
            }
            const child = event.shiftKey ? FormMessage.ClickedRedo() : FormMessage.ClickedUndo();
            return Message.GotFormEditorMessage({ message: child });
          }),
        ),
      );
    }),
  );
};

const systemThemeSubscription: Subscription.Subscription<Message> = Subscription.make(
  "systemTheme",
  Stream.suspend(() => {
    if (typeof window === "undefined") return Stream.empty;
    return Stream.fromEventListener<MediaQueryListEvent>(
      window.matchMedia(SYSTEM_DARK_QUERY),
      "change",
    ).pipe(Stream.map((event) => Message.ChangedSystemTheme({ isDark: event.matches })));
  }),
);

export const subscriptions = (
  model: Model,
): ReadonlyArray<Subscription.Subscription<Message, Router.Router> | false> => [
  Router.subscription(AppRoute, model.route, (route) => Message.ChangedRoute({ route })),
  ...liftSubscriptions("workflow", workflowSubscriptions(model.workflowEditor), (message) =>
    Message.GotWorkflowEditorMessage({ message }),
  ),
  ...(model.route._tag === "Statechart"
    ? liftSubscriptions("statechart", statechartSubscriptions(model.statechart), (message) =>
        Message.GotStatechartMessage({ message }),
      )
    : []),
  ...(model.route._tag === "Agent"
    ? liftSubscriptions("agent", agentSubscriptions(model.agent), (message) =>
        Message.GotAgentMessage({ message }),
      )
    : []),
  ...liftSubscriptions("orchestrator", orchestratorSubscriptions(model.orchestrator), (message) =>
    Message.GotOrchestratorMessage({ message }),
  ),
  ...liftSubscriptions("form", formSubscriptions(model.formEditor), (message) =>
    Message.GotFormEditorMessage({ message }),
  ),
  ...liftSubscriptions("dataGrid", dataGridSubscriptions(model.dataGridDemo), (message) =>
    Message.GotDataGridDemoMessage({ message }),
  ),
  ...(model.route._tag === "Workbench"
    ? liftSubscriptions("workbench", workbenchSubscriptions(model.workbench), (message) =>
        Message.GotWorkbenchMessage({ message }),
      )
    : []),
  ...liftSubscriptions(
    "queryBuilder",
    queryBuilderSubscriptions(model.queryBuilderDemo),
    (message) => Message.GotQueryBuilderDemoMessage({ message }),
  ),
  ...liftSubscriptions("pdfAnnotator", PdfAnnotator.subscriptions(model.pdfAnnotator), (message) =>
    Message.GotPdfAnnotatorMessage({ message }),
  ),
  ...(model.route._tag === "DocumentAnalysis"
    ? liftSubscriptions(
        "documentAnalysis",
        documentAnalysisSubscriptions(model.documentAnalysis),
        (message) => Message.GotDocumentAnalysisMessage({ message }),
      )
    : []),
  systemThemeSubscription,
  historyKeyboardSubscription(model),
];
