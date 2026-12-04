import { Schema as S } from "effect";

import * as Desktop from "./desktop";

export const Department = S.Literals(["Engineering", "Operations", "People"]);
export type Department = typeof Department.Type;

export const View = S.Literals(["Overview", "Details", "Activity"]);
export type View = typeof View.Type;

export const DemoAction = S.Literals(["Edit", "Duplicate", "Delete"]);
export type DemoAction = typeof DemoAction.Type;

export const Tool = S.Literals(["Menu", "Popover", "Combobox", "Toast"]);
export type Tool = typeof Tool.Type;

export const FoundationStep = S.Literals(["Compose", "Validate", "Ship"]);
export type FoundationStep = typeof FoundationStep.Type;

export const AnswerPresentation = S.Literals(["control", "value"]);
export type AnswerPresentation = typeof AnswerPresentation.Type;

export const ToastVariant = S.Literals(["info", "success", "warning", "error"]);
export type ToastVariant = typeof ToastVariant.Type;

export const Model = S.Struct({
  desktop: Desktop.Model,
  isDialogOpen: S.Boolean,
  isDepartmentSelectOpen: S.Boolean,
  statefulCommandQuery: S.String,
  isActionMenuOpen: S.Boolean,
  isPopoverOpen: S.Boolean,
  isTooltipOpen: S.Boolean,
  isDepartmentComboboxOpen: S.Boolean,
  departmentComboboxQuery: S.String,
  isToolComboboxOpen: S.Boolean,
  toolComboboxQuery: S.String,
  toastCount: S.Int,
  name: S.String,
  email: S.String,
  notes: S.String,
  department: Department,
  selectedTools: S.Array(Tool),
  foundationStep: FoundationStep,
  selectedView: View,
  receivesUpdates: S.Boolean,
  securityAlerts: S.Boolean,
  termsAccepted: S.Boolean,
  mixedPermissions: S.Boolean,
  isDetailsOpen: S.Boolean,
  openComponent: S.String,
  sliderValue: S.Number,
  otp: S.String,
  commandQuery: S.String,
  page: S.Int,
  selectedCalendarDay: S.Int,
  isSnippetCopied: S.Boolean,
  announcement: S.String,
  answerPresentation: AnswerPresentation,
  committedReference: S.String,
  zoom: S.Int,
});
export type Model = typeof Model.Type;

export const catalogSnippet = `{% if applicant.citizenship == "citizen" %}
  {{ applicant.legal_name | upcase }}
{% else %}
  {{ applicant.alien_number | default: "N/A" }}
{% endif %}`;

export const initialModel: Model = {
  desktop: Desktop.initialModel,
  isDialogOpen: false,
  isDepartmentSelectOpen: false,
  statefulCommandQuery: "",
  isActionMenuOpen: false,
  isPopoverOpen: false,
  isTooltipOpen: false,
  isDepartmentComboboxOpen: false,
  departmentComboboxQuery: "",
  isToolComboboxOpen: false,
  toolComboboxQuery: "",
  toastCount: 0,
  name: "Maya Chen",
  email: "maya@",
  notes: "Keep the experience concise and welcoming.",
  department: "People",
  selectedTools: ["Combobox", "Toast"],
  foundationStep: "Validate",
  selectedView: "Overview",
  receivesUpdates: true,
  securityAlerts: false,
  termsAccepted: false,
  mixedPermissions: false,
  isDetailsOpen: true,
  openComponent: "",
  sliderValue: 25,
  otp: "123",
  commandQuery: "",
  page: 2,
  selectedCalendarDay: 4,
  isSnippetCopied: false,
  announcement: "UI component demo ready.",
  answerPresentation: "value",
  committedReference: "EMP-2041",
  zoom: 100,
};
