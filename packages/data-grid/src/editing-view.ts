import { Option } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { CellEditor } from "./core";
import type { ActiveEdit } from "./editing-model";
import { commitMessage, editIssues, parseInput, saveMessage } from "./editing";
import { Message } from "./message";
import type { ViewConfig } from "./view";

export const editorView = <Row, ParentMessage>(
  editor: CellEditor<Row>,
  active: ActiveEdit,
  row: Row,
  id: string,
  label: string,
  toParent: (message: Message) => ParentMessage,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const commonAttrs = {
    id,
    "aria-label": label,
    "aria-invalid": active.error !== "" ? ("true" as const) : ("false" as const),
    "aria-describedby": `${id}:help`,
  };
  const change = (input: string) => toParent(Message.ChangedEdit(parseInput(editor, input, row)));
  if (editor.kind === "Select") {
    return h.select
      .class("fk-data-grid__editor")
      .attrs(commonAttrs)
      .value(active.input)
      .on("change", ({ value }) => change(value))
      .children(
        ...(!editor.options?.some((option) => option.value === active.input)
          ? [h.option.attrs({ value: active.input, disabled: "" }).children("Choose an option")]
          : []),
        ...(editor.options ?? []).map((option) =>
          h.option.attr("value", option.value).children(option.label),
        ),
      );
  }
  if (editor.kind === "Checkbox") {
    return h.input
      .class("fk-data-grid__editor")
      .attrs({ ...commonAttrs, type: "checkbox" })
      .checked(active.value === true)
      .on("change", () => change(active.value === true ? "false" : "true"));
  }
  return h.input
    .class("fk-data-grid__editor")
    .attrs({ ...commonAttrs, type: editor.kind === "Number" ? "number" : "text" })
    .value(active.input)
    .on("input", ({ value }) => change(value));
};

export const editingToolbar = <Row, ParentMessage>(
  config: ViewConfig<Row, ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const { model, toParentMessage: toParent } = config;
  const active = Option.getOrUndefined(model.activeEdit);
  const pending = Option.isSome(model.pendingSubmission);
  const issues = editIssues(config);
  const rows = new Set(model.drafts.map((draft) => draft.rowId)).size;
  const count = model.drafts.length;
  const button = (label: string, message: Message, disabled: boolean) =>
    h.button
      .class("fk-data-grid__edit-button")
      .attrs({ type: "button", ...(disabled ? { disabled: "" } : {}) })
      .on("click", toParent(message))
      .children(label);
  const error = active?.error || model.saveError || issues[0]?.error || "";
  return h.div.class("fk-data-grid__editing").children(
    h.div
      .class("fk-data-grid__edit-toolbar")
      .attrs({ role: "group", "aria-label": "Edit changes" })
      .children(
        h.span
          .attrs({ role: "status", "aria-live": "polite" })
          .children(
            pending
              ? "Saving changes…"
              : `${count} ${count === 1 ? "change" : "changes"} across ${rows} ${rows === 1 ? "row" : "rows"}`,
          ),
        ...(active === undefined
          ? []
          : [
              button(
                model.editingMode === "Batch" ? "Stage edit" : "Submit edit",
                commitMessage(config),
                pending,
              ),
              button("Cancel edit", Message.CancelledEdit(), pending),
            ]),
        button(
          "Discard changes",
          Message.DiscardedEdits(),
          pending || (count === 0 && active === undefined),
        ),
        button(
          model.editingMode === "Batch" ? "Save changes" : "Retry edit",
          saveMessage(config),
          pending || active !== undefined || count === 0 || issues.length > 0,
        ),
      ),
    ...(error ? [h.p.class("fk-data-grid__edit-error").attr("role", "alert").children(error)] : []),
  );
};
