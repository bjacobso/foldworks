import { Schema as S } from "effect";
import { Head } from "effect/ui";
import { Html } from "effect/ui/html";

import { readSnapshot } from "./workbench/domain";
import { readThemeState } from "./theme";
import { readPersistedWorkspace } from "./document-storage";
import { Message } from "./app/message";
import { init as initModel, Model } from "./app/model";
import { AppRoute, demoFromRoute } from "./app/route";
import { subscriptions } from "./app/subscriptions";
import { enterRoute, update, type UpdateReturn } from "./app/update";
import { documentTitle, view } from "./app/view";

export { AppRoute, Message, Model, subscriptions, update, view };

export const init = (route: AppRoute): UpdateReturn =>
  enterRoute(initModel(route, readThemeState(), readPersistedWorkspace(), readSnapshot()));

export const App = Html.component({
  name: "FoldworksDemo",
  props: S.Struct({ route: AppRoute }),
  model: Model as unknown as S.Codec<Model>,
  message: Message as unknown as S.Codec<Message>,
}).make({
  init: ($) => {
    const next = init($.props.route);
    return next.commands !== undefined && next.commands.length > 0
      ? $.set(next.model).run(...next.commands)
      : $.set(next.model);
  },
  update: ($, message) => {
    const next = update($.model, message);
    const step =
      next.commands !== undefined && next.commands.length > 0
        ? $.set(next.model).run(...next.commands)
        : $.set(next.model);
    return next.model.revision !== $.model.revision ? step.viewTransition() : step;
  },
  subscriptions: ({ model }) => subscriptions(model),
  head: ({ model }) => [Head.title(documentTitle(demoFromRoute(model.route)))],
  view: (h, model) => view(model, h),
});
