import { Stream } from "effect";
import { Subscription } from "effect/ui";

import { QueryBuilder } from "@foldworks/query-builder";

import { Message } from "./message";
import type { Model } from "./model";

export const subscriptions = (model: Model): ReadonlyArray<Subscription.Subscription<Message>> =>
  QueryBuilder.subscriptions(model.builder).map((sub) =>
    Subscription.make(
      `query-builder:${sub.key}`,
      Stream.map(sub.stream, (message) => Message.GotQueryBuilderMessage({ message })),
    ),
  );
