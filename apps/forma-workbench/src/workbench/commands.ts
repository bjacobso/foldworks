// The language host's work, as host commands. Each one reads the
// `FormaHost` resource and answers with a message.

import { Duration, Effect } from "effect";

import type { CodeEditor } from "@foldworks/code-editor";
import { analyzeProgram } from "./analysis.js";
import type { Document, OutlineRow } from "./document.js";
import { defineHostCommand } from "./host-command.js";
import { FormaHost, call, required, closeValueSession } from "./host.js";
import { Message } from "./message.js";
import { readSource } from "./source.js";
import { valueChildren } from "./values.js";

/** How long typing must pause before the program is analyzed. */
export const ANALYSIS_DELAY = Duration.millis(120);

/** Reads a program's source as outline rows, with ids for every node. */
export const ReadProgram = defineHostCommand("ReadFormaProgram", ({ source }: { source: string }) =>
  Effect.gen(function* () {
    const { host, config } = yield* FormaHost;
    const sourceToOutline = yield* required(host, "sourceToOutline");
    const read = yield* call(() => sourceToOutline({ sourceId: config.sourceId, source }));
    return Message.LoadedProgram({
      document: { revision: 0, source, identity: read.identity },
      rows: read.items,
    });
  }).pipe(Effect.catch((reason) => Effect.succeed(Message.FailedProgram({ reason })))),
);

/** Waits for typing to pause, then asks for an analysis of a revision. */
export const ScheduleAnalysis = defineHostCommand(
  "ScheduleFormaAnalysis",
  ({ revision }: { revision: number }) =>
    Effect.sleep(ANALYSIS_DELAY).pipe(Effect.as(Message.AnalysisDue({ revision }))),
);

/** Prints a revision of the outline against the previous document and analyzes it. */
export const AnalyzeProgram = defineHostCommand(
  "AnalyzeFormaProgram",
  (input: {
    revision: number;
    rows: ReadonlyArray<typeof OutlineRow.Type>;
    base: Document | null;
  }) =>
    analyzeProgram(input).pipe(
      Effect.map((analysis) => Message.Analyzed({ analysis })),
      Effect.catch((reason) =>
        Effect.succeed(Message.FailedAnalysis({ revision: input.revision, reason })),
      ),
    ),
);

/** Releasing an analysis releases all its retained values, including nested handles. */
export const ReleaseAnalysis = defineHostCommand(
  "ReleaseFormaAnalysis",
  ({ sessionId }: { sessionId: string }) =>
    Effect.gen(function* () {
      const service = yield* FormaHost;
      yield* closeValueSession(service, sessionId).pipe(Effect.ignore);
      return Message.ReleasedAnalysis();
    }),
);

export const LoadValue = defineHostCommand(
  "LoadFormaValue",
  ({ sessionId, id }: { sessionId: string; id: string }) =>
    Effect.gen(function* () {
      const { host } = yield* FormaHost;
      const result = yield* call(() =>
        host.projectValue({ sessionId, valueRef: id, projections: ["summary"] }),
      );
      if (result.diagnostics.length > 0)
        return Message.FailedValue({
          sessionId,
          reason: result.diagnostics.map((d) => d.message).join("; "),
        });
      return Message.LoadedValue({ sessionId, id, nodes: valueChildren(result.value, id) });
    }).pipe(Effect.catch((reason) => Effect.succeed(Message.FailedValue({ sessionId, reason })))),
);

export const ParseSource = defineHostCommand(
  "ReadEditedFormaSource",
  ({
    expected,
    source,
    base,
  }: {
    expected: CodeEditor.DocumentVersion;
    source: string;
    base: Document;
  }) =>
    Effect.sleep(ANALYSIS_DELAY).pipe(
      Effect.andThen(readSource(source, base)),
      Effect.map((result) => Message.ReadSource({ expected, ...result })),
      Effect.catch((reason) => Effect.succeed(Message.FailedProgram({ reason }))),
    ),
);
