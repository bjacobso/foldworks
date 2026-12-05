import { Effect } from "effect";
import type { Analysis } from "./analysis.js";
import { defineHostCommand } from "./host-command.js";
import { FormaHost, call, closeValueSession } from "./host.js";
import { Message } from "./message.js";
import { startRun, resumeRun, type RunOutcome } from "./run.js";

export const BeginRun = defineHostCommand(
  "RunFormaWithApproval",
  ({ basis, token }: { basis: Analysis; token: number }) =>
    startRun(basis, token).pipe(
      Effect.map((outcome) => Message.Ran({ outcome })),
      Effect.catch((reason) => Effect.succeed(Message.FailedRun({ token, reason }))),
    ),
);

export const ResumeRun = defineHostCommand(
  "ResumeApprovedFormaCall",
  ({ run, basis, allow }: { run: RunOutcome; basis: Analysis; allow: boolean }) =>
    resumeRun(run, basis, allow).pipe(
      Effect.map((outcome) => Message.Ran({ outcome })),
      Effect.catch((reason) => Effect.succeed(Message.FailedRun({ token: run.token, reason }))),
    ),
);

export const AbortRun = defineHostCommand(
  "AbortSupersededFormaRun",
  ({ run }: { run: RunOutcome }) =>
    Effect.gen(function* () {
      const service = yield* FormaHost;
      const { host } = service;
      if (run.call !== null)
        yield* call(() =>
          host.abortEvaluation({
            sessionId: run.sessionId,
            evaluationId: run.call!.evaluationId,
            reason: "The program changed.",
          }),
        ).pipe(Effect.ignore);
      yield* closeValueSession(service, run.sessionId).pipe(Effect.ignore);
      return Message.ReleasedAnalysis();
    }),
);
