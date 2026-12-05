import { Schema as S } from "effect";
import { UiSchema } from "effect/ui";

import { Sorting } from "./model";

export const Message = UiSchema.TaggedEnum({
  ChangedQuery: { query: S.String },
  ChangedSelection: { rowIds: S.Array(S.String) },
  ChangedSorting: { sorting: S.Option(Sorting) },
  ChangedDensity: { density: S.Literals(["Compact", "Comfortable"]) },
  ClearedSelection: {},
  ClickedExport: {},
  ClickedCreate: {},
  ClickedRowActions: { rowId: S.String },
});
export type Message = typeof Message.Type;
