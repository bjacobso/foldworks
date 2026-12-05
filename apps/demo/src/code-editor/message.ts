import { Schema as S } from "effect";
import { UiSchema } from "effect/ui";
import { CodeEditor } from "@foldworks/code-editor";
import { Tree, Workspace } from "@foldworks/ui";

export const Message = UiSchema.TaggedEnum({
  Navigator: { message: Workspace.Message },
  FileTree: { message: Tree.Message },
  Workspace: { message: Workspace.Message },
  ArrangeDocuments: {},
  Editor: { message: CodeEditor.Message },
  Reference: { message: CodeEditor.Message },
  LoadSample: { languageId: S.String },
  ToggleWrapping: {},
  ToggleReadOnly: {},
  Save: {},
  SelectSetting: { name: S.String },
});
export type Message = typeof Message.Type;
