import { Effect } from "effect";
import type { Analysis } from "./analysis.js";
import { previewEdit, type Script } from "./edits.js";
import { defineHostCommand } from "./host-command.js";
import { Message } from "./message.js";

export const PrepareEdit = defineHostCommand(
  "PreviewFormaStructuralEdit",
  ({
    basis,
    script,
    title,
    proposer,
    token,
    direct,
  }: {
    basis: Analysis;
    script: typeof Script.Type;
    title: string;
    proposer: string;
    token: number;
    direct: boolean;
  }) =>
    previewEdit(basis, script, title, proposer, token).pipe(
      Effect.map((proposal) => Message.PreparedEdit({ proposal, direct })),
      Effect.catch((reason) => Effect.succeed(Message.FailedEdit({ token, reason }))),
    ),
);
