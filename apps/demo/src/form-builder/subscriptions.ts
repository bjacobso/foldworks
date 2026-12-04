import type { Subscription } from "effect/ui";

import { FormBuilder } from "@foldworks/form-builder";

import { Message } from "./message";
import type { Model } from "./editor-model";

export const subscriptions = (model: Model): ReadonlyArray<Subscription.Subscription<Message>> =>
  FormBuilder.subscriptions(model.interaction, (message) =>
    Message.GotInteractionMessage({ message }),
  );
