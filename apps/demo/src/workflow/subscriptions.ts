import type { Subscription } from "effect/ui";

import { Workflow } from "@foldworks/workflow";

import { Message } from "./message";
import type { Model } from "./model";

export const subscriptions = (model: Model): ReadonlyArray<Subscription.Subscription<Message>> =>
  Workflow.subscriptions(model.workflow, (message) => Message.GotWorkflowMessage({ message }));
