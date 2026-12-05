import { Effect, Schema as S } from "effect";
import { Command, UiStruct } from "effect/ui";
import { CodeBlock } from "@foldworks/ui";

import * as Desktop from "./desktop";
import { Message } from "./message";
import { catalogSnippet, type Model } from "./model";

export type UpdateResult = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Command<Message> | Command.Issued<Message, never, any, any>>;
}>;

const CopySnippet = Command.make("CopyCatalogSnippet", { args: { text: S.String } }, ({ text }) =>
  CodeBlock.writeClipboard(text).pipe(
    Effect.map((isCopied) => Message.CompletedCopySnippet({ isCopied })),
  ),
);

const ClearCopiedSnippet = Command.make("ClearCopiedCatalogSnippet", {}, () =>
  Effect.sleep("2 seconds").pipe(Effect.as(Message.ClearedCopiedSnippet())),
);

export const update = (model: Model, message: Message): UpdateResult =>
  Message.match(message, {
    GotDesktop: ({ message: desktopMessage }) => {
      const result = Desktop.update(model.desktop, desktopMessage);
      return {
        model: { ...model, desktop: result.model },
        ...(result.commands && result.commands.length > 0
          ? {
              commands: result.commands.map((command) =>
                Command.map(command, (childMessage) =>
                  Message.GotDesktop({ message: childMessage }),
                ),
              ),
            }
          : {}),
      };
    },
    SetDialogOpen: ({ open }) => ({
      model: UiStruct.evolve(model, {
        isDialogOpen: open,
        announcement: `Dialog ${open ? "opened" : "closed"}.`,
      }),
    }),
    SetDepartmentSelectOpen: ({ open }) => ({
      model: UiStruct.evolve(model, {
        isDepartmentSelectOpen: open,
      }),
    }),
    ChangedStatefulCommandQuery: ({ query }) => ({
      model: UiStruct.evolve(model, { statefulCommandQuery: query }),
    }),
    SelectedCommand: ({ value }) => ({
      model: UiStruct.evolve(model, {
        announcement: `${value} command selected.`,
      }),
    }),
    SetActionMenuOpen: ({ open }) => ({
      model: UiStruct.evolve(model, { isActionMenuOpen: open }),
    }),
    SelectedActionMenu: ({ value }) => ({
      model: UiStruct.evolve(model, {
        isActionMenuOpen: false,
        announcement: `${value} selected from the stateful menu.`,
      }),
    }),
    SetPopoverOpen: ({ open }) => ({
      model: UiStruct.evolve(model, {
        isPopoverOpen: open,
        announcement: `Stateful popover ${open ? "opened" : "closed"}.`,
      }),
    }),
    SetTooltipOpen: ({ open }) => ({
      model: UiStruct.evolve(model, {
        isTooltipOpen: open,
        announcement: `Stateful tooltip ${open ? "shown" : "hidden"}.`,
      }),
    }),
    SetDepartmentComboboxOpen: ({ open }) => ({
      model: UiStruct.evolve(model, { isDepartmentComboboxOpen: open }),
    }),
    ChangedDepartmentComboboxQuery: ({ query }) => ({
      model: UiStruct.evolve(model, { departmentComboboxQuery: query }),
    }),
    SelectedDepartmentCombobox: ({ value }) => ({
      model:
        value === null
          ? UiStruct.evolve(model, {
              isDepartmentComboboxOpen: false,
              departmentComboboxQuery: "",
              announcement: "Combobox selection cleared.",
            })
          : UiStruct.evolve(model, {
              isDepartmentComboboxOpen: false,
              department: value,
              departmentComboboxQuery: value,
              announcement: `${value} selected from the combobox.`,
            }),
    }),
    SetToolComboboxOpen: ({ open }) => ({
      model: UiStruct.evolve(model, { isToolComboboxOpen: open }),
    }),
    ChangedToolComboboxQuery: ({ query }) => ({
      model: UiStruct.evolve(model, { toolComboboxQuery: query }),
    }),
    SelectedToolsCombobox: ({ values }) => ({
      model: UiStruct.evolve(model, {
        selectedTools: values,
        announcement: `Selected tools updated (${values.length}).`,
      }),
    }),
    RequestedToast: ({ variant }) => ({
      model: UiStruct.evolve(model, {
        toastCount: (count) => count + 1,
        announcement: `${variant} toast shown.`,
      }),
    }),
    DismissedToast: ({ id }) => ({
      model: UiStruct.evolve(model, {
        announcement: `Toast ${id} dismissed.`,
      }),
    }),
    ChangedName: ({ value }) => ({ model: UiStruct.evolve(model, { name: value }) }),
    ChangedEmail: ({ value }) => ({ model: UiStruct.evolve(model, { email: value }) }),
    ChangedNotes: ({ value }) => ({ model: UiStruct.evolve(model, { notes: value }) }),
    SelectedAnswerPresentation: ({ value }) => ({
      model: UiStruct.evolve(model, {
        answerPresentation: value,
        announcement:
          value === "value" ? "Showing read-only answers." : "Showing editable controls.",
      }),
    }),
    CommittedReference: ({ value }) => ({
      model: UiStruct.evolve(model, {
        committedReference: value,
        announcement: `Reference ${value} committed.`,
      }),
    }),
    ChangedZoom: ({ zoom }) => {
      const clamped = Math.min(200, Math.max(50, zoom));
      return {
        model: UiStruct.evolve(model, {
          zoom: clamped,
          announcement: `Zoom ${clamped}%.`,
        }),
      };
    },
    SelectedDepartment: ({ value }) => ({
      model: UiStruct.evolve(model, {
        department: value,
        isDepartmentSelectOpen: false,
        openComponent: "",
        announcement: `${value} department selected.`,
      }),
    }),
    SelectedFoundationStep: ({ value }) => ({
      model: UiStruct.evolve(model, {
        foundationStep: value,
        announcement: `${value} step selected.`,
      }),
    }),
    RemovedTool: ({ value }) => ({
      model: UiStruct.evolve(model, {
        selectedTools: (values) => values.filter((selected) => selected !== value),
        announcement: `${value} removed from the selected tools.`,
      }),
    }),
    SelectedView: ({ value }) => ({
      model: UiStruct.evolve(model, {
        selectedView: value,
        announcement: `${value} view selected.`,
      }),
    }),
    ToggledUpdates: ({ isChecked }) => ({
      model: UiStruct.evolve(model, {
        receivesUpdates: isChecked,
        announcement: `Product updates ${isChecked ? "enabled" : "disabled"}.`,
      }),
    }),
    ToggledSecurityAlerts: ({ isChecked }) => ({
      model: UiStruct.evolve(model, {
        securityAlerts: isChecked,
        announcement: `Security alerts ${isChecked ? "enabled" : "disabled"}.`,
      }),
    }),
    ToggledTerms: ({ isChecked }) => ({
      model: UiStruct.evolve(model, {
        termsAccepted: isChecked,
        announcement: `Workspace terms ${isChecked ? "accepted" : "cleared"}.`,
      }),
    }),
    ToggledMixedPermissions: ({ isChecked }) => ({
      model: UiStruct.evolve(model, {
        mixedPermissions: isChecked,
        announcement: `Team permissions ${isChecked ? "selected" : "cleared"}.`,
      }),
    }),
    ToggledDetails: ({ isOpen }) => ({
      model: UiStruct.evolve(model, {
        isDetailsOpen: isOpen,
        announcement: `Disclosure ${isOpen ? "expanded" : "collapsed"}.`,
      }),
    }),
    ToggledComponent: ({ component, isOpen }) => ({
      model: UiStruct.evolve(model, {
        openComponent: isOpen ? component : "",
        announcement: `${component} ${isOpen ? "opened" : "closed"}.`,
      }),
    }),
    ChangedSlider: ({ value }) => ({
      model: UiStruct.evolve(model, {
        sliderValue: value,
        announcement: `Slider changed to ${value}.`,
      }),
    }),
    ChangedOtp: ({ value }) => ({
      model: UiStruct.evolve(model, { otp: value }),
    }),
    ChangedCommandQuery: ({ value }) => ({
      model: UiStruct.evolve(model, { commandQuery: value }),
    }),
    SelectedPage: ({ page }) => ({
      model: UiStruct.evolve(model, {
        page,
        announcement: `Page ${page} selected.`,
      }),
    }),
    SelectedCalendarDay: ({ day }) => ({
      model: UiStruct.evolve(model, {
        selectedCalendarDay: day,
        announcement: `September ${day} selected.`,
      }),
    }),
    ClickedAction: ({ action }) => ({
      model: UiStruct.evolve(model, { announcement: `${action} button selected.` }),
    }),
    ClickedCopySnippet: () => ({
      model,
      commands: [CopySnippet.make({ text: catalogSnippet })],
    }),
    CompletedCopySnippet: ({ isCopied }) =>
      isCopied
        ? {
            model: UiStruct.evolve(model, { isSnippetCopied: true }),
            commands: [ClearCopiedSnippet.make()],
          }
        : {
            model: UiStruct.evolve(model, {
              announcement: "Clipboard access is unavailable.",
            }),
          },
    ClearedCopiedSnippet: () => ({
      model: UiStruct.evolve(model, { isSnippetCopied: false }),
    }),
  });
