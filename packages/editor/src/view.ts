import { Effect } from "effect";
import { Mount, type View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { contentView, dispatchControl } from "./browser";
import { find, plainText, type Registry } from "./document";
import { Message, activeMarks, type Model } from "./model";

const button = (
  label: string,
  message: Message,
  h: Html.H<Message>,
  disabled = false,
  active = false,
): View.Content<Message> =>
  h.button
    .key(label)
    .attr("type", "button")
    .class("fw-editor__button")
    .attr("disabled", disabled ? "" : undefined)
    .attr("aria-pressed", active ? "true" : "false")
    .attr("data-editor-action", JSON.stringify(message))
    .on("click", message)
    .children(label);

export const toolbarView = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const marks = activeMarks(model);
  return h.div
    .class("fw-editor__toolbar")
    .attr("role", "toolbar")
    .attr("aria-label", "Text formatting")
    .children(
      button("Undo", Message.Undo(), h, !model.editable || !model.past.length),
      button("Redo", Message.Redo(), h, !model.editable || !model.future.length),
      h.span.class("fw-editor__separator").attr("aria-hidden", "true"),
      ...(["bold", "italic", "strike", "code", "link"] as const).map((type) =>
        button(
          type[0]!.toUpperCase() + type.slice(1),
          Message.Format({ type }),
          h,
          !model.editable,
          marks.some((mark) => mark.type === type),
        ),
      ),
      h.span.class("fw-editor__separator").attr("aria-hidden", "true"),
      h.select
        .attr("aria-label", "Block type")
        .attr("disabled", !model.editable ? "" : undefined)
        .value(find(model.document, model.selection.anchor.id)?.type ?? "paragraph")
        .on("change", ({ value }) => Message.Convert({ type: value }))
        .children(
          ...[
            ["paragraph", "Text"],
            ["heading", "Heading"],
            ["blockquote", "Quote"],
            ["codeBlock", "Code block"],
            ["bulletList", "Bullet list"],
            ["orderedList", "Numbered list"],
            ["taskList", "Task list"],
          ].map(([value, label]) => h.option.attr("value", value!).children(label!)),
        ),
      button("+ Block", Message.ToggleSlash(), h, !model.editable, model.slashOpen),
      button("Indent", Message.Indent({ outdent: false }), h, !model.editable),
      button("Outdent", Message.Indent({ outdent: true }), h, !model.editable),
    );
};

const AttachEditorControls = Mount.make("FoldworksEditorControls", {}, (root: HTMLElement) =>
  Effect.scoped(
    Effect.gen(function* () {
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          const listener = (event: Event) => {
            const btn = (event.target as Element).closest<HTMLButtonElement>(
              "button[data-editor-action]",
            );
            if (!btn || btn.disabled) return;
            const message = JSON.parse(btn.dataset.editorAction!) as Message;
            if (
              !["Insert", "Format", "Undo", "Redo", "ToggleSlash", "Indent"].includes(message._tag)
            )
              return;
            if (dispatchControl(root, message)) {
              event.preventDefault();
              event.stopPropagation();
            }
          };
          root.addEventListener("click", listener, true);
          return listener;
        }),
        (listener) => Effect.sync(() => root.removeEventListener("click", listener, true)),
      );
      return yield* Effect.never;
    }),
  ),
);

export const viewWith =
  (registry: Registry) =>
  (model: Model, h: Html.H<Message>): View.Content<Message> => {
    const selected = find(model.document, model.selection.anchor.id);
    const query =
      model.slashOpen && selected && plainText(selected).startsWith("/")
        ? plainText(selected).slice(1).toLowerCase()
        : "";
    const options = [...registry.values()].filter(
      (def) => def.name !== "listItem" && def.label.toLowerCase().includes(query),
    );
    return h.section
      .class("fw-editor")
      .attr("data-editor-id", model.id)
      .onMount(AttachEditorControls())
      .children(
        h.header.class("fw-editor__header").children(
          h.div.children(
            h.span.class("fw-editor__eyebrow").children("FOLDWORKS EDITOR"),
            h.h1.children("A place for your ideas"),
            h.p.children("Write naturally. Shape your document with blocks."),
          ),
          h.div.class("fw-editor__document-actions").children(
            button(model.editable ? "Read only" : "Edit document", Message.ToggleEditable(), h),
            button("Markdown source", Message.ToggleSource(), h, !model.editable, model.sourceOpen),
            h.label.class("fw-editor__button fw-editor__file").children(
              "Import .md",
              h.input
                .attr("type", "file")
                .attr("accept", ".md,.markdown,text/markdown,text/plain")
                .attr("aria-label", "Import Markdown file")
                .attr("disabled", !model.editable ? "" : undefined)
                .on("change", ({ files }) => Message.Files({ files })),
            ),
            button("Export Markdown", Message.Export({ portable: false }), h),
            button("Portable export", Message.Export({ portable: true }), h),
          ),
        ),
        h.div.class("fw-editor__paper").children(
          toolbarView(model, h),
          model.linkOpen &&
            h.div
              .key("link")
              .class("fw-editor__link")
              .children(
                h.input
                  .attr("aria-label", "Link URL")
                  .attr("placeholder", "https://example.com")
                  .value(model.linkValue)
                  .on("input", ({ value }) => Message.ChangedLink({ value })),
                button("Apply link", Message.ApplyLink(), h),
                button("Cancel", Message.CancelLink(), h),
              ),
          model.sourceOpen &&
            h.div
              .key("source")
              .class("fw-editor__source")
              .children(
                h.label.attr("for", `${model.id}-source`).children("Markdown source"),
                h.textarea
                  .attr("id", `${model.id}-source`)
                  .attr("aria-label", "Markdown source")
                  .attr("spellcheck", "false")
                  .value(model.source)
                  .on("input", ({ value }) => Message.ChangedSource({ value })),
                h.div.children(
                  button("Apply source", Message.ApplySource(), h),
                  button("Cancel source", Message.CancelSource(), h),
                ),
              ),
          // Keep the keyed surface mounted while source is open; its composition and
          // lifecycle are independent of the surrounding toolbar and panels.
          h.div
            .key("surface")
            .attr("hidden", model.sourceOpen ? "" : undefined)
            .children(contentView(model, registry, h)),
          model.slashOpen &&
            h.div
              .key("slash")
              .class("fw-editor__slash")
              .attr("role", "group")
              .attr("aria-label", "Insert a block")
              .children(
                h.strong.children("Insert a block"),
                ...options.map((def) => button(def.label, Message.Insert({ type: def.name }), h)),
                !options.length && h.p.children("No matching blocks"),
                button("Close block menu", Message.ToggleSlash(), h),
              ),
          h.footer
            .class("fw-editor__footer")
            .children(
              h.span.children(
                `${model.document.blocks.length} blocks · ${model.editable ? "Editing" : "Read only"}`,
              ),
              h.span.children("Type / for blocks · ⌘/Ctrl B for bold"),
            ),
        ),
        model.diagnostics.length > 0 &&
          h.div
            .class("fw-editor__diagnostics")
            .attr("role", "alert")
            .children(model.diagnostics.map((reason) => h.p.children(reason))),
        Boolean(model.exportText) &&
          h.section.class("fw-editor__export").children(
            h.h2.children("Markdown export"),
            h.a
              .attr(
                "href",
                `data:text/markdown;charset=utf-8,${encodeURIComponent(model.exportText)}`,
              )
              .attr("download", "document.md")
              .class("fw-editor__button")
              .children("Download document.md"),
            h.textarea
              .attr("aria-label", "Exported Markdown")
              .attr("readonly", "")
              .value(model.exportText),
          ),
        h.div
          .class("fw-editor__sr-only")
          .attr("role", "status")
          .attr("aria-live", "polite")
          .children(model.announcement),
      );
  };
