import { Effect, Option } from "effect";
import { Command } from "effect/ui";
import { PdfViewer } from "@foldworks/pdf-viewer";
import * as Graph from "@foldworks/diagram/graph";
import { graphDocument, sample } from "./fixture";
import { Message } from "./message";
import type { Model } from "./model";

type UpdateReturn = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Command<Message>> | undefined;
}>;

const GenerateSample = Command.make("GenerateDocumentAnalysisSample", {}, () =>
  sample.pipe(
    Effect.map(Message.GotSample),
    Effect.catchCause((cause) => Effect.succeed(Message.FailedSample({ reason: String(cause) }))),
  ),
);

const viewer = (model: Model, message: PdfViewer.Message): UpdateReturn => {
  const result = PdfViewer.update(model.viewer, message);
  return {
    model: { ...model, viewer: result.model },
    commands: (result.commands ?? []).map((command) =>
      Command.map(command, (childMessage) => Message.GotViewerMessage({ message: childMessage })),
    ),
  };
};

const graph = (model: Model, message: Graph.Message): UpdateReturn => {
  const result = Graph.update(model.graph, message, graphDocument);
  const nextModel: Model = {
    ...model,
    graph: result.model,
    announcement:
      result.outMessage === undefined
        ? model.announcement
        : result.outMessage._tag === "ClearedSelection"
          ? "Cleared selection"
          : `${result.outMessage._tag}: ${result.outMessage.id}`,
  };
  return {
    model: nextModel,
    commands: (result.commands ?? []).map((command) =>
      Command.map(command, (childMessage) => Message.GotGraphMessage({ message: childMessage })),
    ),
  };
};

export const update = (model: Model, message: Message): UpdateReturn =>
  Message.match(message, {
    Initialize: () =>
      model.viewer.document._tag === "Empty"
        ? { model, commands: [GenerateSample.make()] }
        : { model },
    GotSample: ({ bytesBase64, regions }) => {
      const opened = viewer(
        { ...model, regions },
        PdfViewer.Message.RequestedLoadBytes({ name: "synthetic-agreement.pdf", bytesBase64 }),
      );
      const fitted = graph(opened.model, Graph.Message.RequestedFit());
      return {
        model: fitted.model,
        commands: [...(opened.commands ?? []), ...(fitted.commands ?? [])],
      };
    },
    FailedSample: ({ reason }) => ({ model: { ...model, error: reason } }),
    GotViewerMessage: ({ message }) => viewer(model, message),
    GotGraphMessage: ({ message }) => graph(model, message),
    ChangedCitationOpen: ({ open }) => ({ model: { ...model, citationOpen: open } }),
    OpenedQuote: () => viewer({ ...model, selectedKey: "quote" }, PdfViewer.scrollTo("quote")),
    SelectedRange: ({ key }) => ({
      model: { ...model, selectedKey: key, announcement: `Selected ${key}` },
    }),
    SelectedPdfText: ({ selection }) => ({
      model: {
        ...model,
        selectedText: selection.text,
        announcement: `Selected text on ${selection.regions.length} page(s).`,
      },
    }),
    ChangedDiffMode: ({ mode }) => ({ model: { ...model, diffMode: mode } }),
    ShowNeighborhood: () =>
      graph(model, Graph.Message.ChangedNeighborhood({ id: Option.some("article"), hops: 0 })),
  });
