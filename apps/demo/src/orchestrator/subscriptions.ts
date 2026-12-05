import { Stream } from "effect";
import { Subscription } from "effect/ui";
import { Message } from "./message";
import type { Model } from "./model";

/** A fixture clock advances every active thread independently, including folded threads. */
export const subscriptions = (model: Model): ReadonlyArray<Subscription.Subscription<Message>> => {
  const running = Object.values(model.threads).some(
    (thread) => thread.agent.runState._tag === "Streaming",
  );
  if (!running) return [];
  return [
    Subscription.make("orchestrator:fixtureClock", running, () =>
      Stream.tick("180 millis").pipe(Stream.map(() => Message.AdvancedRuns())),
    ),
  ];
};
