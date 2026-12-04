import type { Subscription } from "effect/ui";
import * as Graph from "@foldworks/diagram/graph";
import type { Model } from "./model";
import { Message } from "./message";

export const subscriptions = (model: Model): ReadonlyArray<Subscription.Subscription<Message>> =>
  Graph.subscriptions(model.graph, (message) => Message.GotGraphMessage({ message }));
