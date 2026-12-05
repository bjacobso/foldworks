import { Effect, Option } from "effect";
import { Command } from "effect/ui";
import { PdfViewer } from "@foldworks/pdf-viewer";

import { generateSamplePdf, sampleName } from "./fixture";
import { Message } from "./message";
import type { Model } from "./model";

type UpdateReturn = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Command<Message>> | undefined;
}>;

const GenerateSample = Command.make("GeneratePdfViewerSample", {}, () =>
  generateSamplePdf.pipe(
    Effect.map((bytes) =>
      Message.GotViewerMessage({ message: PdfViewer.loadBytes(sampleName, bytes) }),
    ),
    Effect.catch((error) =>
      Effect.succeed(Message.FailedGenerateSample({ reason: error.message })),
    ),
  ),
);

const foldViewer = (model: Model, childMessage: PdfViewer.Message): UpdateReturn => {
  const result = PdfViewer.update(model.viewer, childMessage);
  return {
    model: { ...model, viewer: result.model },
    commands: result.commands?.map((command) =>
      Command.map(command, (message) => Message.GotViewerMessage({ message })),
    ),
  };
};

export const update = (model: Model, message: Message): UpdateReturn =>
  Message.match(message, {
    GotViewerMessage: ({ message: childMessage }) => foldViewer(model, childMessage),
    RequestedSample: () => ({
      model: { ...model, selectedKey: Option.none(), generateError: "" },
      commands: [GenerateSample.make()],
    }),
    FailedGenerateSample: ({ reason }) => ({ model: { ...model, generateError: reason } }),
    // Clicking a box on the page toggles its selection; the list keeps in sync.
    ClickedOverlay: ({ key }) => ({
      model: {
        ...model,
        selectedKey: Option.contains(model.selectedKey, key) ? Option.none() : Option.some(key),
      },
    }),
    // Choosing a field in the list selects it and scrolls the PDF to its widget.
    SelectedField: ({ key }) => {
      const selected = { ...model, selectedKey: Option.some(key), showOverlays: true };
      return foldViewer(selected, PdfViewer.scrollTo(key));
    },
    ChangedStatusFilter: ({ filter }) => ({ model: { ...model, statusFilter: filter } }),
    ToggledOverlays: ({ isVisible }) => ({ model: { ...model, showOverlays: isVisible } }),
  });
