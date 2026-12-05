import { Effect, Option, Schema as S } from "effect";
import { Command, UiStruct } from "effect/ui";

import { DataGrid } from "@foldworks/data-grid";

import { Message } from "./message";
import type { Model } from "./model";
import { Person } from "./rows";

export type UpdateReturn = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Issued<Message, never, any, any>>;
}>;

// This demo owns its rows. A real host would call its persistence service here.
const Save = Command.make("SaveDemoGridEdits", { args: DataGrid.Submission.fields }, (submission) =>
  Effect.sleep("400 millis").pipe(Effect.as(Message.CompletedSave(submission))),
);

const foldGrid = (model: Model, gridMessage: DataGrid.Message): UpdateReturn => {
  const result = DataGrid.update(model.grid, gridMessage);
  const nextModel = UiStruct.evolve(model, { grid: result.model });
  const mappedCommands: Array<Command.Issued<Message, never, any, any>> = (
    result.commands ?? []
  ).map((cmd) => Command.map(cmd, (message) => Message.GotGridMessage({ message })));
  if (result.outMessage !== undefined) {
    mappedCommands.push(
      Save.make({
        batchId: result.outMessage.batchId,
        edits: result.outMessage.edits,
      }),
    );
  }
  return mappedCommands.length > 0
    ? { model: nextModel, commands: mappedCommands }
    : { model: nextModel };
};

const foldCoverageGrid = (model: Model, gridMessage: DataGrid.Message): UpdateReturn => {
  const result = DataGrid.update(model.coverage.grid, gridMessage);
  const nextModel = UiStruct.evolve(model, {
    coverage: (coverage) => ({ ...coverage, grid: result.model }),
  });
  const mappedCommands = (result.commands ?? []).map((cmd) =>
    Command.map(cmd, (message) => Message.GotCoverageGridMessage({ message })),
  );
  return mappedCommands.length > 0
    ? { model: nextModel, commands: mappedCommands }
    : { model: nextModel };
};

export const update = (model: Model, message: Message): UpdateReturn =>
  Message.match(message, {
    GotGridMessage: ({ message: gridMessage }) => foldGrid(model, gridMessage),
    GotCoverageGridMessage: ({ message: gridMessage }) => foldCoverageGrid(model, gridMessage),
    ChangedCoverageSearch: ({ search }) => ({
      model: UiStruct.evolve(model, { coverage: (coverage) => ({ ...coverage, search }) }),
    }),
    ToggledCoverageGaps: ({ gapsOnly }) => ({
      model: UiStruct.evolve(model, { coverage: (coverage) => ({ ...coverage, gapsOnly }) }),
    }),
    ChangedEditingMode: ({ mode }) =>
      model.grid.drafts.length ||
      Option.isSome(model.grid.activeEdit) ||
      Option.isSome(model.grid.pendingSubmission)
        ? { model }
        : { model: { ...model, grid: { ...model.grid, editingMode: mode } } },
    CompletedSave: ({ batchId, edits }) => {
      if (Option.getOrUndefined(model.grid.pendingSubmission)?.batchId !== batchId)
        return { model };
      const rows = model.rows.map((row) =>
        S.decodeUnknownSync(Person)(
          edits
            .filter((edit) => edit.rowId === row.id)
            .reduce((row, edit) => ({ ...row, [edit.columnId]: edit.value }), row),
        ),
      );
      return foldGrid(
        { ...model, rows },
        DataGrid.Message.CompletedSave({ batchId, accepted: edits, rejected: [] }),
      );
    },
  });
