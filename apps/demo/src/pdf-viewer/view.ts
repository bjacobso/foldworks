import { Option } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { RefreshCw } from "@lucide/icons";
import { PdfViewer, type PdfOverlay, type PdfOverlayTone } from "@foldworks/pdf-viewer";
import { Alert, applySx, Badge, Button, Toggle } from "@foldworks/ui";

import { sampleFields, type FieldStatus, type SampleField } from "./fixture";
import { Message } from "./message";
import type { Model, StatusFilter } from "./model";
import { styles } from "./styles";

// The application owns what a status means; the viewer only needs a tone.
const statusTone: Readonly<Record<FieldStatus, PdfOverlayTone>> = {
  filled: "success",
  blank: "neutral",
  omitted: "muted",
  missing: "danger",
};

const statusLabel: Readonly<Record<FieldStatus, string>> = {
  filled: "Filled",
  blank: "Blank",
  omitted: "Omitted",
  missing: "Missing",
};

const statusBadgeTone = (status: FieldStatus) =>
  status === "filled" ? "success" : status === "missing" ? "danger" : "neutral";

const statuses: ReadonlyArray<FieldStatus> = ["filled", "blank", "omitted", "missing"];

const visibleFields = (model: Model): ReadonlyArray<SampleField> =>
  model.statusFilter === "all"
    ? sampleFields
    : sampleFields.filter((field) => field.status === model.statusFilter);

const overlays = (model: Model): ReadonlyArray<PdfOverlay<Message>> =>
  model.showOverlays
    ? visibleFields(model).map((field) => ({
        key: field.key,
        pageIndex: field.pageIndex,
        rect: field.rect,
        label: `${field.label}: ${statusLabel[field.status].toLowerCase()}${field.value === undefined ? "" : `, ${field.value}`}`,
        tone: statusTone[field.status],
        status: field.status,
        isSelected: Option.contains(model.selectedKey, field.key),
        onClick: Message.ClickedOverlay({ key: field.key }),
      }))
    : [];

const filterChip = (
  model: Model,
  filter: StatusFilter,
  h: Html.H<Message>,
): View.Content<Message> => {
  const count =
    filter === "all"
      ? sampleFields.length
      : sampleFields.filter((field) => field.status === filter).length;
  return Toggle.view(
    {
      label: `${filter === "all" ? "All" : statusLabel[filter]} (${count})`,
      isPressed: model.statusFilter === filter,
      onToggle: () => Message.ChangedStatusFilter({ filter }),
    },
    h,
  );
};

const fieldRow = (model: Model, field: SampleField, h: Html.H<Message>): View.Content<Message> => {
  const selected = Option.contains(model.selectedKey, field.key);
  return h.li.key(field.key).children(
    h.button
      .pipe(applySx(styles.field, selected && styles.fieldSelected))
      .attr("type", "button")
      .attr("aria-pressed", selected ? "true" : "false")
      .on("click", Message.SelectedField({ key: field.key }))
      .children(
        h.span.pipe(applySx(styles.swatch, styles[field.status])).attr("aria-hidden", "true"),
        h.span
          .pipe(applySx(styles.fieldCopy))
          .children(
            h.span.pipe(applySx(styles.fieldLabel)).children(field.label),
            h.span
              .pipe(applySx(styles.fieldMeta))
              .children(
                `Page ${field.pageIndex + 1}${field.value === undefined ? "" : ` · ${field.value}`}`,
              ),
          ),
        Badge.view({ label: statusLabel[field.status], tone: statusBadgeTone(field.status) }, h),
      ),
  );
};

const selectedDetails = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const field = sampleFields.find((candidate) => Option.contains(model.selectedKey, candidate.key));
  if (field === undefined) {
    return h.p
      .pipe(applySx(styles.description))
      .children(
        "Select a widget on the page or in the list. The list scrolls the viewer with PdfViewer.scrollTo.",
      );
  }
  const round = (value: number) => Math.round(value * 10) / 10;
  return h.pre
    .pipe(applySx(styles.details))
    .attr("aria-label", `${field.label} geometry`)
    .children(
      [
        `key     ${field.key}`,
        `page    ${field.pageIndex + 1}`,
        `rect    x ${round(field.rect.x)}, y ${round(field.rect.y)}`,
        `        ${round(field.rect.width)} × ${round(field.rect.height)} pt`,
        "        (user space, bottom-left)",
      ].join("\n"),
    );
};

const panel = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.aside
    .pipe(applySx(styles.panel))
    .attr("aria-label", "Widget statuses")
    .children(
      h.h2.pipe(applySx(styles.heading)).children("Widget statuses"),
      h.p
        .pipe(applySx(styles.description))
        .children(
          "Rectangles come straight from PDF user space. The viewer maps them through each page's crop box and rotation.",
        ),
      h.div
        .pipe(applySx(styles.filters))
        .attr("role", "group")
        .attr("aria-label", "Filter by status")
        .children(
          filterChip(model, "all", h),
          ...statuses.map((status) => filterChip(model, status, h)),
        ),
      h.div.pipe(applySx(styles.filters)).children(
        Toggle.view(
          {
            label: "Show overlays",
            isPressed: model.showOverlays,
            onToggle: (isVisible) => Message.ToggledOverlays({ isVisible }),
          },
          h,
        ),
      ),
      selectedDetails(model, h),
      h.ul
        .pipe(applySx(styles.list))
        .children(...visibleFields(model).map((field) => fieldRow(model, field, h))),
    );

export const view = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.div.pipe(applySx(styles.viewport)).children(
    h.div.pipe(applySx(styles.viewerCard)).children(
      PdfViewer.view(
        {
          model: model.viewer,
          toParentMessage: (message) => Message.GotViewerMessage({ message }),
          label: "Synthetic onboarding packet",
          selectableText: true,
          overlays: overlays(model),
          watermark: "Synthetic",
          banner:
            model.generateError === ""
              ? Alert.view(
                  {
                    title: "Synthetic preview",
                    description:
                      "Every value on these pages was generated for the demo. It is not a real submission.",
                  },
                  h,
                )
              : Alert.view(
                  {
                    title: "The sample PDF could not be generated",
                    description: model.generateError,
                    tone: "danger",
                  },
                  h,
                ),
          actions: [
            Button.view(
              {
                icon: RefreshCw,
                ariaLabel: "Regenerate sample PDF",
                variant: "ghost",
                size: "icon",
                onClick: Message.RequestedSample(),
              },
              h,
            ),
          ],
        },
        h,
      ),
    ),
    panel(model, h),
  );
