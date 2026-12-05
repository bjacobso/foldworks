import type { Subscription } from "effect/ui";

import { dragSubscriptions } from "./interaction";
import { Message } from "./message";
import type { Model } from "./model";

export const subscriptions = (model: Model): ReadonlyArray<Subscription.Subscription<Message>> =>
  dragSubscriptions(model.interaction, (message) => Message.GotInteractionMessage({ message }));
