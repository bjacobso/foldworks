import { CodeEditor } from "@foldworks/code-editor";
import { Badge, Button, Select, Tree, Workspace } from "@foldworks/ui";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Message } from "./message";
import type { Model } from "./model";

export const view = (
  model: Model,
  { isDark }: { isDark: boolean },
  h: Html.H<Message>,
): View.Content<Message> => {
  const theme = isDark ? "dark" : "light";
  const dirty =
    model.savedText !== model.editor.document.text ||
    model.savedSession !== model.editor.document.session;
  return h.div
    .class("code-demo")
    .attr("data-code-editor-demo", "true")
    .children(
      h.div
        .class("code-demo__intro")
        .children(
          h.p.class("code-demo__eyebrow").children("Code editor"),
          h.h1("A little room to write code."),
          h.p(
            "A native Foldkit editor with highlighting, search, suggestions, and live JSON and YAML validation against an Effect Schema. Inspect the editor state below, or load a larger document to explore visible-line rendering.",
          ),
        ),
      h.div.class("code-demo__toolbar").children(
        Select.control(
          {
            ariaLabel: "Example language",
            value: model.editor.document.languageId,
            options: [
              { value: "json", label: "JSON configuration" },
              { value: "yaml", label: "YAML configuration" },
              { value: "typescript", label: "TypeScript" },
              { value: "text", label: "Plain text" },
            ],
            onChange: (languageId) => Message.LoadSample({ languageId }),
          },
          h,
        ),
        Button.view(
          {
            label: "Load 2,000 lines",
            variant: "outline",
            onClick: Message.LoadSample({ languageId: "large" }),
          },
          h,
        ),
        Button.view(
          {
            label: model.editor.options.lineWrapping ? "Unwrap lines" : "Wrap lines",
            variant: "outline",
            onClick: Message.ToggleWrapping(),
          },
          h,
        ),
        Button.view(
          {
            label:
              model.workspace.orientation === "Horizontal" ? "Stack documents" : "Side by side",
            variant: "outline",
            onClick: Message.ArrangeDocuments(),
          },
          h,
        ),
        h.div.class("code-demo__save").children(
          Badge.view(
            {
              label: dirty ? "Unsaved changes" : "Snapshot saved",
              tone: dirty ? "warning" : "success",
              dot: true,
            },
            h,
          ),
          Button.view({ label: "Save snapshot", onClick: Message.Save(), isDisabled: !dirty }, h),
        ),
      ),
      ...(["json", "yaml"].includes(model.editor.document.languageId)
        ? [
            h.p(
              "Configuration schema: a nonempty name, development or production environment, boolean feature flags, and 0–10 retry attempts. Try an invalid value or remove a required field to see its validation error.",
            ),
          ]
        : []),
      h.div.class("code-demo__workspace").children(
        Workspace.view(
          {
            model: model.navigator,
            toParentMessage: (message) => Message.Navigator({ message }),
            primary: {
              label: "Files",
              children: [
                Tree.view(
                  {
                    model: model.fileTree,
                    nodes: model.files,
                    label: "Workspace files",
                    toParentMessage: (message) => Message.FileTree({ message }),
                  },
                  h,
                ),
              ],
            },
            secondary: {
              label: "Documents",
              showHeader: false,
              scroll: "Contained",
              children: [
                Workspace.view(
                  {
                    model: model.workspace,
                    toParentMessage: (message) => Message.Workspace({ message }),
                    secondary: {
                      label: "Working document",
                      children: [
                        CodeEditor.view(
                          {
                            model: {
                              ...model.editor,
                              options: { ...model.editor.options, theme },
                            },
                            label: "Working document",
                            toParentMessage: (message) => Message.Editor({ message }),
                          },
                          h,
                        ),
                      ],
                    },
                    primary: {
                      label: "Reference",
                      children: [
                        h.div.class("code-demo__reference-heading").children(
                          h.div(
                            h.h2("Another independent document"),
                            h.p(
                              model.reference.options.readOnly
                                ? "This reference is read only. Enable editing to try the second editor."
                                : "Editing enabled, with its own document, selection, and undo history.",
                            ),
                          ),
                          Button.view(
                            {
                              label: model.reference.options.readOnly
                                ? "Enable reference editing"
                                : "Make reference read only",
                              variant: "outline",
                              onClick: Message.ToggleReadOnly(),
                            },
                            h,
                          ),
                        ),
                        CodeEditor.view(
                          {
                            model: {
                              ...model.reference,
                              options: { ...model.reference.options, theme },
                            },
                            label: "TypeScript reference",
                            toParentMessage: (message) => Message.Reference({ message }),
                          },
                          h,
                        ),
                      ],
                    },
                  },
                  h,
                ),
              ],
            },
          },
          h,
        ),
      ),
      h.p(
        "JSON and YAML share one Effect Schema, with syntax and field errors shown as squiggles. Highlighting uses a small lexer and suggestions use document words. Multi-cursor editing, semantic language services, and full international text layout remain future work.",
      ),
      h.p.class("code-demo__announcement").attr("aria-live", "polite").children(model.announcement),
    );
};
