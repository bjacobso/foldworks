import { ByteSize, Option } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { FileDrop } from "effect/ui/kit";

import {
  Braces,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Copy,
  Download,
  FileText,
  GripVertical,
  Highlighter,
  PenLine,
  Plus,
  Stamp,
  Trash2,
  Type,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "@lucide/icons";
import { Button, Icon } from "@foldworks/ui";
import { pageSurface } from "@foldworks/pdf";
import type { LucideIconData } from "@lucide/icons";

import { annotationValueText } from "./document";
import * as DragAndDrop from "./drag";
import {
  CANVAS_WIDTH,
  annotationIdFromItemId,
  annotationKindFromItemId,
  canvasHeight,
} from "./geometry";
import { Message } from "./message";
import type { Annotation, BuiltInAnnotationKind, Model, ResizeHandle } from "./model";

const palette: ReadonlyArray<
  Readonly<{
    kind: BuiltInAnnotationKind;
    label: string;
    description: string;
    icon: LucideIconData;
  }>
> = [
  { kind: "text", label: "Text", description: "Interactive text field", icon: Type },
  { kind: "signature", label: "Signature", description: "Signature region", icon: PenLine },
  { kind: "date", label: "Date", description: "Formatted date field", icon: CalendarDays },
  { kind: "checkbox", label: "Checkbox", description: "Boolean choice", icon: Check },
  { kind: "initials", label: "Initials", description: "Initials region", icon: PenLine },
  { kind: "radio", label: "Radio option", description: "One grouped option", icon: CircleDot },
  { kind: "select", label: "Select", description: "Choice field", icon: ChevronDown },
  { kind: "highlight", label: "Highlight", description: "Flattened markup", icon: Highlighter },
  { kind: "stamp", label: "Stamp", description: "Flattened status", icon: Stamp },
];

const resizeHandles: ReadonlyArray<ResizeHandle> = [
  "north-west",
  "north",
  "north-east",
  "east",
  "south-east",
  "south",
  "south-west",
  "west",
];

const labelForKind = (kind: string): string =>
  palette.find((item) => item.kind === kind)?.label ??
  kind.replace(/(^|-)([a-z])/g, (_, __, letter: string) => ` ${letter.toUpperCase()}`).trim();

const toDragMessage = (message: DragAndDrop.Message): Message =>
  Message.GotDragMessage({ message });

const uploadControl = (
  model: Model,
  appearance: "empty" | "compact",
  h: Html.H<Message>,
): View.Content<Message> =>
  FileDrop(h, {
    key: `${model.id}-upload-${appearance}`,
    props: {
      accept: ["application/pdf", ".pdf"],
      maxSize: ByteSize.mebibytes(25),
    },
    onEmit: {
      Picked: ({ files }) =>
        files[0] === undefined ? undefined : Message.SelectedPdfFile({ file: files[0] }),
      Rejected: ({ files, reason }) =>
        Message.RejectedPdfFile({ name: files[0]?.name ?? "file", reason }),
    },
    view: (fileDrop) =>
      fileDrop
        .root(fileDrop.trigger(h.button))
        .class(`fk-pdf-annotator__upload fk-pdf-annotator__upload--${appearance}`)
        .children(
          h.span
            .class("fk-pdf-annotator__upload-icon")
            .children(Icon.view({ icon: Upload, size: appearance === "empty" ? 20 : 14 }, h)),
          h.span.children(appearance === "empty" ? "Choose or drop a PDF" : "Replace PDF"),
          ...(appearance === "empty"
            ? [h.span.class("fk-pdf-annotator__upload-hint").children("Up to 25 MB")]
            : []),
        ),
  });

const emptyState = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const failed = model.document._tag === "Failed";
  const loading = model.document._tag === "Loading";
  return h.div.class("fk-pdf-annotator__empty").children(
    h.div
      .class("fk-pdf-annotator__empty-mark")
      .children(Icon.view({ icon: FileText, size: 24 }, h)),
    h.h2.children(
      loading ? "Preparing your PDF" : failed ? "That PDF did not open" : "Annotate a PDF",
    ),
    h.p.children(
      loading
        ? `Rendering and inspecting ${model.document.name}…`
        : failed
          ? model.document.reason
          : "Create and edit interactive fields, inspect their JSON, and preserve custom metadata.",
    ),
    loading ? h.div.class("fk-pdf-annotator__loader") : uploadControl(model, "empty", h),
    ...(!loading && Option.isSome(model.sampleUrl)
      ? [
          Button.view(
            {
              label: failed ? "Open sample instead" : "Try the sample document",
              variant: "ghost",
              size: "sm",
              onClick: Message.ClickedLoadSample(),
            },
            h,
          ),
        ]
      : []),
  );
};

const paletteView = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.aside
    .class("fk-pdf-annotator__palette")
    .attr("aria-label", "PDF annotation tools")
    .children(
      h.div
        .class("fk-pdf-annotator__panel-heading")
        .children(h.p.children("Annotations"), h.span.children("Drag a tool onto the page")),
      h.ul.class("fk-pdf-annotator__palette-list").children(
        ...palette.map((item, index) =>
          h.li
            .key(item.kind)
            .class("fk-pdf-annotator__palette-item")
            .pipe(
              DragAndDrop.draggable({
                model: model.dragAndDrop,
                toParentMessage: toDragMessage,
                itemId: `palette:${item.kind}`,
                containerId: `${model.id}-palette`,
                index,
              }),
            )
            .children(
              h.span
                .class("fk-pdf-annotator__palette-icon")
                .children(Icon.view({ icon: item.icon, size: 15 }, h)),
              h.span
                .class("fk-pdf-annotator__palette-copy")
                .children(h.strong.children(item.label), h.small.children(item.description)),
              h.span
                .class("fk-pdf-annotator__grip")
                .attr("aria-hidden", "true")
                .children(Icon.view({ icon: GripVertical, size: 14 }, h)),
            ),
        ),
      ),
    );

const annotationContent = (
  annotation: Annotation,
  h: Html.H<Message>,
): View.Content<Message> | null => {
  switch (annotation.kind) {
    case "checkbox":
      return annotation.value === true
        ? Icon.view({ icon: Check, size: 18, strokeWidth: 3 }, h)
        : null;
    case "radio":
      return h.span.class("fk-pdf-annotator__radio-dot");
    case "highlight":
      return h.span.class("fk-pdf-annotator__sr-only").children("Highlight");
    default:
      return h.span.children(
        annotationValueText(annotation) || annotation.name || labelForKind(annotation.kind),
      );
  }
};

const keyToNudge = (annotationId: string, key: string, shiftKey: boolean): Message | undefined => {
  const direction = (
    {
      ArrowUp: "Up",
      ArrowDown: "Down",
      ArrowLeft: "Left",
      ArrowRight: "Right",
    } as const
  )[key as "ArrowUp"];
  return direction === undefined
    ? undefined
    : Message.NudgedAnnotation({ annotationId, direction, large: shiftKey });
};

const annotationView = (
  model: Model,
  annotation: Annotation,
  index: number,
  h: Html.H<Message>,
): View.Content<Message> | null => {
  if (model.document._tag !== "Ready") return null;
  const selected = Option.contains(model.selectedAnnotationId, annotation.id);
  const dragging = Option.exists(
    DragAndDrop.maybeDraggedItemId(model.dragAndDrop),
    (itemId) => annotationIdFromItemId(itemId) === annotation.id,
  );
  let body = h.div
    .class("fk-pdf-annotator__annotation")
    .attr("tabindex", "0")
    .attr("role", "button")
    .attr(
      "aria-label",
      `${labelForKind(annotation.kind)} annotation${annotation.locked === true ? ", locked" : ""}. Drag to move; arrow keys to nudge.`,
    );
  if (annotation.locked !== true) {
    body = body.pipe(
      DragAndDrop.draggable({
        model: model.dragAndDrop,
        toParentMessage: toDragMessage,
        itemId: `annotation:${annotation.id}`,
        containerId: `${model.id}-canvas`,
        index,
      }),
    );
  }
  const content = annotationContent(annotation, h);
  return h.div
    .key(annotation.id)
    .class("fk-pdf-annotator__annotation-wrap")
    .style({
      left: `${(annotation.rect.x / model.document.pageWidth) * 100}%`,
      top: `${(annotation.rect.y / model.document.pageHeight) * 100}%`,
      width: `${(annotation.rect.width / model.document.pageWidth) * 100}%`,
      height: `${(annotation.rect.height / model.document.pageHeight) * 100}%`,
    })
    .attr("data-annotation-id", annotation.id)
    .attr("data-annotation-name", annotation.name ?? "")
    .attr("data-selected", selected ? "true" : "false")
    .attr("data-kind", annotation.kind.toLowerCase())
    .attr("data-dragging", dragging ? "true" : "false")
    .attr("data-locked", annotation.locked === true ? "true" : "false")
    .on("click", Message.SelectedAnnotation({ annotationId: annotation.id }))
    .children(
      body
        .on(
          "keydown",
          (event) => {
            if (event.key === "Delete" || event.key === "Backspace") {
              return Message.DeletedAnnotation({ annotationId: annotation.id });
            }
            return model.dragAndDrop.dragState._tag === "Idle"
              ? keyToNudge(annotation.id, event.key, event.shift)
              : undefined;
          },
          { preventDefault: true },
        )
        .children(...(content === null ? [] : [content])),
      ...(selected && annotation.locked !== true
        ? [
            h.div.class("fk-pdf-annotator__resize-handles").children(
              ...resizeHandles.map((handle) =>
                h.span
                  .class("fk-pdf-annotator__resize-handle")
                  .attr("data-resize-handle", handle)
                  .attr("role", "separator")
                  .attr(
                    "aria-label",
                    `Resize ${labelForKind(annotation.kind)} annotation from ${handle}`,
                  )
                  .on("pointerdown", (event) =>
                    event.button === 0
                      ? Message.StartedResize({
                          annotationId: annotation.id,
                          handle,
                          screenX: event.x,
                          screenY: event.y,
                        })
                      : undefined,
                  ),
              ),
            ),
          ]
        : []),
    );
};

const canvasView = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  if (model.document._tag !== "Ready") return emptyState(model, h);
  const document = model.document;
  const height = canvasHeight(document.pageWidth, document.pageHeight) * model.zoom;
  const width = CANVAS_WIDTH * model.zoom;
  const pageAnnotations = model.annotations.filter(
    (annotation) => annotation.pageIndex === document.currentPage - 1,
  );
  return h.div.class("fk-pdf-annotator__stage").children(
    pageSurface(
      {
        key: `page-${document.currentPage - 1}`,
        pageIndex: document.currentPage - 1,
        width: document.pageWidth,
        height: document.pageHeight,
        displayWidth: width,
        displayHeight: height,
        label: `PDF page ${document.currentPage}`,
        className: "fk-pdf-annotator__page",
        dataAttributes: { "pdf-canvas-id": model.id },
        attributes: DragAndDrop.droppableAttributes(
          `${model.id}-canvas`,
          `PDF page ${document.currentPage}`,
        ),
        content: [
          h.img
            .class("fk-pdf-annotator__page-image")
            .attr("src", document.previewDataUrl)
            .attr("alt", `Page ${document.currentPage} of ${document.name}`)
            .attr("draggable", "false"),
          ...pageAnnotations.flatMap((annotation, index) => {
            const node = annotationView(model, annotation, index, h);
            return node === null ? [] : [node];
          }),
          ...(model.isRenderingPage
            ? [h.div.class("fk-pdf-annotator__page-loading").children("Rendering page…")]
            : []),
        ],
      },
      h,
    ),
  );
};

const metadataText = (value: unknown): string =>
  typeof value === "string" ? value : JSON.stringify(value);

const textField = (
  label: string,
  value: string,
  onInput: (value: string) => Message,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.label.class("fk-pdf-annotator__field").children(
    h.span.children(label),
    h.input
      .attr("type", "text")
      .value(value)
      .on("input", ({ value: next }) => onInput(next)),
  );

const numberField = (
  label: string,
  value: number,
  onInput: (value: number) => Message,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.label.class("fk-pdf-annotator__number-field").children(
    h.span.children(label),
    h.input
      .attr("type", "number")
      .value(String(Math.round(value * 100) / 100))
      .on("change", ({ value: next }) => onInput(Number(next))),
  );

const jsonInspector = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.aside
    .class("fk-pdf-annotator__inspector fk-pdf-annotator__json-inspector")
    .attr("aria-label", "Annotation JSON inspector")
    .children(
      h.div.class("fk-pdf-annotator__panel-heading fk-pdf-annotator__panel-heading--row").children(
        h.div.children(
          h.p.children("Annotation JSON"),
          h.span.children("Schema version 1 · PDF points"),
        ),
        Button.view(
          {
            icon: X,
            ariaLabel: "Close JSON inspector",
            variant: "ghost",
            size: "icon",
            onClick: Message.ToggledJsonInspector(),
          },
          h,
        ),
      ),
      h.textarea
        .class("fk-pdf-annotator__json-editor")
        .attr("aria-label", "Annotation document JSON")
        .attr("spellcheck", "false")
        .value(model.jsonDraft)
        .on("input", ({ value }) => Message.ChangedJsonDraft({ value })),
      model.jsonError === ""
        ? h.p
            .class("fk-pdf-annotator__json-help")
            .children("Edit the complete versioned document, including custom kinds and metadata.")
        : h.p.class("fk-pdf-annotator__json-error").attr("role", "alert").children(model.jsonError),
      h.div.class("fk-pdf-annotator__json-actions").children(
        Button.view({ label: "Apply JSON", size: "sm", onClick: Message.AppliedJsonDraft() }, h),
        Button.view(
          { label: "Reset", variant: "ghost", size: "sm", onClick: Message.ResetJsonDraft() },
          h,
        ),
        Button.view(
          {
            label: "Download",
            icon: Download,
            variant: "ghost",
            size: "sm",
            onClick: Message.ClickedDownloadJson(),
          },
          h,
        ),
      ),
    );

const inspectorView = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  if (model.isJsonInspectorOpen) return jsonInspector(model, h);
  const selectedId = Option.getOrUndefined(model.selectedAnnotationId);
  const annotation = model.annotations.find((item) => item.id === selectedId);
  return h.aside
    .class("fk-pdf-annotator__inspector")
    .attr("aria-label", "Annotation properties")
    .children(
      ...(annotation === undefined
        ? [
            h.div
              .class("fk-pdf-annotator__panel-heading")
              .children(h.p.children("Properties"), h.span.children("Select an annotation")),
            h.div
              .class("fk-pdf-annotator__inspector-empty")
              .children(
                h.span.children("Nothing selected"),
                h.p.children(
                  "Select an annotation to inspect its fields, geometry, and custom data.",
                ),
              ),
          ]
        : [
            h.div
              .class("fk-pdf-annotator__panel-heading")
              .children(
                h.p.children(labelForKind(annotation.kind)),
                h.span.children(`${annotation.id} · Page ${annotation.pageIndex + 1}`),
              ),
            textField(
              "Field name",
              annotation.name ?? "",
              (name) => Message.ChangedAnnotationName({ annotationId: annotation.id, name }),
              h,
            ),
            ...(annotation.kind === "highlight"
              ? []
              : [
                  textField(
                    "Value",
                    annotationValueText(annotation),
                    (value) =>
                      Message.ChangedAnnotationValue({ annotationId: annotation.id, value }),
                    h,
                  ),
                ]),
            h.div.class("fk-pdf-annotator__checks").children(
              ...(["required", "readOnly", "locked"] as const).map((property) =>
                h.label.children(
                  h.input
                    .attr("type", "checkbox")
                    .checked(annotation[property] === true)
                    .on(
                      "click",
                      Message.ChangedAnnotationFlag({
                        annotationId: annotation.id,
                        property,
                        value: annotation[property] !== true,
                      }),
                    ),
                  property === "readOnly"
                    ? "Read only"
                    : property[0]!.toUpperCase() + property.slice(1),
                ),
              ),
            ),
            h.div
              .class("fk-pdf-annotator__section-heading")
              .children(h.strong.children("Position and size"), h.span.children("PDF points")),
            h.div.class("fk-pdf-annotator__geometry-fields").children(
              numberField(
                "X",
                annotation.rect.x,
                (value) =>
                  Message.ChangedAnnotationGeometry({
                    annotationId: annotation.id,
                    property: "x",
                    value,
                  }),
                h,
              ),
              numberField(
                "Y",
                annotation.rect.y,
                (value) =>
                  Message.ChangedAnnotationGeometry({
                    annotationId: annotation.id,
                    property: "y",
                    value,
                  }),
                h,
              ),
              numberField(
                "Width",
                annotation.rect.width,
                (value) =>
                  Message.ChangedAnnotationGeometry({
                    annotationId: annotation.id,
                    property: "width",
                    value,
                  }),
                h,
              ),
              numberField(
                "Height",
                annotation.rect.height,
                (value) =>
                  Message.ChangedAnnotationGeometry({
                    annotationId: annotation.id,
                    property: "height",
                    value,
                  }),
                h,
              ),
              numberField(
                "Page",
                annotation.pageIndex + 1,
                (value) =>
                  Message.ChangedAnnotationPage({
                    annotationId: annotation.id,
                    pageIndex: value - 1,
                  }),
                h,
              ),
            ),
            h.div
              .class(
                "fk-pdf-annotator__section-heading fk-pdf-annotator__section-heading--metadata",
              )
              .children(
                h.strong.children("Custom data"),
                Button.view(
                  {
                    icon: Plus,
                    ariaLabel: "Add custom attribute",
                    variant: "ghost",
                    size: "icon",
                    onClick: Message.AddedAnnotationMetadata({ annotationId: annotation.id }),
                  },
                  h,
                ),
              ),
            h.div.class("fk-pdf-annotator__metadata").children(
              ...Object.entries(annotation.metadata ?? {}).map(([key, value]) =>
                h.div.class("fk-pdf-annotator__metadata-row").children(
                  h.input
                    .attr("aria-label", "Attribute name")
                    .value(key)
                    .on("change", ({ value: nextKey }) =>
                      Message.RenamedAnnotationMetadata({
                        annotationId: annotation.id,
                        key,
                        nextKey,
                      }),
                    ),
                  h.input
                    .attr("aria-label", `${key} value`)
                    .value(metadataText(value))
                    .on("change", ({ value: nextValue }) =>
                      Message.ChangedAnnotationMetadata({
                        annotationId: annotation.id,
                        key,
                        value: nextValue,
                      }),
                    ),
                  Button.view(
                    {
                      icon: X,
                      ariaLabel: `Delete ${key} attribute`,
                      variant: "ghost",
                      size: "icon",
                      onClick: Message.DeletedAnnotationMetadata({
                        annotationId: annotation.id,
                        key,
                      }),
                    },
                    h,
                  ),
                ),
              ),
              ...(Object.keys(annotation.metadata ?? {}).length === 0
                ? [h.p.class("fk-pdf-annotator__metadata-empty").children("No custom attributes.")]
                : []),
            ),
            h.p
              .class("fk-pdf-annotator__shortcut")
              .children("Arrow keys nudge by 1 pt. Hold Shift for 10 pt."),
            h.div.class("fk-pdf-annotator__inspector-actions").children(
              Button.view(
                {
                  label: "Duplicate",
                  icon: Copy,
                  variant: "ghost",
                  size: "sm",
                  onClick: Message.DuplicatedAnnotation({ annotationId: annotation.id }),
                },
                h,
              ),
              Button.view(
                {
                  label: "Delete",
                  icon: Trash2,
                  variant: "danger",
                  size: "sm",
                  onClick: Message.DeletedAnnotation({ annotationId: annotation.id }),
                },
                h,
              ),
            ),
          ]),
    );
};

const toolbarView = (model: Model, h: Html.H<Message>): View.Content<Message> | null => {
  if (model.document._tag !== "Ready") return null;
  const document = model.document;
  return h.div.class("fk-pdf-annotator__toolbar").children(
    h.div
      .class("fk-pdf-annotator__document")
      .children(
        h.span
          .class("fk-pdf-annotator__document-icon")
          .children(Icon.view({ icon: FileText, size: 15 }, h)),
        h.div.children(
          h.strong.children(document.name),
          h.span.children(
            `${model.annotations.length} annotation${model.annotations.length === 1 ? "" : "s"}`,
          ),
        ),
      ),
    h.div.class("fk-pdf-annotator__page-controls").children(
      Button.view(
        {
          icon: ChevronLeft,
          ariaLabel: "Previous page",
          variant: "ghost",
          size: "icon",
          isDisabled: document.currentPage <= 1 || model.isRenderingPage,
          onClick: Message.RequestedPage({ page: document.currentPage - 1 }),
        },
        h,
      ),
      h.span
        .class("fk-pdf-annotator__page-label")
        .children(`Page ${document.currentPage} of ${document.pageCount}`),
      Button.view(
        {
          icon: ChevronRight,
          ariaLabel: "Next page",
          variant: "ghost",
          size: "icon",
          isDisabled: document.currentPage >= document.pageCount || model.isRenderingPage,
          onClick: Message.RequestedPage({ page: document.currentPage + 1 }),
        },
        h,
      ),
      h.span.class("fk-pdf-annotator__control-divider").attr("aria-hidden", "true"),
      Button.view(
        {
          icon: ZoomOut,
          ariaLabel: "Zoom out",
          variant: "ghost",
          size: "icon",
          isDisabled: model.zoom <= 0.25,
          onClick: Message.ChangedZoom({ zoom: model.zoom - 0.25 }),
        },
        h,
      ),
      Button.view(
        {
          label: `${Math.round(model.zoom * 100)}%`,
          ariaLabel: "Reset zoom to 100 percent",
          variant: "ghost",
          size: "sm",
          onClick: Message.ChangedZoom({ zoom: 1 }),
        },
        h,
      ),
      Button.view(
        {
          icon: ZoomIn,
          ariaLabel: "Zoom in",
          variant: "ghost",
          size: "icon",
          isDisabled: model.zoom >= 4,
          onClick: Message.ChangedZoom({ zoom: model.zoom + 0.25 }),
        },
        h,
      ),
    ),
    h.div.class("fk-pdf-annotator__toolbar-actions").children(
      uploadControl(model, "compact", h),
      Button.view(
        {
          label: "JSON",
          icon: Braces,
          variant: model.isJsonInspectorOpen ? "secondary" : "ghost",
          size: "sm",
          onClick: Message.ToggledJsonInspector(),
        },
        h,
      ),
      Button.view(
        {
          label: "Clear",
          variant: "ghost",
          size: "sm",
          isDisabled: model.annotations.length === 0,
          onClick: Message.ClickedClearAnnotations(),
        },
        h,
      ),
      Button.view(
        {
          label: model.exportStatus === "Exporting" ? "Creating…" : "Download PDF",
          icon: Download,
          size: "sm",
          isDisabled: model.exportStatus === "Exporting",
          onClick: Message.ClickedDownload(),
        },
        h,
      ),
    ),
  );
};

const ghostView = (model: Model, h: Html.H<Message>): View.Content<Message> | null => {
  const ghostStyle = Option.getOrUndefined(DragAndDrop.ghostStyle(model.dragAndDrop));
  const itemId = Option.getOrUndefined(DragAndDrop.maybeDraggedItemId(model.dragAndDrop));
  if (ghostStyle === undefined || itemId === undefined) return null;
  const kind =
    annotationKindFromItemId(itemId) ??
    model.annotations.find((annotation) => annotation.id === annotationIdFromItemId(itemId))?.kind;
  if (kind === undefined) return null;
  const definition = palette.find((item) => item.kind === kind);
  return h.div
    .class("fk-pdf-annotator__ghost")
    .style(ghostStyle)
    .attr("aria-hidden", "true")
    .children(
      ...(definition === undefined ? [] : [Icon.view({ icon: definition.icon, size: 14 }, h)]),
      definition?.label ?? kind,
    );
};

export const view = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const toolbar = toolbarView(model, h);
  const ghost = ghostView(model, h);
  return h.div
    .class("fk-pdf-annotator")
    .attr("data-document-state", model.document._tag.toLowerCase())
    .attr("data-dragging", DragAndDrop.isDragging(model.dragAndDrop) ? "true" : "false")
    .children(
      ...(toolbar === null ? [] : [toolbar]),
      model.document._tag === "Ready"
        ? h.div
            .class("fk-pdf-annotator__workspace")
            .children(paletteView(model, h), canvasView(model, h), inspectorView(model, h))
        : emptyState(model, h),
      ...(ghost === null ? [] : [ghost]),
      h.div
        .class("fk-pdf-annotator__sr-only")
        .attr("aria-live", "polite")
        .children(model.announcement),
    );
};
