import { Command } from "effect/ui";
import { CodeEditor } from "@foldworks/code-editor";
import { Tree, Workspace } from "@foldworks/ui";
import { Message } from "./message";
import { jsonSample, typescriptSample, type Model } from "./model";
import { ConfigurationEditor, yamlSample } from "./configuration";

export type Result = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Command<Message>> | undefined;
}>;

const mapCommands = <ChildMessage>(
  commands:
    | ReadonlyArray<Command.Issued<ChildMessage, never, any, any> | Command.Command<ChildMessage>>
    | undefined,
  toParentMessage: (message: ChildMessage) => Message,
): ReadonlyArray<Command.Command<Message>> | undefined =>
  commands?.map((command) =>
    Command.map(command as Command.Command<ChildMessage>, toParentMessage),
  );

const foldNavigator = (model: Model, message: Workspace.Message): Result => {
  const result = Workspace.update(model.navigator, message);
  return {
    model: { ...model, navigator: result.model },
    commands: mapCommands(result.commands, (child) => Message.Navigator({ message: child })),
  };
};

const foldWorkspace = (model: Model, message: Workspace.Message): Result => {
  const result = Workspace.update(model.workspace, message);
  return {
    model: { ...model, workspace: result.model },
    commands: mapCommands(result.commands, (child) => Message.Workspace({ message: child })),
  };
};

const foldEditor = (model: Model, message: CodeEditor.Message): Result => {
  const result = ConfigurationEditor.update(model.editor, message);
  const nextModel = {
    ...model,
    editor: result.model,
    ...(result.outMessage?._tag === "RejectedOperation"
      ? { announcement: result.outMessage.reason }
      : {}),
  };
  return {
    model: nextModel,
    commands: mapCommands(result.commands, (child) => Message.Editor({ message: child })),
  };
};

const foldReference = (model: Model, message: CodeEditor.Message): Result => {
  const result = CodeEditor.update(model.reference, message);
  return {
    model: { ...model, reference: result.model },
    commands: mapCommands(result.commands, (child) => Message.Reference({ message: child })),
  };
};

export const update = (model: Model, message: Message): Result =>
  Message.match(message, {
    Navigator: ({ message }) => foldNavigator(model, message),
    FileTree: ({ message }) => {
      const result = Tree.update(model.fileTree, message, { nodes: model.files });
      let nextModel: Model = { ...model, fileTree: result.model };
      if (result.outMessage) {
        const event = result.outMessage;
        if (event._tag === "Renamed") {
          nextModel = {
            ...nextModel,
            files: nextModel.files.map((file) =>
              file.id === event.id ? { ...file, label: event.label } : file,
            ),
          };
        } else if (event._tag === "Moved") {
          nextModel = { ...nextModel, files: Tree.moveNodes(nextModel.files, event) };
        } else {
          nextModel = {
            ...nextModel,
            workspace:
              event.id === "reference"
                ? { ...nextModel.workspace, collapsed: false }
                : nextModel.workspace,
            announcement: `Selected ${nextModel.files.find((file) => file.id === event.id)?.label ?? "document"}.`,
          };
        }
      }
      return {
        model: nextModel,
        commands: mapCommands(result.commands, (child) => Message.FileTree({ message: child })),
      };
    },
    Workspace: ({ message }) => foldWorkspace(model, message),
    ArrangeDocuments: () => {
      const stacked = model.workspace.orientation === "Horizontal";
      return {
        model: {
          ...model,
          workspace: Workspace.init({
            ...model.workspace,
            orientation: stacked ? "Vertical" : "Horizontal",
            size: stacked ? 260 : 400,
            minSize: stacked ? 180 : 280,
            secondaryMinSize: stacked ? 240 : 400,
          }),
        },
      };
    },
    Editor: ({ message }) => foldEditor(model, message),
    Reference: ({ message }) => foldReference(model, message),
    LoadSample: ({ languageId }) => {
      const text =
        languageId === "json"
          ? jsonSample
          : languageId === "yaml"
            ? yamlSample
            : languageId === "typescript"
              ? typescriptSample
              : languageId === "large"
                ? Array.from(
                    { length: 2000 },
                    (_, i) =>
                      `export const item${i + 1} = { name: "Line ${i + 1}", enabled: true };`,
                  ).join("\n")
                : "A document built from Foldkit state.\n\nTry selecting lines, indentation, search, and undo.\n";
      return foldEditor(
        {
          ...model,
          savedText: text,
          savedSession: model.editor.document.session + 1,
          files: model.files.map((file) =>
            file.id === "working" ? { ...file, label: `configuration.${languageId}` } : file,
          ),
        },
        CodeEditor.execute(
          CodeEditor.Operation.ReplaceDocument({
            uri: `file:///configuration.${languageId}`,
            languageId: languageId === "large" ? "typescript" : languageId,
            text,
          }),
        ),
      );
    },
    ToggleWrapping: () =>
      foldEditor(
        model,
        CodeEditor.execute(
          CodeEditor.Operation.SetOptions({
            ...model.editor.options,
            lineWrapping: !model.editor.options.lineWrapping,
          }),
        ),
      ),
    ToggleReadOnly: () =>
      foldReference(
        model,
        CodeEditor.execute(
          CodeEditor.Operation.SetOptions({
            ...model.reference.options,
            readOnly: !model.reference.options.readOnly,
          }),
        ),
      ),
    Save: () => {
      const { document } = CodeEditor.snapshot(model.editor);
      return {
        model: {
          ...model,
          savedText: document.text,
          savedSession: document.session,
          announcement: "Snapshot saved for this demo session.",
        },
      };
    },
  });
