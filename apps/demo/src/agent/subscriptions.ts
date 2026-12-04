import { Stream } from "effect";
import { Subscription } from "effect/ui";
import { Agent } from "@foldworks/agent";

import { scenarioStream } from "./scenario";

export const subscriptions = (
  model: Agent.Model,
): ReadonlyArray<Subscription.Subscription<Agent.Message>> => {
  if (model.runState._tag !== "Streaming") return [];
  const { runId, segment } = model.runState;
  const modelId = model.selectedModel;
  return [
    Subscription.make(
      "agentStream",
      [runId, segment, modelId] as const,
      ([nextRunId, nextSegment, nextModelId]) =>
        scenarioStream(nextSegment, nextRunId, nextModelId).pipe(
          Stream.map((envelope) => Agent.Message.ReceivedStreamEvent({ envelope })),
        ),
    ),
  ];
};
