import { Stream } from "effect";
import { Subscription } from "effect/ui";

import { DataGrid } from "@foldworks/data-grid";

import { Message } from "./message";
import type { Model } from "./model";

const liftGridSubscriptions = (
  prefix: string,
  subs: ReadonlyArray<Subscription.Subscription<DataGrid.Message> | false>,
  toParentMessage: (message: DataGrid.Message) => Message,
): ReadonlyArray<Subscription.Subscription<Message>> =>
  subs.flatMap((sub) =>
    sub === false
      ? []
      : [Subscription.make(`${prefix}:${sub.key}`, Stream.map(sub.stream, toParentMessage))],
  );

// Both grids lift the same child subscriptions, so their keys are prefixed to stay unique.
export const subscriptions = (model: Model): ReadonlyArray<Subscription.Subscription<Message>> => [
  ...liftGridSubscriptions("worksheet", DataGrid.subscriptions(model.grid), (message) =>
    Message.GotGridMessage({ message }),
  ),
  ...liftGridSubscriptions("coverage", DataGrid.subscriptions(model.coverage.grid), (message) =>
    Message.GotCoverageGridMessage({ message }),
  ),
];
