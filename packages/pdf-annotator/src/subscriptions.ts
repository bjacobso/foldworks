import { Stream } from "effect";
import { Subscription } from "effect/ui";

import * as DragAndDrop from "./drag";
import { Message } from "./message";
import type { Model } from "./model";

export const subscriptions = (model: Model): ReadonlyArray<Subscription.Subscription<Message>> => [
  ...DragAndDrop.subscriptions(model.dragAndDrop, (message) => Message.GotDragMessage({ message })),
  ...(model.resizeState._tag === "Resizing"
    ? [
        Subscription.make(`pdf-annotator:${model.id}:resize`, true, () =>
          Stream.suspend(() => {
            if (typeof document === "undefined") return Stream.empty;
            return Stream.merge(
              Stream.fromEventListener<PointerEvent>(document, "pointermove").pipe(
                Stream.map((event) =>
                  Message.MovedResize({
                    screenX: event.clientX,
                    screenY: event.clientY,
                  }),
                ),
              ),
              Stream.fromEventListener<PointerEvent>(document, "pointerup").pipe(
                Stream.map(() => Message.FinishedResize()),
              ),
            );
          }),
        ),
      ]
    : []),
];
