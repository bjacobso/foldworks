import { Stream } from "effect";
import { Subscription } from "effect/ui";

import { Message } from "./message";
import type { Model } from "./model";

export const subscriptions = (
  model: Model,
): ReadonlyArray<Subscription.Subscription<Message> | false> => [
  model.resizeState._tag === "Resizing" &&
    Subscription.make(
      "columnResize",
      Stream.merge(
        Stream.fromEventListener<PointerEvent>(document, "pointermove").pipe(
          Stream.map((event) => Message.MovedColumnResize({ screenX: event.clientX })),
        ),
        Stream.fromEventListener<PointerEvent>(document, "pointerup").pipe(
          Stream.map(() => Message.FinishedColumnResize()),
        ),
      ),
    ),
];
