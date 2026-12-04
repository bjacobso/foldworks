import { Effect, Option, Schema as S } from "effect";
import { Command, UiStruct } from "effect/ui";
import { HtmlFiles } from "effect/ui/html";

import {
  FormBuilder,
  applyReorder,
  deleteField,
  deletePage,
  deleteSection,
  findField,
  findPage,
  findSection,
  insertField,
  insertPage,
  insertSection,
  locateField,
  moveItem,
  paletteItemId,
  paletteTypeFromId,
  updateField,
  updatePage,
  updateSection,
} from "@foldworks/form-builder";
import { History } from "@foldworks/history";
import { Tree, Workspace } from "@foldworks/ui";
import { initOutline, outlineConfig, outlineNodes } from "./tree";

import {
  downloadJson,
  nextFormId,
  parseFormExport,
  serializeFormExport,
} from "../document-storage";
import { createField } from "./operations";
import { isFieldKind } from "./field-types";
import { exampleForms, type FormDocument, type FormPage } from "./model";
import { Message, OutMessage } from "./message";
import type { Model } from "./editor-model";

type UpdateReturn = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Issued<Message, never, any, any>>;
}>;
type ChildUpdateReturn = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Issued<Message, never, any, any>>;
  outMessage?: OutMessage;
}>;
type ImportResult = Extract<
  Message,
  {
    readonly _tag: "CompletedImportDocument" | "CancelledImportDocument" | "FailedImportDocument";
  }
>;

const ExportDocument = Command.make(
  "ExportFormDocument",
  { args: { filename: S.String, json: S.String } },
  ({ filename, json }) =>
    Effect.sync(() => {
      downloadJson(filename, json);
      return Message.CompletedExportDocument();
    }),
);

const ImportDocument = Command.make("ImportFormDocument", {}, () =>
  Effect.gen(function* () {
    const files = yield* HtmlFiles.Files;
    const picked = yield* files.pick({ accept: ["application/json", ".json"] });
    const file = picked.files[0];
    if (file === undefined) return Message.CancelledImportDocument();
    return yield* HtmlFiles.readAsText(file).pipe(
      Effect.match({
        onSuccess: (json): ImportResult => Message.CompletedImportDocument({ json }),
        onFailure: (): ImportResult =>
          Message.FailedImportDocument({
            reason: "The selected file could not be read.",
          }),
      }),
    );
  }),
);

const previewPages = (model: Model): ReadonlyArray<FormPage> =>
  model.document.sections
    .filter(
      (section) =>
        model.previewActorId === "__journey__" || section.actorId === model.previewActorId,
    )
    .flatMap((section) => section.pages);

const markPageContentViewed = (model: Model, pageId: string): Model => {
  const page = findPage(model.document, pageId);
  const section = model.document.sections.find((candidate) =>
    candidate.pages.some((candidatePage) => candidatePage.id === pageId),
  );
  if (page === undefined || section === undefined) return model;
  const viewedIds = new Set(model.contentViews.map((view) => view.fieldId));
  const additions = page.fields
    .filter((field) => field.type === "content" && !viewedIds.has(field.id))
    .map((field) => ({
      actorId: section.actorId,
      sectionId: section.id,
      pageId,
      fieldId: field.id,
      viewedAt: new Date().toISOString(),
    }));
  return additions.length === 0
    ? model
    : UiStruct.evolve(model, { contentViews: (views) => [...views, ...additions] });
};

export const loadExample = (model: Model, exampleId: Model["exampleId"]): Model => {
  const document = model.documents[exampleId];
  return UiStruct.evolve(model, {
    exampleId: () => exampleId,
    outlineTree: () => initOutline(document),
    document: () => document,
    interaction: () => FormBuilder.init(),
    history: () => History.init<FormDocument>(),
    selectedItem: () => Option.none(),
    activePageId: () => document.sections[0]?.pages[0]?.id ?? "",
    previewActorId: () => document.actors[0]?.id ?? "__journey__",
    answers: () => [],
    contentViews: () => [],
    nextId: () => nextFormId(document),
    revision: (value) => value + 1,
    announcement: () => `${document.title} example loaded.`,
  });
};

export const setMode = (model: Model, mode: Model["mode"]): Model => {
  const pages = previewPages(model);
  const activePageId = pages.some((page) => page.id === model.activePageId)
    ? model.activePageId
    : (pages[0]?.id ?? "");
  const next = UiStruct.evolve(model, {
    mode: () => mode,
    outlineTree: (tree) => ({ ...tree, editingId: null }),
    history: (history) => History.breakCoalescing(history),
    activePageId: () => activePageId,
    revision: (value) => value + 1,
  });
  return mode === "Preview" ? markPageContentViewed(next, activePageId) : next;
};

const commitDrop = (model: Model, outMessage: FormBuilder.OutMessage): UpdateReturn =>
  FormBuilder.OutMessage.match(outMessage, {
    Cancelled: () => ({ model }),
    Reordered: (reordered) => {
      const result = applyReorder({
        document: model.document,
        reordered: FormBuilder.OutMessage.Reordered(reordered),
        operations: { insertField, moveItem },
        createFromPalette: (type) =>
          isFieldKind(type) ? createField(type, model.nextId) : undefined,
      });
      if (result === undefined) return { model };
      if (result._tag === "Inserted") {
        return {
          model: UiStruct.evolve(model, {
            document: () => result.document,
            selectedItem: () => Option.some({ kind: "Field", id: result.field.id }),
            activePageId: () => result.location.pageId,
            nextId: (value) => value + 1,
            revision: (value) => value + 1,
            announcement: () => `${result.field.label} added.`,
          }),
        };
      }
      return {
        model: UiStruct.evolve(model, {
          document: () => result.document,
          revision: (value) => value + 1,
          announcement: () => `${result.item.kind} moved.`,
        }),
      };
    },
  });

const foldInteraction = (model: Model, interactionMessage: FormBuilder.Message): UpdateReturn => {
  const result = FormBuilder.update(model.interaction, interactionMessage);
  const nextModel = UiStruct.evolve(model, { interaction: result.model });
  if (result.outMessage !== undefined) {
    return commitDrop(nextModel, result.outMessage);
  }
  return { model: nextModel };
};

const restoreFromHistory = (model: Model, direction: "Undo" | "Redo"): UpdateReturn => {
  const step =
    direction === "Undo"
      ? History.undo(model.history, model.document)
      : History.redo(model.history, model.document);
  if (step === undefined) return { model };
  const selection = Option.getOrUndefined(model.selectedItem);
  const keepsSelection =
    selection !== undefined &&
    (selection.kind === "Section"
      ? findSection(step.value, selection.id) !== undefined
      : selection.kind === "Page"
        ? findPage(step.value, selection.id) !== undefined
        : findField(step.value, selection.id) !== undefined);
  return {
    model: UiStruct.evolve(model, {
      document: () => step.value,
      history: () => step.history,
      interaction: () => FormBuilder.init(),
      selectedItem: () => (keepsSelection ? model.selectedItem : Option.none()),
      activePageId: () =>
        findPage(step.value, model.activePageId) === undefined
          ? (step.value.sections[0]?.pages[0]?.id ?? "")
          : model.activePageId,
      nextId: () => nextFormId(step.value),
      revision: (value) => value + 1,
      announcement: () => `${direction} completed for the form.`,
    }),
  };
};

const coalescingKey = (model: Model, message: Message): string | undefined => {
  const selection = Option.getOrUndefined(model.selectedItem);
  if (selection === undefined) return undefined;
  const prefix = `form:${selection.kind}:${selection.id}`;
  switch (message._tag) {
    case "ChangedItemTitle":
      return `${prefix}:title`;
    case "ChangedItemDescription":
      return `${prefix}:description`;
    case "ChangedFieldContent":
      return `${prefix}:content`;
    case "ChangedFieldOptions":
      return `${prefix}:options`;
    default:
      return undefined;
  }
};

const foldOutlinePane = (model: Model, paneMessage: Workspace.Message): UpdateReturn => {
  const result = Workspace.update(model.outlinePane, paneMessage);
  const commands = (result.commands ?? []).map((cmd) =>
    Command.map(cmd, (message) => Message.OutlinePane({ message })),
  );
  return commands.length > 0
    ? { model: { ...model, outlinePane: result.model }, commands }
    : { model: { ...model, outlinePane: result.model } };
};

const foldSettingsPane = (model: Model, paneMessage: Workspace.Message): UpdateReturn => {
  const result = Workspace.update(model.settingsPane, paneMessage);
  const commands = (result.commands ?? []).map((cmd) =>
    Command.map(cmd, (message) => Message.SettingsPane({ message })),
  );
  return commands.length > 0
    ? { model: { ...model, settingsPane: result.model }, commands }
    : { model: { ...model, settingsPane: result.model } };
};

const updateCore = (model: Model, message: Message): UpdateReturn =>
  Message.match(message, {
    ToggledStructureView: () => ({
      model: {
        ...model,
        structureCards: !model.structureCards,
        outlineTree: { ...model.outlineTree, editingId: null },
      },
    }),
    OutlineTree: ({ message: treeMessage }) => {
      const result = Tree.update(model.outlineTree, treeMessage, outlineConfig(model.document));
      const parent: Model = { ...model, outlineTree: result.model };
      const mappedCommands = (result.commands ?? []).map((cmd) =>
        Command.map(cmd, (event) => Message.OutlineTree({ message: event })),
      );
      if (result.outMessage === undefined) {
        return mappedCommands.length > 0
          ? { model: parent, commands: mappedCommands }
          : { model: parent };
      }
      const event = result.outMessage;
      const nodes = outlineNodes(parent.document);
      const node = nodes.find((candidate) => candidate.id === event.id);
      if (!node) {
        return mappedCommands.length > 0
          ? { model: parent, commands: mappedCommands }
          : { model: parent };
      }
      let next: UpdateReturn;
      if (event._tag === "Selected") {
        next = updateCore(parent, Message.SelectedItem({ kind: node.kind, id: node.sourceId }));
      } else if (event._tag === "Renamed") {
        next = {
          model: {
            ...parent,
            document:
              node.kind === "Section"
                ? updateSection(parent.document, node.sourceId, (section) => ({
                    ...section,
                    title: event.label,
                  }))
                : updatePage(parent.document, node.sourceId, (page) => ({
                    ...page,
                    title: event.label,
                  })),
          },
        };
      } else {
        const siblings = nodes.filter((item) => item.parentId === node.parentId);
        const sourceIndex = siblings.findIndex((item) => item.id === node.id);
        // FormBuilder locations refer to the original list; Tree indices refer to the list after removal.
        const index =
          event.index + (node.parentId === event.parentId && sourceIndex < event.index ? 1 : 0);
        const destination = nodes.find((item) => item.id === event.parentId);
        const document =
          node.kind === "Section"
            ? moveItem(parent.document, "Section", node.sourceId, { kind: "Section", index })
            : destination
              ? moveItem(parent.document, "Page", node.sourceId, {
                  kind: "Page",
                  sectionId: destination.sourceId,
                  index,
                })
              : undefined;
        next = { model: document ? { ...parent, document } : parent };
      }
      const combinedCommands = [...mappedCommands, ...(next.commands ?? [])];
      return combinedCommands.length > 0
        ? { model: next.model, commands: combinedCommands }
        : { model: next.model };
    },
    OutlinePane: ({ message }) => foldOutlinePane(model, message),
    SettingsPane: ({ message }) => foldSettingsPane(model, message),
    CompletedExportDocument: () => ({
      model: UiStruct.evolve(model, { announcement: () => "Form JSON exported." }),
    }),
    CancelledImportDocument: () => ({ model }),
    FailedImportDocument: ({ reason }) => ({
      model: UiStruct.evolve(model, { announcement: () => reason }),
    }),
    ClickedUndo: () => restoreFromHistory(model, "Undo"),
    ClickedRedo: () => restoreFromHistory(model, "Redo"),
    ClickedExportDocument: () => ({
      model,
      commands: [
        ExportDocument.make({
          filename: `${model.document.id}.form.json`,
          json: serializeFormExport(model.document),
        }),
      ],
    }),
    ClickedImportDocument: () => ({ model, commands: [ImportDocument.make()] }),
    CompletedImportDocument: ({ json }) => {
      const document = parseFormExport(json);
      return document === undefined
        ? {
            model: UiStruct.evolve(model, {
              announcement: () => "That file is not a valid form export.",
            }),
          }
        : {
            model: UiStruct.evolve(model, {
              document: () => document,
              outlineTree: () => initOutline(document),
              interaction: () => FormBuilder.init(),
              selectedItem: () => Option.none(),
              activePageId: () => document.sections[0]?.pages[0]?.id ?? "",
              nextId: () => nextFormId(document),
              revision: (value) => value + 1,
              announcement: () => "Form imported.",
            }),
          };
    },
    GotInteractionMessage: ({ message: interactionMessage }) =>
      foldInteraction(model, interactionMessage),
    SelectedExample: () => ({ model }),
    SelectedMode: () => ({ model }),
    SelectedItem: ({ kind, id }) => ({
      model: UiStruct.evolve(model, {
        interaction: () => FormBuilder.init(),
        selectedItem: () => Option.some({ kind, id }),
        history: (history) => History.breakCoalescing(history),
        activePageId: (current) =>
          kind === "Page"
            ? id
            : kind === "Field"
              ? (locateField(model.document, id)?.page.id ?? current)
              : current,
      }),
    }),
    SelectedPreviewActor: ({ actorId }) => {
      const pages = model.document.sections
        .filter((section) => actorId === "__journey__" || section.actorId === actorId)
        .flatMap((section) => section.pages);
      const pageId = pages[0]?.id ?? "";
      return {
        model: markPageContentViewed(
          UiStruct.evolve(model, {
            previewActorId: () => actorId,
            activePageId: () => pageId,
          }),
          pageId,
        ),
      };
    },
    ClickedAddSection: () => {
      const actor = model.document.actors[0];
      if (actor === undefined) return { model };
      const id = `form-section-${model.nextId}`;
      const document = insertSection(
        model.document,
        { kind: "Section", index: model.document.sections.length },
        { id, actorId: actor.id, title: "New section", description: "", pages: [] },
      );
      return document === undefined
        ? { model }
        : {
            model: UiStruct.evolve(model, {
              document: () => document,
              selectedItem: () => Option.some({ kind: "Section", id }),
              nextId: (value) => value + 1,
              revision: (value) => value + 1,
            }),
          };
    },
    ClickedAddPage: ({ sectionId }) => {
      const section = findSection(model.document, sectionId);
      if (section === undefined) return { model };
      const id = `form-page-${model.nextId}`;
      const document = insertPage(
        model.document,
        {
          kind: "Page",
          sectionId,
          index: section.pages.length,
        },
        { id, title: "Untitled page", description: "", fields: [] },
      );
      return document === undefined
        ? { model }
        : {
            model: UiStruct.evolve(model, {
              document: () => document,
              selectedItem: () => Option.some({ kind: "Page", id }),
              activePageId: () => id,
              nextId: (value) => value + 1,
              revision: (value) => value + 1,
            }),
          };
    },
    ClickedAddField: ({ pageId, fieldType }) => {
      const page = findPage(model.document, pageId);
      const paletteType = paletteTypeFromId(paletteItemId(fieldType));
      const kind = paletteType !== undefined && isFieldKind(paletteType) ? paletteType : undefined;
      if (page === undefined || kind === undefined) return { model };
      const field = createField(kind, model.nextId);
      const document = insertField(
        model.document,
        {
          kind: "Field",
          pageId,
          index: page.fields.length,
        },
        field,
      );
      return document === undefined
        ? { model }
        : {
            model: UiStruct.evolve(model, {
              document: () => document,
              interaction: () => FormBuilder.init(),
              selectedItem: () => Option.some({ kind: "Field", id: field.id }),
              activePageId: () => pageId,
              nextId: (value) => value + 1,
              revision: (value) => value + 1,
            }),
          };
    },
    ChangedItemTitle: ({ value }) =>
      Option.match(model.selectedItem, {
        onNone: () => ({ model }),
        onSome: (selection) => ({
          model: UiStruct.evolve(model, {
            document: (document) =>
              selection.kind === "Section"
                ? updateSection(document, selection.id, (section) => ({ ...section, title: value }))
                : selection.kind === "Page"
                  ? updatePage(document, selection.id, (page) => ({ ...page, title: value }))
                  : updateField(document, selection.id, (field) => ({ ...field, label: value })),
          }),
        }),
      }),
    ChangedItemDescription: ({ value }) =>
      Option.match(model.selectedItem, {
        onNone: () => ({ model }),
        onSome: (selection) => ({
          model: UiStruct.evolve(model, {
            document: (document) =>
              selection.kind === "Section"
                ? updateSection(document, selection.id, (section) => ({
                    ...section,
                    description: value,
                  }))
                : selection.kind === "Page"
                  ? updatePage(document, selection.id, (page) => ({ ...page, description: value }))
                  : updateField(document, selection.id, (field) => ({
                      ...field,
                      description: value,
                    })),
          }),
        }),
      }),
    ChangedSectionActor: ({ actorId }) =>
      Option.match(model.selectedItem, {
        onNone: () => ({ model }),
        onSome: (selection) => ({
          model:
            selection.kind !== "Section"
              ? model
              : UiStruct.evolve(model, {
                  document: (document) =>
                    updateSection(document, selection.id, (section) => ({
                      ...section,
                      actorId,
                    })),
                }),
        }),
      }),
    ChangedFieldRequired: ({ required }) =>
      Option.match(model.selectedItem, {
        onNone: () => ({ model }),
        onSome: (selection) => ({
          model:
            selection.kind !== "Field"
              ? model
              : UiStruct.evolve(model, {
                  document: (document) =>
                    updateField(document, selection.id, (field) => ({
                      ...field,
                      required,
                    })),
                }),
        }),
      }),
    ChangedFieldContent: ({ value }) =>
      Option.match(model.selectedItem, {
        onNone: () => ({ model }),
        onSome: (selection) => ({
          model:
            selection.kind !== "Field"
              ? model
              : UiStruct.evolve(model, {
                  document: (document) =>
                    updateField(document, selection.id, (field) => ({
                      ...field,
                      content: value,
                    })),
                }),
        }),
      }),
    ChangedFieldOptions: ({ value }) =>
      Option.match(model.selectedItem, {
        onNone: () => ({ model }),
        onSome: (selection) => ({
          model:
            selection.kind !== "Field"
              ? model
              : UiStruct.evolve(model, {
                  document: (document) =>
                    updateField(document, selection.id, (field) => ({
                      ...field,
                      options: value
                        .split("\n")
                        .map((option) => option.trim())
                        .filter(Boolean),
                    })),
                }),
        }),
      }),
    ClickedDeleteItem: () =>
      Option.match(model.selectedItem, {
        onNone: () => ({ model }),
        onSome: (selection) => {
          const document: FormDocument | undefined =
            selection.kind === "Section"
              ? deleteSection(model.document, selection.id)
              : selection.kind === "Page"
                ? deletePage(model.document, selection.id)
                : deleteField(model.document, selection.id);
          if (document === undefined) return { model };
          return {
            model: UiStruct.evolve(model, {
              document: () => document,
              selectedItem: () => Option.none(),
              activePageId: (current) =>
                findPage(document, current) === undefined
                  ? (document.sections[0]?.pages[0]?.id ?? "")
                  : current,
              revision: (value) => value + 1,
            }),
          };
        },
      }),
    ClickedReset: () => {
      const document = exampleForms[model.exampleId];
      return {
        model: UiStruct.evolve(model, {
          document: () => document,
          interaction: () => FormBuilder.init(),
          selectedItem: () => Option.none(),
          activePageId: () => document.sections[0]?.pages[0]?.id ?? "",
          nextId: () => nextFormId(document),
          revision: (value) => value + 1,
          announcement: () => "Form reset to the example.",
        }),
      };
    },
    ChangedAnswer: ({ fieldId, value }) => ({
      model: UiStruct.evolve(model, {
        answers: (answers) =>
          answers.some((answer) => answer.fieldId === fieldId)
            ? answers.map((answer) => (answer.fieldId === fieldId ? { ...answer, value } : answer))
            : [...answers, { fieldId, value }],
      }),
    }),
    ClickedPreviewPrevious: () => {
      const pages = previewPages(model);
      const index = pages.findIndex((page) => page.id === model.activePageId);
      const pageId = pages[Math.max(0, index - 1)]?.id ?? model.activePageId;
      return { model: UiStruct.evolve(model, { activePageId: () => pageId }) };
    },
    ClickedPreviewNext: () => {
      const pages = previewPages(model);
      const index = pages.findIndex((page) => page.id === model.activePageId);
      const pageId = pages[Math.min(pages.length - 1, index + 1)]?.id ?? model.activePageId;
      return {
        model: markPageContentViewed(
          UiStruct.evolve(model, { activePageId: () => pageId }),
          pageId,
        ),
      };
    },
  });

export const update = (model: Model, message: Message): ChildUpdateReturn => {
  if (message._tag === "SelectedExample") {
    return {
      model,
      outMessage: OutMessage.RequestedRoute({
        exampleId: message.exampleId,
        mode: model.mode,
      }),
    };
  }
  if (message._tag === "SelectedMode") {
    return {
      model,
      outMessage: OutMessage.RequestedRoute({
        exampleId: model.exampleId,
        mode: message.mode,
      }),
    };
  }

  let result = updateCore(model, message);
  if (
    result.model.selectedItem !== model.selectedItem &&
    Option.isSome(result.model.selectedItem)
  ) {
    const selection = result.model.selectedItem.value;
    const section = result.model.document.sections.find((section) =>
      selection.kind === "Section"
        ? section.id === selection.id
        : section.pages.some((page) =>
            selection.kind === "Page"
              ? page.id === selection.id
              : page.fields.some((field) => field.id === selection.id),
          ),
    );
    const page = section?.pages.find((page) =>
      selection.kind === "Page"
        ? page.id === selection.id
        : page.fields.some((field) => field.id === selection.id),
    );
    const id =
      selection.kind === "Section" && section
        ? `section:${section.id}`
        : page
          ? `page:${page.id}`
          : null;
    if (id && section)
      result = {
        ...result,
        model: {
          ...result.model,
          outlineTree: {
            ...result.model.outlineTree,
            selectedId: id,
            activeId: id,
            editingId: null,
            expandedIds: [
              ...new Set([...result.model.outlineTree.expandedIds, `section:${section.id}`]),
            ],
          },
        },
      };
  }
  if (result.model.document !== model.document)
    result = {
      ...result,
      model: {
        ...result.model,
        outlineTree: Tree.reconcile(result.model.outlineTree, outlineNodes(result.model.document)),
      },
    };
  if (result.model.document === model.document) return result;
  const traversedHistory = message._tag === "ClickedUndo" || message._tag === "ClickedRedo";
  const key = coalescingKey(model, message);
  const next = UiStruct.evolve(result.model, {
    history: () =>
      traversedHistory
        ? result.model.history
        : History.record(
            model.history,
            model.document,
            key === undefined ? {} : { coalescingKey: key },
          ),
    documents: (documents) => ({
      ...documents,
      [result.model.exampleId]: result.model.document,
    }),
  });
  return { ...result, model: next, outMessage: OutMessage.Changed() };
};
