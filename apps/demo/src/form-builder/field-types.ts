import { Markdown, MarkdownParser } from "effect/ui/html";

import {
  CalendarDays,
  CircleDot,
  FileText,
  SquareCheck,
  TextAlignStart,
  TextCursorInput,
  type LucideIconData,
} from "@lucide/icons";
import { defineFieldTypes, type FieldTypeDefinition } from "@foldworks/form-builder";

import { Message } from "./message";
import type { FieldKind, FormField } from "./model";
import { className, formStyles } from "./styles";

type MarkdownPreview =
  | Readonly<{ _tag: "Ready"; document: Markdown.Document }>
  | Readonly<{ _tag: "Invalid"; message: string }>;

const markdownPreviewCache = new Map<string, MarkdownPreview>();
const markdownPreviewCacheLimit = 64;

const markdownPreview = (source: string): MarkdownPreview => {
  const cached = markdownPreviewCache.get(source);
  if (cached !== undefined) return cached;

  let preview: MarkdownPreview;
  try {
    preview = { _tag: "Ready", document: MarkdownParser.parseMarkdown(source) };
  } catch (error) {
    preview = {
      _tag: "Invalid",
      message: error instanceof Error ? error.message : String(error),
    };
  }

  if (markdownPreviewCache.size >= markdownPreviewCacheLimit) {
    const oldestSource = markdownPreviewCache.keys().next().value;
    if (oldestSource !== undefined) markdownPreviewCache.delete(oldestSource);
  }
  markdownPreviewCache.set(source, preview);
  return preview;
};

const makeField = (id: string, type: FieldKind, label: string): FormField => ({
  id,
  type,
  label,
  description: "",
  required: false,
  options: type === "singleSelect" ? ["Option one", "Option two"] : [],
  content:
    type === "content"
      ? "# Important information\n\nAdd helpful content for this participant to review."
      : "",
});

const inputAttributes = (mode: "Editor" | "Runner") =>
  mode === "Editor" ? { disabled: true } : { disabled: false };

const definitions = {
  shortText: {
    icon: TextCursorInput,
    palette: { label: "Short text", description: "A single-line answer" },
    create: (id) => makeField(id, "shortText", "Short answer"),
    render: ({ mode, value, onInput }, h) =>
      h.input
        .class(className(formStyles.previewInput))
        .attrs({ type: "text", placeholder: "Enter an answer" })
        .value(value)
        .disabled(inputAttributes(mode).disabled)
        .on("input", ({ value }) => onInput(value)),
  },
  longText: {
    icon: TextAlignStart,
    palette: { label: "Long text", description: "A multi-line answer" },
    create: (id) => makeField(id, "longText", "Long answer"),
    render: ({ mode, value, onInput }, h) =>
      h.textarea
        .class(className(formStyles.previewInput, formStyles.previewTextarea))
        .attr("placeholder", "Enter a detailed answer")
        .disabled(inputAttributes(mode).disabled)
        .value(value)
        .on("input", ({ value }) => onInput(value)),
  },
  singleSelect: {
    icon: CircleDot,
    palette: { label: "Single select", description: "Choose one option" },
    create: (id) => makeField(id, "singleSelect", "Choose an option"),
    render: ({ field, mode, value, onInput }, h) =>
      h.select
        .class(className(formStyles.previewInput))
        .disabled(inputAttributes(mode).disabled)
        .value(value)
        .on("change", ({ value }) => onInput(value))
        .children(
          h.option.attr("value", "").children("Select an option"),
          ...field.options.map((option) => h.option.attr("value", option).children(option)),
        ),
  },
  checkbox: {
    icon: SquareCheck,
    palette: { label: "Checkbox", description: "An acknowledgment" },
    create: (id) => makeField(id, "checkbox", "I agree"),
    render: ({ field, mode, value, onInput }, h) =>
      h.label.class(className(formStyles.checkboxRow)).children(
        h.input
          .attr("type", "checkbox")
          .checked(value === "true")
          .disabled(inputAttributes(mode).disabled)
          .on("click", onInput(value === "true" ? "false" : "true")),
        h.span.children(field.label),
      ),
  },
  date: {
    icon: CalendarDays,
    palette: { label: "Date", description: "A calendar date" },
    create: (id) => makeField(id, "date", "Date"),
    render: ({ mode, value, onInput }, h) =>
      h.input
        .class(className(formStyles.previewInput))
        .attr("type", "date")
        .value(value)
        .disabled(inputAttributes(mode).disabled)
        .on("input", ({ value }) => onInput(value)),
  },
  content: {
    icon: FileText,
    palette: { label: "Content", description: "Tracked Markdown content" },
    create: (id) => makeField(id, "content", "Information"),
    render: ({ field }, h) => {
      const preview = markdownPreview(field.content);
      if (preview._tag === "Invalid") {
        return h.div
          .class(className(formStyles.contentBlock))
          .children(
            h.p
              .class(className(formStyles.markdownError))
              .children(`Markdown preview unavailable: ${preview.message}`),
            h.pre.class(className(formStyles.markdownSource)).children(field.content),
          );
      }

      return h.div.class(className(formStyles.contentBlock)).children(
        Markdown.view(h, preview.document, {
          views: {
            Heading: (h, { level }, content) => {
              const cls = className(formStyles.contentHeading);
              switch (level) {
                case 1:
                  return h.h1.class(cls).children(...content);
                case 2:
                  return h.h2.class(cls).children(...content);
                case 3:
                  return h.h3.class(cls).children(...content);
                case 4:
                  return h.h4.class(cls).children(...content);
                case 5:
                  return h.h5.class(cls).children(...content);
                case 6:
                  return h.h6.class(cls).children(...content);
              }
            },
            Paragraph: (h, _paragraph, content) =>
              h.p.class(className(formStyles.contentParagraph)).children(...content),
            InlineCode: (h, { value }) =>
              h.code.class(className(formStyles.markdownInlineCode)).children(value),
            CodeBlock: (h, { value }) =>
              h.pre.class(className(formStyles.markdownCodeBlock)).children(h.code.children(value)),
          },
        }),
      );
    },
  },
} satisfies Record<
  FieldKind,
  FieldTypeDefinition<FormField, Message> & Readonly<{ icon: LucideIconData }>
>;

export const fieldTypes = defineFieldTypes(definitions);

export const fieldKinds = Object.keys(fieldTypes) as ReadonlyArray<FieldKind>;

export const isFieldKind = (value: string): value is FieldKind => value in fieldTypes;
