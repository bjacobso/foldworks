import type { Subscription } from "effect/ui";

import { Diagram } from "@foldworks/diagram";

import { Message } from "./message";
import type { Model } from "./model";

export const subscriptions = (model: Model): ReadonlyArray<Subscription.Subscription<Message>> =>
  Diagram.subscriptions(model.canvas, (message) => Message.GotCanvasMessage({ message }));
