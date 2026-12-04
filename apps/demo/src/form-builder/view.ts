import { Option } from "effect";
import { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Tree, Workspace } from "@foldworks/ui";
import { outlineConfig } from "./tree";

import {
  CheckCircle2,
  Download,
  GripVertical,
  Plus,
  Redo2,
  RotateCcw,
  Undo2,
  Upload,
} from "@lucide/icons";
import {
  FormBuilder,
  dragItemFromId,
  dragItemId,
  dropLocationId,
  findActor,
  findField,
  findPage,
  findSection,
  paletteItemId,
  paletteTypeFromId,
  type DropLocation,
  type ItemKind,
} from "@foldworks/form-builder";
import { History } from "@foldworks/history";
import {
  Button as UiButton,
  Field as UiField,
  Icon as UiIcon,
  SegmentedControl as UiSegmentedControl,
  Select as UiSelect,
} from "@foldworks/ui";

import { Message } from "./message";
import type { Model } from "./editor-model";
import { fieldKinds, fieldTypes, isFieldKind } from "./field-types";
import { selectedFormItem } from "./operations";
import type { FormField, FormPage, FormSelection } from "./model";
import { className, formStyles } from "./styles";

const toFormMessage = (message: FormBuilder.Message): Message =>
  Message.GotInteractionMessage({ message });

const draggedItem = (
  model: Model,
):
  | Readonly<{
      kind: ItemKind;
      id: string;
      label: string;
    }>
  | undefined => {
  if (!FormBuilder.isDragging(model.interaction)) return undefined;
  const rawId = Option.getOrUndefined(FormBuilder.maybeDraggedItemId(model.interaction));
  if (rawId === undefined) return undefined;
  const paletteType = paletteTypeFromId(rawId);
  const paletteKind =
    paletteType !== undefined && isFieldKind(paletteType) ? paletteType : undefined;
  if (paletteKind !== undefined) {
    return { kind: "Field", id: rawId, label: fieldTypes[paletteKind].palette.label };
  }
  const item = dragItemFromId(rawId);
  if (item === undefined) return undefined;
  const label =
    item.kind === "Section"
      ? findSection(model.document, item.id)?.title
      : item.kind === "Page"
        ? findPage(model.document, item.id)?.title
        : findField(model.document, item.id)?.label;
  return { ...item, label: label ?? item.kind };
};

const isDragged = (model: Model, kind: ItemKind, id: string) =>
  draggedItem(model)?.kind === kind && draggedItem(model)?.id === id;

const isSelected = (model: Model, kind: ItemKind, id: string) =>
  Option.exists(model.selectedItem, (selection) => selection.kind === kind && selection.id === id);

const dropTarget = (
  model: Model,
  location: DropLocation,
  label: string,
  h: Html.H<Message>,
  receiver = false,
): View.Content<Message> => {
  const dragged = draggedItem(model);
  const acceptsDraggedItem = dragged === undefined || dragged.kind === location.kind;
  const id = dropLocationId(model.document.id, location, receiver ? "outline" : undefined);
  const active =
    acceptsDraggedItem &&
    Option.exists(
      FormBuilder.maybeDropTarget(model.interaction),
      (target) => target.containerId === id,
    );
  const base = h.div
    .class(
      className(
        receiver ? formStyles.pageReceiver : formStyles.dropLine,
        dragged !== undefined &&
          acceptsDraggedItem &&
          !active &&
          !receiver &&
          location.kind === "Field" &&
          formStyles.dropLineAvailable,
        dragged !== undefined &&
          acceptsDraggedItem &&
          !active &&
          receiver &&
          formStyles.pageReceiverAvailable,
        active && (receiver ? formStyles.pageReceiverActive : formStyles.dropLineActive),
      ),
    )
    .attrs({
      "data-form-drop-kind": location.kind.toLowerCase(),
      "data-form-drop-active": active ? "true" : "false",
    });
  return acceptsDraggedItem
    ? base.pipe(FormBuilder.droppable(id, label))
    : base.attr("aria-hidden", "true");
};

const cardOutlineView = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const dragged = draggedItem(model);
  return h.aside
    .class(className(formStyles.outline))
    .attr("aria-label", "Form structure")
    .children(
      h.div.class(className(formStyles.panelHeader)).children(
        h.button
          .attrs({ type: "button", "aria-label": "Add section" })
          .class(className(formStyles.addButton, formStyles.addIconButton))
          .on("click", Message.ClickedAddSection())
          .children(UiIcon.view({ icon: Plus, size: 14, strokeWidth: 2.25 }, h)),
      ),
      ...model.document.sections.flatMap((section, sectionIndex) => {
        const actor = findActor(model.document, section.actorId);
        return [
          dropTarget(
            model,
            { kind: "Section", index: sectionIndex },
            `Move section before ${section.title}`,
            h,
          ),
          h.section
            .key(section.id)
            .class(
              className(
                formStyles.sectionCard,
                isDragged(model, "Section", section.id) && formStyles.draggingSource,
              ),
            )
            .style({ viewTransitionName: `form-section-${section.id}` })
            .attr("data-form-section-id", section.id)
            .children(
              h.div.class(className(formStyles.sectionHeader)).children(
                h.span
                  .class(className(formStyles.dragHandle))
                  .pipe(
                    FormBuilder.draggable({
                      model: model.interaction,
                      toParentMessage: toFormMessage,
                      itemId: dragItemId("Section", section.id),
                      containerId: "form-sections",
                      index: sectionIndex,
                    }),
                  )
                  .children(UiIcon.view({ icon: GripVertical, size: 14 }, h)),
                h.button
                  .attr("type", "button")
                  .class(className(formStyles.outlineButton))
                  .on("click", Message.SelectedItem({ kind: "Section", id: section.id }))
                  .children(
                    h.span.class(className(formStyles.outlineTitle)).children(section.title),
                    h.span
                      .class(className(formStyles.actorBadge))
                      .children(actor?.title ?? "Unassigned"),
                  ),
              ),
              h.div.class(className(formStyles.pageList)).children(
                ...section.pages.flatMap((page, pageIndex) => [
                  dropTarget(
                    model,
                    { kind: "Page", sectionId: section.id, index: pageIndex },
                    `Move page before ${page.title}`,
                    h,
                  ),
                  h.div
                    .key(page.id)
                    .class(
                      className(
                        formStyles.pageRow,
                        model.activePageId === page.id && formStyles.pageRowActive,
                        isDragged(model, "Page", page.id) && formStyles.draggingSource,
                      ),
                    )
                    .attr("data-form-page-id", page.id)
                    .style({ viewTransitionName: `form-page-outline-${page.id}` })
                    .children(
                      h.span
                        .class(className(formStyles.dragHandle))
                        .pipe(
                          FormBuilder.draggable({
                            model: model.interaction,
                            toParentMessage: toFormMessage,
                            itemId: dragItemId("Page", page.id),
                            containerId: `form-pages:${section.id}`,
                            index: pageIndex,
                          }),
                        )
                        .children(UiIcon.view({ icon: GripVertical, size: 14 }, h)),
                      h.button
                        .attr("type", "button")
                        .class(className(formStyles.outlineButton))
                        .on("click", Message.SelectedItem({ kind: "Page", id: page.id }))
                        .children(
                          h.span
                            .class(className(formStyles.outlineTitle))
                            .children(`${page.title} · ${page.fields.length}`),
                        ),
                      dragged?.kind === "Field"
                        ? dropTarget(
                            model,
                            { kind: "Field", pageId: page.id, index: page.fields.length },
                            `Move field to ${page.title}`,
                            h,
                            true,
                          )
                        : null,
                    ),
                ]),
                dropTarget(
                  model,
                  { kind: "Page", sectionId: section.id, index: section.pages.length },
                  `Move page to the end of ${section.title}`,
                  h,
                ),
                h.button
                  .attr("type", "button")
                  .class(className(formStyles.addButton, formStyles.addPageButton))
                  .on("click", Message.ClickedAddPage({ sectionId: section.id }))
                  .children(
                    UiIcon.view({ icon: Plus, size: 14, strokeWidth: 2.25 }, h),
                    "Add page",
                  ),
              ),
            ),
        ];
      }),
      dropTarget(
        model,
        { kind: "Section", index: model.document.sections.length },
        "Move section to the end",
        h,
      ),
    );
};

const outlineView = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const active = model.outlineTree.activeId;
  const section =
    model.document.sections.find(
      (section) =>
        `section:${section.id}` === active ||
        section.pages.some((page) => `page:${page.id}` === active),
    ) ?? model.document.sections[0];
  return h.div.class(className(formStyles.treeOutline)).children(
    UiButton.view(
      {
        label: model.structureCards ? "Tree view" : "Card view",
        variant: "ghost",
        size: "sm",
        onClick: Message.ToggledStructureView(),
      },
      h,
    ),
    model.structureCards
      ? cardOutlineView(model, h)
      : h.aside
          .class(className(formStyles.outline))
          .attr("aria-label", "Form structure")
          .children(
            Tree.view(
              {
                ...outlineConfig(model.document),
                model: model.outlineTree,
                label: "Form outline",
                toParentMessage: (message) => Message.OutlineTree({ message }),
              },
              h,
            ),
            h.div.class(className(formStyles.panelHeader)).children(
              UiButton.view(
                {
                  label: "Add section",
                  variant: "outline",
                  size: "sm",
                  onClick: Message.ClickedAddSection(),
                },
                h,
              ),
              ...(section
                ? [
                    UiButton.view(
                      {
                        label: "Add page",
                        variant: "outline",
                        size: "sm",
                        onClick: Message.ClickedAddPage({ sectionId: section.id }),
                      },
                      h,
                    ),
                  ]
                : []),
            ),
          ),
  );
};

const fieldEditorView = (
  model: Model,
  field: FormField,
  index: number,
  page: FormPage,
  h: Html.H<Message>,
): View.Content<Message> => {
  const definition = fieldTypes[field.type];
  const dragging = isDragged(model, "Field", field.id);
  return h.div
    .key(field.id)
    .class(
      className(
        formStyles.fieldCard,
        isSelected(model, "Field", field.id) && formStyles.fieldCardSelected,
        dragging && formStyles.draggingSource,
      ),
    )
    .attrs({
      role: "button",
      "data-form-field-id": field.id,
    })
    .style({ viewTransitionName: `form-field-${field.id}` })
    .on("click", Message.SelectedItem({ kind: "Field", id: field.id }))
    .pipe(
      FormBuilder.draggable({
        model: model.interaction,
        toParentMessage: toFormMessage,
        itemId: dragItemId("Field", field.id),
        containerId: `form-fields:${page.id}`,
        index,
      }),
    )
    .children(
      h.div.class(className(dragging && formStyles.draggingContent)).children(
        h.div.class(className(formStyles.fieldChrome)).children(
          h.span.class(className(formStyles.fieldType)).children(definition.palette.label),
          h.span
            .class(className(formStyles.fieldHandle))
            .attr("aria-hidden", "true")
            .children(UiIcon.view({ icon: GripVertical, size: 14 }, h)),
        ),
        field.type === "checkbox"
          ? null
          : h.label
              .class(className(formStyles.fieldLabel))
              .children(
                field.label,
                field.required
                  ? h.span
                      .class(className(formStyles.required))
                      .attr("aria-hidden", "true")
                      .children("*")
                  : null,
              ),
        field.description.length > 0
          ? h.p.class(className(formStyles.fieldDescription)).children(field.description)
          : null,
        definition.render(
          {
            field,
            mode: "Editor",
            value: "",
            onInput: () => Message.SelectedItem({ kind: "Field", id: field.id }),
          },
          h,
        ),
      ),
    );
};

const canvasView = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const page = findPage(model.document, model.activePageId);
  const located =
    page === undefined
      ? undefined
      : model.document.sections.find((section) =>
          section.pages.some((candidate) => candidate.id === page.id),
        );
  const actor = located === undefined ? undefined : findActor(model.document, located.actorId);
  return h.div.class(className(formStyles.canvasViewport)).children(
    page === undefined
      ? h.div
          .class(className(formStyles.emptyPage))
          .children("Add or select a page to begin building.")
      : h.div
          .class(className(formStyles.canvas))
          .attr("data-form-editor-canvas", "true")
          .children(
            h.p
              .class(className(formStyles.canvasEyebrow))
              .children(`${actor?.title ?? "Participant"} · ${located?.title ?? "Section"}`),
            h.h2.class(className(formStyles.canvasTitle)).children(page.title),
            h.p
              .class(className(formStyles.canvasDescription))
              .children(page.description || "This page has no description yet."),
            ...page.fields.flatMap((field, index) => [
              dropTarget(
                model,
                { kind: "Field", pageId: page.id, index },
                `Move field before ${field.label}`,
                h,
              ),
              fieldEditorView(model, field, index, page, h),
            ]),
            dropTarget(
              model,
              { kind: "Field", pageId: page.id, index: page.fields.length },
              "Move field to the end of the page",
              h,
            ),
            page.fields.length === 0
              ? h.div
                  .class(className(formStyles.emptyPage))
                  .children("Drag a field here from the palette or click one to add it.")
              : null,
          ),
  );
};

const commonSettings = (
  selection: FormSelection,
  title: string,
  description: string,
  h: Html.H<Message>,
): ReadonlyArray<View.Content<Message>> => [
  h.div.class(className(formStyles.field)).children(
    UiField.input(
      {
        id: "form-settings-title",
        label: selection.kind === "Field" ? "Label" : "Title",
        value: title,
        onInput: (value) => Message.ChangedItemTitle({ value }),
      },
      h,
    ),
  ),
  h.div.class(className(formStyles.field)).children(
    UiField.textarea(
      {
        id: "form-settings-description",
        label: "Description",
        value: description,
        onInput: (value) => Message.ChangedItemDescription({ value }),
      },
      h,
    ),
  ),
];

const settingsView = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.aside
    .class(className(formStyles.settings))
    .attr("aria-label", "Item settings")
    .children(
      h.div
        .class(className(formStyles.panelHeader))
        .children(h.p.class(className(formStyles.panelTitle)).children("Settings")),
      Option.match(model.selectedItem, {
        onNone: () =>
          h.p
            .class(className(formStyles.settingsEmpty))
            .children("Select a section, page, or field to edit its settings."),
        onSome: (selection) => {
          const item = selectedFormItem(model.document, selection);
          if (item === undefined) return View.text("");
          const title = "label" in item ? item.label : item.title;
          return h.div.children(
            ...commonSettings(selection, title, item.description, h),
            selection.kind === "Section"
              ? h.div.class(className(formStyles.field)).children(
                  UiField.select(
                    {
                      id: "form-settings-actor",
                      label: "Assigned actor",
                      ...("actorId" in item ? { value: item.actorId } : {}),
                      onChange: (actorId) => Message.ChangedSectionActor({ actorId }),
                      options: model.document.actors.map((actor) => ({
                        value: actor.id,
                        label: actor.title,
                      })),
                    },
                    h,
                  ),
                )
              : null,
            selection.kind === "Field" && "required" in item && item.type !== "content"
              ? h.label.class(className(formStyles.checkboxRow, formStyles.field)).children(
                  h.input
                    .attr("type", "checkbox")
                    .checked(item.required)
                    .on("click", Message.ChangedFieldRequired({ required: !item.required })),
                  "Required field",
                )
              : null,
            selection.kind === "Field" && "type" in item && item.type === "singleSelect"
              ? h.div.class(className(formStyles.field)).children(
                  UiField.textarea(
                    {
                      id: "form-settings-options",
                      label: "Options · one per line",
                      value: item.options.join("\n"),
                      onInput: (value) => Message.ChangedFieldOptions({ value }),
                    },
                    h,
                  ),
                )
              : null,
            selection.kind === "Field" && "type" in item && item.type === "content"
              ? h.div.class(className(formStyles.field)).children(
                  UiField.textarea(
                    {
                      id: "form-settings-content",
                      label: "Markdown content",
                      value: item.content,
                      onInput: (value) => Message.ChangedFieldContent({ value }),
                    },
                    h,
                  ),
                )
              : null,
            UiButton.view(
              {
                label: `Delete ${selection.kind.toLowerCase()}`,
                onClick: Message.ClickedDeleteItem(),
                variant: "danger",
                isFullWidth: true,
              },
              h,
            ),
          );
        },
      }),
    );

const editorView = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  Workspace.view(
    {
      model: model.outlinePane,
      toParentMessage: (message) => Message.OutlinePane({ message }),
      primary: { label: "Structure", children: [outlineView(model, h)] },
      secondary: {
        label: "Form workspace",
        showHeader: false,
        scroll: "Contained",
        children: [
          Workspace.view(
            {
              model: model.settingsPane,
              toParentMessage: (message) => Message.SettingsPane({ message }),
              primary: { label: "Settings", children: [settingsView(model, h)] },
              secondary: { label: "Page", showHeader: false, children: [canvasView(model, h)] },
            },
            h,
          ),
        ],
      },
    },
    h,
  );

const answerValue = (model: Model, fieldId: string) =>
  model.answers.find((answer) => answer.fieldId === fieldId)?.value ?? "";

const runnerFieldView = (
  model: Model,
  field: FormField,
  h: Html.H<Message>,
): View.Content<Message> => {
  const viewed = model.contentViews.some((view) => view.fieldId === field.id);
  return h.div
    .key(field.id)
    .class(className(formStyles.runnerField))
    .attr("data-runner-field-id", field.id)
    .children(
      field.type === "checkbox"
        ? null
        : h.label
            .class(className(formStyles.fieldLabel))
            .children(
              field.label,
              field.required
                ? h.span
                    .class(className(formStyles.required))
                    .attr("aria-hidden", "true")
                    .children("*")
                : null,
            ),
      field.description.length > 0
        ? h.p.class(className(formStyles.fieldDescription)).children(field.description)
        : null,
      fieldTypes[field.type].render(
        {
          field,
          mode: "Runner",
          value: answerValue(model, field.id),
          onInput: (value) => Message.ChangedAnswer({ fieldId: field.id, value }),
        },
        h,
      ),
      field.type === "content" && viewed
        ? h.p
            .class(className(formStyles.viewedBadge))
            .children(
              UiIcon.view({ icon: CheckCircle2, size: 12, strokeWidth: 2.25 }, h),
              "View recorded for this participant",
            )
        : null,
    );
};

const runnerView = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const sections = model.document.sections.filter(
    (section) => model.previewActorId === "__journey__" || section.actorId === model.previewActorId,
  );
  const pages = sections.flatMap((section) => section.pages);
  const pageIndex = Math.max(
    0,
    pages.findIndex((page) => page.id === model.activePageId),
  );
  const page = pages[pageIndex];
  const section =
    page === undefined
      ? undefined
      : sections.find((candidate) =>
          candidate.pages.some((candidatePage) => candidatePage.id === page.id),
        );
  const actor = section === undefined ? undefined : findActor(model.document, section.actorId);
  const progress = pages.length === 0 ? 0 : ((pageIndex + 1) / pages.length) * 100;
  return h.div.class(className(formStyles.runnerViewport)).children(
    h.div
      .class(className(formStyles.runner))
      .attr("data-form-runner", "true")
      .children(
        h.div.class(className(formStyles.runnerTop)).children(
          h.div.children(
            h.p.class(className(formStyles.canvasEyebrow)).children(actor?.title ?? "Full journey"),
            h.span
              .class(className(formStyles.progressText))
              .children(
                pages.length === 0 ? "No pages" : `Step ${pageIndex + 1} of ${pages.length}`,
              ),
          ),
          UiSelect.control(
            {
              value: model.previewActorId,
              ariaLabel: "Preview actor",
              onChange: (actorId) => Message.SelectedPreviewActor({ actorId }),
              options: [
                { value: "__journey__", label: "Full journey" },
                ...model.document.actors.map((candidate) => ({
                  value: candidate.id,
                  label: candidate.title,
                })),
              ],
            },
            h,
          ),
        ),
        h.div
          .class(className(formStyles.progressTrack))
          .attr("aria-hidden", "true")
          .children(
            h.div.class(className(formStyles.progressFill)).style({ width: `${progress}%` }),
          ),
        page === undefined
          ? h.div
              .class(className(formStyles.emptyPage))
              .children("This actor has no assigned pages.")
          : h.form
              .class(className(formStyles.runnerCard))
              .on("submit", Message.ClickedPreviewNext(), { preventDefault: true })
              .children(
                h.p
                  .class(className(formStyles.canvasEyebrow))
                  .children(section?.title ?? "Section"),
                h.h2.class(className(formStyles.canvasTitle)).children(page.title),
                h.p.class(className(formStyles.canvasDescription)).children(page.description),
                ...page.fields.map((field) => runnerFieldView(model, field, h)),
              ),
        h.div.class(className(formStyles.runnerNav)).children(
          UiButton.view(
            {
              label: "Back",
              variant: "outline",
              isDisabled: pageIndex === 0,
              onClick: Message.ClickedPreviewPrevious(),
            },
            h,
          ),
          UiButton.view(
            {
              label: pageIndex >= pages.length - 1 ? "Complete" : "Continue",
              isDisabled: pageIndex >= pages.length - 1,
              onClick: Message.ClickedPreviewNext(),
            },
            h,
          ),
        ),
      ),
  );
};

export const formBuilderView = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  model.mode === "Editor" ? editorView(model, h) : runnerView(model, h);

export const formBuilderToolbarActions = (
  model: Model,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div.class(className(formStyles.modeBar)).children(
    UiSelect.control(
      {
        value: model.exampleId,
        ariaLabel: "Example form",
        onChange: (exampleId) =>
          Message.SelectedExample({
            exampleId: exampleId as "Simple" | "Handoff" | "Complex",
          }),
        options: [
          { value: "Simple", label: "Simple form" },
          { value: "Handoff", label: "Actor handoff" },
          { value: "Complex", label: "Complex journey" },
        ],
      },
      h,
    ),
    UiSegmentedControl.view(
      {
        value: model.mode,
        ariaLabel: "Form mode",
        options: [
          { value: "Editor", label: "Editor" },
          { value: "Preview", label: "Preview" },
        ],
        onChange: (mode) => Message.SelectedMode({ mode }),
      },
      h,
    ),
    ...(model.mode === "Editor"
      ? [
          UiButton.view(
            {
              icon: Undo2,
              ariaLabel: "Undo",
              variant: "ghost",
              size: "icon",
              isDisabled: !History.canUndo(model.history),
              onClick: Message.ClickedUndo(),
              attrs: { title: "Undo (⌘Z)", "aria-keyshortcuts": "Control+Z Meta+Z" },
            },
            h,
          ),
          UiButton.view(
            {
              icon: Redo2,
              ariaLabel: "Redo",
              variant: "ghost",
              size: "icon",
              isDisabled: !History.canRedo(model.history),
              onClick: Message.ClickedRedo(),
              attrs: { title: "Redo (⌘⇧Z)", "aria-keyshortcuts": "Control+Shift+Z Meta+Shift+Z" },
            },
            h,
          ),
        ]
      : []),
    UiButton.view(
      {
        label: "Reset",
        icon: RotateCcw,
        ariaLabel: "Reset example",
        onClick: Message.ClickedReset(),
        variant: "outline",
        size: "sm",
      },
      h,
    ),
    UiButton.view(
      {
        label: "Import",
        icon: Upload,
        onClick: Message.ClickedImportDocument(),
        variant: "outline",
        size: "sm",
      },
      h,
    ),
    UiButton.view(
      {
        label: "Export",
        icon: Download,
        onClick: Message.ClickedExportDocument(),
        variant: "outline",
        size: "sm",
      },
      h,
    ),
  );

export const formPaletteView = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.div.children(
    h.p.class(className(formStyles.panelTitle)).children("Add a field"),
    ...fieldKinds.map((kind, index) => {
      const definition = fieldTypes[kind];
      const itemId = paletteItemId(kind);
      return h.div
        .key(itemId)
        .class(className(formStyles.paletteRow))
        .children(
          h.div
            .class(className(formStyles.paletteButton))
            .attr("data-form-palette-drag", kind)
            .pipe(
              FormBuilder.draggable({
                model: model.interaction,
                toParentMessage: toFormMessage,
                itemId,
                containerId: "form-field-palette",
                index,
              }),
            )
            .children(
              UiIcon.view({ icon: definition.icon, size: 15, strokeWidth: 2.1 }, h),
              definition.palette.label,
            ),
          h.button
            .attrs({
              type: "button",
              "data-form-palette-field": kind,
              "aria-label": `Add ${definition.palette.label}`,
            })
            .class(className(formStyles.addButton, formStyles.addIconButton))
            .on("click", Message.ClickedAddField({ pageId: model.activePageId, fieldType: kind }))
            .children(UiIcon.view({ icon: Plus, size: 14, strokeWidth: 2.25 }, h)),
        );
    }),
  );

export const formGhostView = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  Option.match(FormBuilder.ghostStyle(model.interaction), {
    onNone: () => View.text(""),
    onSome: (style) => {
      const dragged = draggedItem(model);
      return dragged === undefined
        ? View.text("")
        : h.div
            .class(className(formStyles.ghost))
            .style(style)
            .attr("aria-hidden", "true")
            .children(UiIcon.view({ icon: GripVertical, size: 14 }, h), dragged.label);
    },
  });

export type ViewInputs = Readonly<{
  region: "Palette" | "Toolbar" | "Content" | "Overlay";
}>;

export const view = (
  model: Model,
  inputs: ViewInputs,
  h: Html.H<Message>,
): View.Content<Message> => {
  switch (inputs.region) {
    case "Palette":
      return formPaletteView(model, h);
    case "Toolbar":
      return formBuilderToolbarActions(model, h);
    case "Content":
      return formBuilderView(model, h);
    case "Overlay":
      return formGhostView(model, h);
  }
};
