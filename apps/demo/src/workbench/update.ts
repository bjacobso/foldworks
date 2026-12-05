import { Effect, Option } from "effect";
import { Command } from "effect/ui";
import { DataGrid } from "@foldworks/data-grid";
import { ValueTree } from "@foldworks/ui";

import { commitProposal, Proposal } from "./domain";
import { Message } from "./message";
import { initRecord, type Model } from "./model";
import { loadMore, recordNodes } from "./record";

type UpdateReturn = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Command<Message>> | undefined;
}>;

const FocusInspector = Command.make("FocusWorkerInspector", {}, () =>
  Effect.promise(
    () =>
      new Promise<ReturnType<typeof Message.CompletedFocus>>((resolve) => {
        requestAnimationFrame(() => {
          document.getElementById("worker-inspector-heading")?.focus({ preventScroll: true });
          resolve(Message.CompletedFocus());
        });
      }),
  ),
);

const Commit = Command.make(
  "CommitWorkerProposal",
  { args: { proposal: Proposal } },
  ({ proposal }) =>
    Effect.promise(async () => {
      try {
        return Message.CompletedApply({
          snapshot: Option.some(await commitProposal(proposal)),
          error: "",
        });
      } catch (error) {
        return Message.CompletedApply({
          snapshot: Option.none(),
          error:
            error instanceof Error ? error.message : "The change could not be saved. Try again.",
        });
      }
    }),
);

// This grid is read-only; workbench proposals use their own application commands.
const foldGrid = (model: Model, childMessage: DataGrid.Message): UpdateReturn => {
  const result = DataGrid.update(model.grid, childMessage);
  return {
    model: { ...model, grid: result.model },
    commands: result.commands?.map((command) =>
      Command.map(command, (message) => Message.GotGridMessage({ message })),
    ),
  };
};

const foldRecord = (model: Model, childMessage: ValueTree.Message): UpdateReturn => {
  const result = ValueTree.update(model.record, childMessage, { nodes: recordNodes(model) });
  // The record is read where it lives; a request only widens what has loaded.
  const loaded =
    result.outMessage === undefined ? model.loaded : loadMore(model.loaded, result.outMessage);
  return {
    model: { ...model, record: result.model, loaded },
    commands: result.commands?.map((command) =>
      Command.map(command, (message) => Message.GotRecordMessage({ message })),
    ),
  };
};

export const update = (model: Model, message: Message): UpdateReturn => {
  const worker = model.snapshot.workers.find((item) => item.id === model.selectedId);
  const proposal = Option.getOrUndefined(model.proposal);
  const result: UpdateReturn = Message.match(message, {
    CompletedFocus: () => ({ model }),
    GotGridMessage: ({ message: gridMessage }) => foldGrid(model, gridMessage),
    GotRecordMessage: ({ message: recordMessage }) => foldRecord(model, recordMessage),
    SelectedWorker: ({ id, panel }) =>
      model.applying ||
      proposal !== undefined ||
      !model.snapshot.workers.some((item) => item.id === id)
        ? { model }
        : {
            model: {
              ...model,
              ...(id === model.selectedId ? {} : initRecord()),
              selectedId: id,
              panel,
              error: "",
            },
          },
    OpenedPanel: ({ panel }) =>
      model.applying || proposal !== undefined || !worker || panel === "Preview"
        ? { model }
        : { model: { ...model, panel, error: "" } },
    ChangedState: ({ value }) => {
      if (model.applying || model.panel !== "Edit" || model.storageError || !worker) {
        return { model };
      }
      if (value !== "NY" && value !== "CA" && value !== "TX") {
        return { model };
      }
      const nextProposal: Option.Option<Proposal> =
        value === worker.state
          ? Option.none()
          : Option.some({
              workerId: worker.id,
              basis: model.snapshot.revision,
              before: worker.state,
              after: value,
            });
      return {
        model: {
          ...model,
          error: "",
          proposal: nextProposal,
        },
      };
    },
    Previewed: (): UpdateReturn =>
      !proposal || model.panel !== "Edit" || model.applying
        ? { model }
        : {
            model: {
              ...model,
              panel: "Preview",
              announcement: "Preview ready. No changes have been applied.",
            },
          },
    Discarded: (): UpdateReturn =>
      model.applying
        ? { model }
        : {
            model: {
              ...model,
              proposal: Option.none(),
              panel: "Overview",
              error: "",
              announcement: "Proposed change discarded. Saved values are unchanged.",
            },
          },
    Applied: () =>
      !proposal || model.applying || model.storageError || model.panel !== "Preview"
        ? { model }
        : {
            model: { ...model, applying: true, error: "", announcement: "Applying change…" },
            commands: [Commit.make({ proposal })],
          },
    CompletedApply: ({ snapshot, error }): UpdateReturn =>
      !model.applying
        ? { model }
        : Option.match(snapshot, {
            onNone: () => ({ model: { ...model, applying: false, error, announcement: error } }),
            onSome: (nextSnapshot) => ({
              model: {
                ...model,
                snapshot: nextSnapshot,
                applying: false,
                proposal: Option.none(),
                panel: "History",
                error: "",
                announcement:
                  "Change applied and saved locally. Worker state, open tasks, and history are updated.",
              },
            }),
          }),
  });
  return result.model.panel !== model.panel || result.model.selectedId !== model.selectedId
    ? { ...result, commands: [...(result.commands ?? []), FocusInspector.make()] }
    : result;
};
