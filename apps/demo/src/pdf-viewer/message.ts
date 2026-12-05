import { Schema as S } from "effect";
import { UiSchema } from "effect/ui";
import { PdfViewer } from "@foldworks/pdf-viewer";

import { StatusFilter } from "./model";

export const Message = UiSchema.TaggedEnum({
  GotViewerMessage: { message: PdfViewer.Message },
  RequestedSample: {},
  FailedGenerateSample: { reason: S.String },
  ClickedOverlay: { key: S.String },
  SelectedField: { key: S.String },
  ChangedStatusFilter: { filter: StatusFilter },
  ToggledOverlays: { isVisible: S.Boolean },
});
export type Message = typeof Message.Type;
