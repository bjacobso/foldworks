import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import * as Dialog from "./dialog";

export * from "./dialog";

/** Styled side sheet backed by `Dialog.view` anchored to the right by default. */
export const view = <Message, R = never>(
  config: Dialog.ViewConfig<Message, R>,
  h: Html.H<Message>,
): View.Content<Message, R> =>
  Dialog.view({ ...config, placement: config.placement ?? "right" }, h);
