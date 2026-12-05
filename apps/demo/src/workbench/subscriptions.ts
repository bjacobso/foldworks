import { Stream } from "effect";
import { Subscription } from "effect/ui";
import { DataGrid } from "@foldworks/data-grid";
import { Message } from "./message";
import type { Model } from "./model";

// The workbench and standalone grid coexist in the same application.
export const subscriptions = (
  model: Model,
): ReadonlyArray<Subscription.Subscription<Message> | false> => [
  model.grid.resizeState._tag === "Resizing" &&
    Subscription.make(
      "workerColumnResize",
      Stream.suspend(() => {
        if (typeof document === "undefined") return Stream.empty;
        return Stream.merge(
          Stream.fromEventListener<PointerEvent>(document, "pointermove").pipe(
            Stream.map((event) =>
              Message.GotGridMessage({
                message: DataGrid.Message.MovedColumnResize({ screenX: event.clientX }),
              }),
            ),
          ),
          Stream.fromEventListener<PointerEvent>(document, "pointerup").pipe(
            Stream.map(() =>
              Message.GotGridMessage({
                message: DataGrid.Message.FinishedColumnResize(),
              }),
            ),
          ),
        );
      }),
    ),
];
