import { Effect, Schema as S } from "effect";
import { Command } from "effect/ui";
import { explorers } from "./explorer";
import { Message } from "./message";
import type { Model } from "./model";

type UpdateReturn = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Command<Message>> | undefined;
}>;

const ScrollToSection = Command.make("ScrollToSection", { args: { id: S.String } }, ({ id }) =>
  Effect.sync(() => {
    if (typeof document !== "undefined") {
      document.getElementById(id)?.scrollIntoView({ block: "start" });
    }
    return Message.CompletedJump();
  }),
);

export const update = (model: Model, message: Message): UpdateReturn =>
  Message.match(message, {
    Searched: ({ query }) => ({ model: { ...model, query } }),
    FilteredModules: ({ query }) => ({ model: { ...model, moduleQuery: query } }),
    SelectedExplorer: ({ id }) => ({ model: { ...model, explorer: id, events: [] } }),
    SentEvent: ({ event }) => ({
      model: explorers.find((item) => item.id === model.explorer)?.events.includes(event)
        ? { ...model, events: [...model.events, event] }
        : model,
    }),
    Reset: () => ({ model: { ...model, events: [] } }),
    JumpedTo: ({ id }) => ({ model, commands: [ScrollToSection.make({ id })] }),
    CompletedJump: () => ({ model }),
  });
