import { Effect, Layer, Schema as S } from "effect";
import { BrowserHost, Html } from "effect/ui/html";
import { TsLanguageHost } from "@formalang/host/ts-host";
import { Workspace } from "./workbench/index";
import { projects } from "./projects";

const App = Html.component({
  name: "FormaWorkbench",
  model: Workspace.Model as unknown as S.Codec<Workspace.Model>,
  message: Workspace.Message as unknown as S.Codec<Workspace.Message>,
}).make({
  init: ($) => {
    const next = Workspace.init({
      id: "workbench",
      projects,
      project: new URLSearchParams(window.location.search).get("project") ?? projects[0]!.id,
    });
    const commands = Workspace.toUiCommands(next.commands);
    return commands.length > 0 ? $.set(next.model).run(...commands) : $.set(next.model);
  },
  update: ($, message) => {
    const next = Workspace.update($.model, message);
    const commands = Workspace.toUiCommands(next.commands);
    return commands.length > 0 ? $.set(next.model).run(...commands) : $.set(next.model);
  },
  view: (h, model) => Workspace.view(model, h),
});

const container = document.getElementById("root");
if (container === null) throw new Error("Missing #root container.");

const hostLayer = Workspace.RunHostCommand.layer.pipe(
  Layer.provide(Workspace.layer(new TsLanguageHost(), projects)),
);
const appLayer = BrowserHost.mount(App, {}, container).pipe(Layer.provide(hostLayer));

Effect.runFork(Layer.launch(appLayer));
