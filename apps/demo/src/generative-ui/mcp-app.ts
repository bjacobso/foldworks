import { ActionIntent, Spec, render } from "@foldworks/generative-ui/core";
import { connectMcpApp, sendActionIntent } from "@foldworks/generative-ui/mcp-app";
import { foldworksRegistry } from "@foldworks/generative-ui/foldworks";
import { Effect, Exit, Schema as S, Scope } from "effect";
import { UiSchema, type View } from "effect/ui";
import { BrowserHost, Html } from "effect/ui/html";

import { releaseCatalog } from "./catalog";

const Surface = S.Union([
  S.Struct({ _tag: S.Literal("Waiting") }),
  S.Struct({ _tag: S.Literal("Ready"), spec: Spec }),
  S.Struct({ _tag: S.Literal("Error"), message: S.String }),
]);
type Surface = typeof Surface.Type;

const Message = UiSchema.TaggedEnum({
  ReceivedSurface: { surface: Surface },
  TriggeredAction: { intent: ActionIntent },
});
type Message = typeof Message.Type;

const Model = S.Struct({ surface: Surface });
type Model = typeof Model.Type;

const stateView = (
  message: string,
  isError: boolean,
  h: Html.H<Message>,
): View.Content<Message> => {
  const el = h.div.class("mcp-app-state");
  return (isError ? el.attr("role", "alert") : el).children(message);
};

const McpApp = Html.component({
  name: "McpApp",
  model: Model,
  message: Message,
  events: ActionIntent,
}).make({
  init: () => ({ surface: { _tag: "Waiting" as const } }),
  update: ($, message) =>
    Message.match(message, {
      ReceivedSurface: ({ surface }) => ({ surface }),
      TriggeredAction: ({ intent }) => $.emit(intent),
    }),
  view: (h, model) => {
    if (model.surface._tag === "Waiting")
      return stateView("Waiting for a validated render_ui result…", false, h);
    if (model.surface._tag === "Error") return stateView(model.surface.message, true, h);
    return render(
      {
        spec: model.surface.spec,
        registry: foldworksRegistry<Message>(),
        toMessage: (intent) => Message.TriggeredAction({ intent }),
        renderError: (message, builder) => stateView(message, true, builder),
      },
      h,
    );
  },
});

const root = document.getElementById("mcp-app-root");
if (root === null) throw new Error("Missing #mcp-app-root.");

let app: Awaited<ReturnType<typeof connectMcpApp>> | undefined;

const scope = Effect.runSync(Scope.make());
const sendSurface = (surface: Surface) => {
  mountedRoot.send(Message.ReceivedSurface({ surface }));
};

const mountedRoot = await Effect.runPromise(
  BrowserHost.mountEffect(McpApp, {}, root, {
    head: false,
    onEmit: (intent) => {
      if (app === undefined) return;
      void sendActionIntent(app, intent).catch((error: unknown) => {
        sendSurface({
          _tag: "Error",
          message: error instanceof Error ? error.message : "Could not send action intent.",
        });
      });
    },
  }).pipe(Effect.provideService(Scope.Scope, scope)),
);

void connectMcpApp({
  catalog: releaseCatalog,
  name: "Foldworks generative UI",
  version: "0.1.0",
  onSpec: (spec) => {
    sendSurface({ _tag: "Ready", spec });
  },
  onError: (message) => {
    sendSurface({ _tag: "Error", message });
  },
  onTeardown: () => {
    void Effect.runPromise(Scope.close(scope, Exit.void));
  },
})
  .then((connected) => {
    app = connected;
  })
  .catch((error: unknown) => {
    sendSurface({
      _tag: "Error",
      message: error instanceof Error ? error.message : "Could not connect to the MCP host.",
    });
  });
