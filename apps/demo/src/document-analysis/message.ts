import { Schema as S } from "effect";
import { UiSchema } from "effect/ui";
import { PdfViewer } from "@foldworks/pdf-viewer";
import { PdfTextRegion, PdfTextSelection } from "@foldworks/pdf";
import * as Graph from "@foldworks/diagram/graph";

export const Message = UiSchema.TaggedEnum({
  Initialize: {},
  GotSample: { bytesBase64: S.String, regions: S.Array(PdfTextRegion) },
  FailedSample: { reason: S.String },
  GotViewerMessage: { message: PdfViewer.Message },
  GotGraphMessage: { message: Graph.Message },
  ChangedCitationOpen: { open: S.Boolean },
  OpenedQuote: {},
  SelectedRange: { key: S.String },
  SelectedPdfText: { selection: PdfTextSelection },
  ChangedDiffMode: { mode: S.Literals(["inline", "split"]) },
  ShowNeighborhood: {},
});
export type Message = typeof Message.Type;
