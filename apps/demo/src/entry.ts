import { Effect, Layer } from "effect";
import { Router } from "effect/ui";
import { BrowserHost, BrowserRouter } from "effect/ui/html";

import { App, AppRoute } from "./main";

const container = document.getElementById("root");
if (container === null) throw new Error("Missing #root container.");

const routerLayer = BrowserRouter.layer({ routes: AppRoute });
const appLayer = BrowserHost.mount(App, Router.props(AppRoute), container).pipe(
  Layer.provide(routerLayer),
);

Effect.runFork(Layer.launch(appLayer));
