import {
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Minus,
  Plus,
  Send,
  Settings,
  User,
} from "@lucide/icons";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import {
  applySx,
  Badge,
  Button,
  ButtonGroup,
  Checkbox,
  Disclosure,
  Field,
  Fieldset,
  Icon,
  Input,
  Label,
  Layout,
  NumberField,
  Panel,
  RadioGroup,
  SegmentedControl,
  Select,
  Switch,
  Toolbar,
} from "@foldworks/ui";

import { catalogView, loadingFeedbackView } from "./catalog-view";
import * as Desktop from "./desktop";
import { financeShowcase } from "./finance-showcase";
import { financeStyles } from "./finance-styles";
import { Message } from "./message";
import type { Model } from "./model";
import { uiKitStyles as styles } from "./styles";

const uiKitDepartmentFromString = (
  value: string,
  fallback: Model["department"],
): Model["department"] =>
  value === "Engineering" || value === "Operations" || value === "People" ? value : fallback;

const group = (
  label: string,
  children: ReadonlyArray<View.Input<Message>>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applySx(styles.group))
    .children(h.p.pipe(applySx(styles.groupLabel)).children(label), ...children);

const buttonsPanel = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  Panel.view(h, {
    title: "Button",
    description:
      "Intent variants, a link-styled action, four text sizes, icon tools, and controlled disabled states.",
    children: [
      Layout.stack(h, {
        gap: "lg",
        children: [
          group(
            "Variants",
            [
              Layout.row(h, {
                gap: "sm",
                wrap: true,
                children: [
                  Button.view(h, {
                    label: "Primary",
                    onClick: Message.ClickedAction({ action: "Primary" }),
                  }),
                  Button.view(h, {
                    label: "Secondary",
                    variant: "secondary",
                    onClick: Message.ClickedAction({ action: "Secondary" }),
                  }),
                  Button.view(h, {
                    label: "Outline",
                    variant: "outline",
                    onClick: Message.ClickedAction({ action: "Outline" }),
                  }),
                  Button.view(h, {
                    label: "Ghost",
                    variant: "ghost",
                    onClick: Message.ClickedAction({ action: "Ghost" }),
                  }),
                  Button.view(h, {
                    label: "Danger",
                    variant: "danger",
                    onClick: Message.ClickedAction({ action: "Danger" }),
                  }),
                  Button.view(h, {
                    label: "Link",
                    variant: "link",
                    onClick: Message.ClickedAction({ action: "Link" }),
                  }),
                ],
              }),
            ],
            h,
          ),
          h.hr.pipe(applySx(styles.divider)),
          group(
            "Sizes and states",
            [
              Layout.row(h, {
                gap: "sm",
                wrap: true,
                children: [
                  Button.view(h, {
                    label: "Extra small",
                    size: "xs",
                    variant: "outline",
                    onClick: Message.ClickedAction({ action: "Extra small" }),
                  }),
                  Button.view(h, {
                    label: "Small",
                    size: "sm",
                    variant: "outline",
                    onClick: Message.ClickedAction({ action: "Small" }),
                  }),
                  Button.view(h, {
                    label: "Default",
                    onClick: Message.ClickedAction({ action: "Default" }),
                  }),
                  Button.view(h, {
                    label: "Large",
                    size: "lg",
                    variant: "outline",
                    onClick: Message.ClickedAction({ action: "Large" }),
                  }),
                  Button.view(h, {
                    icon: Plus,
                    size: "icon",
                    ariaLabel: "Create item",
                    onClick: Message.ClickedAction({ action: "Create item" }),
                  }),
                  Button.view(h, {
                    label: "With icon",
                    icon: Check,
                    variant: "secondary",
                    onClick: Message.ClickedAction({ action: "Icon" }),
                  }),
                  Button.view(h, {
                    label: "Continue",
                    trailingIcon: ArrowRight,
                    variant: "ghost",
                    onClick: Message.ClickedAction({ action: "Continue" }),
                  }),
                  Button.view(h, { label: "Disabled", isDisabled: true }),
                ],
              }),
              Button.view(h, {
                label: "Full-width action",
                isFullWidth: true,
                variant: "outline",
                onClick: Message.ClickedAction({ action: "Full-width" }),
              }),
            ],
            h,
          ),
          h.hr.pipe(applySx(styles.divider)),
          group(
            "Icon tools",
            [
              Layout.row(h, {
                gap: "lg",
                wrap: true,
                children: [
                  ButtonGroup.view(h, {
                    ariaLabel: "Pages",
                    children: [
                      Button.icon(h, {
                        icon: ChevronLeft,
                        label: "Previous page",
                        size: "sm",
                        isDisabled: model.page <= 1,
                        onClick: Message.SelectedPage({ page: model.page - 1 }),
                      }),
                      h.span.pipe(applySx(styles.toolReadout)).children(`Page ${model.page} of 4`),
                      Button.icon(h, {
                        icon: ChevronRight,
                        label: "Next page",
                        size: "sm",
                        isDisabled: model.page >= 4,
                        onClick: Message.SelectedPage({ page: model.page + 1 }),
                      }),
                    ],
                  }),
                  ButtonGroup.view(h, {
                    ariaLabel: "Zoom",
                    children: [
                      Button.icon(h, {
                        icon: Minus,
                        label: "Zoom out",
                        size: "sm",
                        variant: "outline",
                        isDisabled: model.zoom <= 50,
                        onClick: Message.ChangedZoom({ zoom: model.zoom - 25 }),
                      }),
                      h.span.pipe(applySx(styles.toolReadout)).children(`${model.zoom}%`),
                      Button.icon(h, {
                        icon: Plus,
                        label: "Zoom in",
                        size: "sm",
                        variant: "outline",
                        isDisabled: model.zoom >= 200,
                        onClick: Message.ChangedZoom({ zoom: model.zoom + 25 }),
                      }),
                    ],
                  }),
                  Button.view(h, {
                    label: "Back to journeys",
                    icon: ChevronLeft,
                    variant: "link",
                    size: "sm",
                    onClick: Message.ClickedAction({ action: "Back to journeys" }),
                  }),
                ],
              }),
            ],
            h,
          ),
        ],
      }),
    ],
  });

const badgesPanel = (h: Html.H<Message>): View.Content<Message> =>
  Panel.view(h, {
    title: "Badge",
    description: "Semantic tones stay generic so applications can map domain states onto them.",
    children: [
      Layout.row(h, {
        gap: "sm",
        wrap: true,
        children: [
          Badge.view(h, { label: "Neutral", tone: "neutral" }),
          Badge.view(h, { label: "Active", tone: "success", dot: true }),
          Badge.view(h, { label: "Pending", tone: "warning", dot: true }),
          Badge.view(h, { label: "Blocked", tone: "danger", dot: true }),
          Badge.view(h, { label: "Information", tone: "info", dot: true }),
        ],
      }),
    ],
  });

const iconsPanel = (h: Html.H<Message>): View.Content<Message> =>
  Panel.view(h, {
    title: "Icon",
    description: "Tree-shakeable Lucide data rendered as declarative Foldkit SVG.",
    children: [
      Layout.row(h, {
        gap: "sm",
        wrap: true,
        children: [
          h.div
            .pipe(applySx(styles.iconSample))
            .children(Icon.view(h, { icon: User, size: 16 }), "16px"),
          h.div
            .pipe(applySx(styles.iconSample))
            .children(Icon.view(h, { icon: CalendarDays, size: 20, strokeWidth: 1.75 }), "20px"),
          h.div
            .pipe(applySx(styles.iconSample))
            .children(Icon.view(h, { icon: Settings, size: 24, strokeWidth: 1.5 }), "24px"),
          h.div
            .pipe(applySx(styles.iconSample))
            .children(Icon.view(h, { icon: Bell, size: 18, label: "Notifications" }), "Labeled"),
        ],
      }),
    ],
  });

const fieldsPanel = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.div.pipe(applySx(styles.wide)).children(
    Panel.view(h, {
      title: "Field, input, textarea, and select",
      description: "Default, required, invalid, read-only, disabled, and compact control states.",
      children: [
        h.div.pipe(applySx(styles.fieldGrid)).children(
          Field.input(h, {
            id: "ui-kit-name",
            label: "Display name",
            description: "A controlled text input.",
            value: model.name,
            placeholder: "Enter a name",
            onInput: (value) => Message.ChangedName({ value }),
          }),
          Field.select(h, {
            id: "ui-kit-department",
            label: "Department",
            description: "A labeled native select.",
            value: model.department,
            onChange: (value) =>
              Message.SelectedDepartment({
                value: uiKitDepartmentFromString(value, model.department),
              }),
            options: [
              { value: "Engineering", label: "Engineering" },
              { value: "Operations", label: "Operations" },
              { value: "People", label: "People" },
            ],
          }),
          Field.input(h, {
            id: "ui-kit-email",
            label: "Work email",
            description: "Used for account notifications.",
            ...(model.email.includes("@") && model.email.includes(".")
              ? {}
              : { error: "Enter a complete email address." }),
            isRequired: true,
            type: "email",
            value: model.email,
            placeholder: "name@company.com",
            onInput: (value) => Message.ChangedEmail({ value }),
          }),
          Field.input(h, {
            id: "ui-kit-compact",
            label: "Compact input",
            value: "Compact density",
            density: "compact",
          }),
          Field.input(h, {
            id: "ui-kit-readonly",
            label: "Account ID",
            description: "Read-only values remain selectable.",
            value: "acct_01HRZ8M4Q2",
            isReadOnly: true,
          }),
          Field.select(h, {
            id: "ui-kit-disabled",
            label: "Billing region",
            value: "Managed automatically",
            isDisabled: true,
            options: [{ value: "Managed automatically", label: "Managed automatically" }],
          }),
          h.div.pipe(applySx(styles.fullWidth)).children(
            Field.textarea(h, {
              id: "ui-kit-notes",
              label: "Notes",
              description: "Textarea resizing remains available to the user.",
              value: model.notes,
              onInput: (value) => Message.ChangedNotes({ value }),
            }),
          ),
        ),
      ],
    }),
  );

const departmentOptions = [
  { value: "Engineering", label: "Engineering" },
  { value: "Operations", label: "Operations" },
  { value: "People", label: "People" },
] as const;

const answersPanel = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const presentation = model.answerPresentation;
  return h.div.pipe(applySx(styles.wide)).children(
    Panel.view(h, {
      title: "Read-only answers",
      description:
        "The same controls in review mode show each answer legibly. Read-only answers stay focusable and selectable; they are not disabled.",
      children: [
        Layout.stack(h, {
          gap: "lg",
          children: [
            SegmentedControl.view(h, {
              value: presentation,
              ariaLabel: "Answer presentation",
              options: [
                { value: "control", label: "Edit" },
                { value: "value", label: "Review" },
              ],
              onChange: (value) => Message.SelectedAnswerPresentation({ value }),
            }),
            h.div.pipe(applySx(styles.fieldGrid)).children(
              Field.input(h, {
                id: "ui-kit-answer-name",
                label: "Legal name",
                value: model.name,
                presentation,
                onInput: (value) => Message.ChangedName({ value }),
              }),
              Field.select(h, {
                id: "ui-kit-answer-department",
                label: "Department",
                value: model.department,
                presentation,
                onChange: (value) =>
                  Message.SelectedDepartment({
                    value: uiKitDepartmentFromString(value, model.department),
                  }),
                options: departmentOptions,
              }),
              Field.input(h, {
                id: "ui-kit-answer-email",
                label: "Work email",
                description: "Required before the offer is sent.",
                value: model.email,
                presentation,
                isRequired: true,
                ...(model.email.includes("@") && model.email.includes(".")
                  ? {}
                  : { error: "Enter a complete email address." }),
                onInput: (value) => Message.ChangedEmail({ value }),
              }),
              Field.input(h, {
                id: "ui-kit-answer-preferred-name",
                label: "Preferred name",
                description: "Optional; unanswered values show a dash.",
                presentation,
              }),
              NumberField.view(h, {
                id: "ui-kit-answer-completion",
                label: "Completion",
                value: model.sliderValue,
                min: 0,
                max: 100,
                step: 5,
                presentation,
                formatValue: (value) => `${value}%`,
                onChange: (value) => Message.ChangedSlider({ value: value ?? 0 }),
              }),
              h.div.pipe(applySx(styles.answerGroup)).children(
                h.span
                  .id("ui-kit-answer-team-label")
                  .pipe(applySx(styles.answerLabel))
                  .children("Team"),
                RadioGroup.view(h, {
                  name: "ui-kit-answer-team",
                  value: model.department,
                  ariaLabel: "Team",
                  presentation,
                  options: departmentOptions,
                  onChange: (value) => Message.SelectedDepartment({ value }),
                }),
              ),
              h.div.pipe(applySx(styles.answerGroup)).children(
                Label.view(h, {
                  id: "ui-kit-answer-reference-label",
                  for: "ui-kit-answer-reference",
                  children: ["Employee reference (commits on blur)"],
                }),
                Input.view(h, {
                  id: "ui-kit-answer-reference",
                  ariaLabelledBy: "ui-kit-answer-reference-label",
                  value: model.committedReference,
                  presentation,
                  onChange: (value) => Message.CommittedReference({ value }),
                }),
              ),
              h.div.pipe(applySx(styles.fullWidth)).children(
                Checkbox.view(h, {
                  id: "ui-kit-answer-terms",
                  label: "Accepted the workspace terms",
                  isChecked: model.termsAccepted,
                  presentation,
                  onToggle: (isChecked) => Message.ToggledTerms({ isChecked }),
                }),
              ),
              h.div.pipe(applySx(styles.fullWidth)).children(
                Field.textarea(h, {
                  id: "ui-kit-answer-notes",
                  label: "Notes",
                  value: model.notes,
                  presentation,
                  onInput: (value) => Message.ChangedNotes({ value }),
                }),
              ),
            ),
          ],
        }),
      ],
    }),
  );
};

const controlsPanel = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  Panel.view(h, {
    title: "Selection controls",
    description: "Compact controls for toolbars and local view switching.",
    children: [
      Layout.stack(h, {
        gap: "lg",
        children: [
          group(
            "Segmented control",
            [
              SegmentedControl.view(h, {
                value: model.selectedView,
                ariaLabel: "UI kit view",
                options: [
                  { value: "Overview", label: "Overview" },
                  { value: "Details", label: "Details" },
                  { value: "Activity", label: "Activity" },
                ],
                onChange: (value) => Message.SelectedView({ value }),
              }),
              SegmentedControl.view(h, {
                value: model.selectedView,
                ariaLabel: "Form pages",
                options: [
                  {
                    value: "Overview",
                    label: "Identity",
                    count: 2,
                    countLabel: "2 hidden fields",
                  },
                  {
                    value: "Details",
                    label: "Employment",
                    needsAttention: true,
                    attentionLabel: "Linked field is on this page",
                  },
                  {
                    value: "Activity",
                    label: "Review",
                    count: 0,
                    countLabel: "No hidden fields",
                  },
                ],
                onChange: (value) => Message.SelectedView({ value }),
              }),
            ],
            h,
          ),
          group(
            "Compact select",
            [
              h.div.pipe(applySx(styles.compactControl)).children(
                Select.control(h, {
                  value: model.department,
                  ariaLabel: "Compact department",
                  onChange: (value) =>
                    Message.SelectedDepartment({
                      value: uiKitDepartmentFromString(value, model.department),
                    }),
                  options: [
                    { value: "Engineering", label: "Engineering" },
                    { value: "Operations", label: "Operations" },
                    { value: "People", label: "People" },
                  ],
                }),
              ),
            ],
            h,
          ),
          h.div
            .pipe(applySx(styles.controlState))
            .children(h.span.children("Current view"), h.strong.children(model.selectedView)),
        ],
      }),
    ],
  });

const choiceControlsPanel = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  Panel.view(h, {
    title: "Choice and disclosure",
    description:
      "Accessible Foldkit behavior with consistent labels, supporting copy, and state styling.",
    children: [
      Fieldset.view(h, {
        id: "ui-kit-preferences",
        legend: "Preferences",
        description: "Controlled values live in the UI kit model.",
        children: [
          Checkbox.view(h, {
            id: "ui-kit-terms",
            label: "Accept the workspace terms",
            description: "Required before publishing a workspace.",
            isChecked: model.termsAccepted,
            onToggle: (isChecked) => Message.ToggledTerms({ isChecked }),
          }),
          Checkbox.view(h, {
            id: "ui-kit-permissions",
            label: "Team permissions",
            description: "Some workspace roles are currently selected.",
            isChecked: model.mixedPermissions,
            isIndeterminate: !model.mixedPermissions,
            onToggle: (isChecked) => Message.ToggledMixedPermissions({ isChecked }),
          }),
          Checkbox.view(h, {
            id: "ui-kit-disabled-checkbox",
            label: "Managed by your organization",
            isChecked: true,
            isDisabled: true,
            onToggle: () => Message.ClickedAction({ action: "Disabled checkbox" }),
          }),
          Switch.view(h, {
            id: "ui-kit-updates",
            label: "Product updates",
            description: "Receive a concise monthly summary.",
            isChecked: model.receivesUpdates,
            onToggle: (isChecked) => Message.ToggledUpdates({ isChecked }),
          }),
          Switch.view(h, {
            id: "ui-kit-security-alerts",
            label: "Security alerts",
            description: "Get notified when a new device signs in.",
            isChecked: model.securityAlerts,
            onToggle: (isChecked) => Message.ToggledSecurityAlerts({ isChecked }),
          }),
          Switch.view(h, {
            id: "ui-kit-disabled-switch",
            label: "Automatic backups",
            description: "Required on this plan.",
            isChecked: true,
            isDisabled: true,
            onToggle: () => Message.ClickedAction({ action: "Disabled switch" }),
          }),
        ],
      }),
      Disclosure.view(h, {
        id: "ui-kit-disclosure",
        label: "Why these controls are wrappers",
        isOpen: model.isDetailsOpen,
        onToggle: (isOpen) => Message.ToggledDetails({ isOpen }),
        children: [
          "Foldkit owns keyboard behavior and ARIA. The wrapper contributes tokens, layout, and visual states.",
        ],
      }),
      Disclosure.view(h, {
        id: "ui-kit-disabled-disclosure",
        label: "Managed account details",
        isOpen: false,
        isDisabled: true,
        onToggle: () => Message.ClickedAction({ action: "Disabled disclosure" }),
        children: ["This content is unavailable."],
      }),
    ],
  });

const compositionPanel = (h: Html.H<Message>): View.Content<Message> =>
  Panel.view(h, {
    title: "Panel and Layout",
    description:
      "Composition helpers provide consistent grouping without owning product semantics.",
    children: [
      Layout.stack(h, {
        gap: "sm",
        children: [
          Layout.row(h, {
            gap: "sm",
            wrap: true,
            children: [
              h.div.pipe(applySx(styles.layoutTile)).children("Row item A"),
              h.div.pipe(applySx(styles.layoutTile)).children("Row item B"),
              h.div.pipe(applySx(styles.layoutTile)).children("Row item C"),
            ],
          }),
          h.div.pipe(applySx(styles.layoutTile)).children("Stack item"),
          Fieldset.view(h, {
            id: "ui-kit-disabled-fieldset",
            legend: "Disabled fieldset",
            description: "Fieldset state is inherited by its native controls.",
            isDisabled: true,
            children: [
              Field.input(h, {
                id: "ui-kit-fieldset-input",
                label: "Organization policy",
                value: "Editing disabled",
              }),
            ],
          }),
        ],
      }),
    ],
  });

const toolbarPanel = (h: Html.H<Message>): View.Content<Message> =>
  h.div.pipe(applySx(styles.wide)).children(
    Panel.view(h, {
      title: "Toolbar",
      description: "A reusable page heading with leading content and responsive actions.",
      children: [
        h.div.pipe(applySx(styles.toolbarPreview)).children(
          Toolbar.view(h, {
            title: "Employee workflow",
            description: "Last edited a few seconds ago",
            leading: [Badge.view(h, { label: "Draft", tone: "warning" })],
            actions: [
              Button.view(h, {
                label: "Preview",
                icon: Eye,
                variant: "outline",
                size: "sm",
                onClick: Message.ClickedAction({ action: "Preview" }),
              }),
              Button.view(h, {
                label: "Publish",
                icon: Send,
                size: "sm",
                onClick: Message.ClickedAction({ action: "Publish" }),
              }),
            ],
          }),
        ),
      ],
    }),
  );

const tokensPanel = (h: Html.H<Message>): View.Content<Message> => {
  const tokens = [
    ["Background", styles.swatchBackground],
    ["Card", styles.swatchCard],
    ["Muted", styles.swatchMuted],
    ["Primary", styles.swatchPrimary],
    ["Border", styles.swatchBorder],
    ["Ring", styles.swatchRing],
    ["Success", styles.swatchSuccess],
    ["Warning", styles.swatchWarning],
    ["Destructive", styles.swatchDanger],
    ["Information", styles.swatchInfo],
    ["Selection", styles.swatchSelection],
    ["Drop target", styles.swatchDropTarget],
  ] as const;
  return h.div.pipe(applySx(styles.wide)).children(
    Panel.view(h, {
      title: "Semantic tokens",
      description: "Shadcn-compatible OKLCH roles feed the Foldkit and application-level tokens.",
      children: [
        h.div
          .pipe(applySx(styles.tokenGrid))
          .children(
            ...tokens.map(([label, swatch]) =>
              h.div
                .pipe(applySx(styles.token))
                .children(
                  h.div.pipe(applySx(styles.swatch, swatch)),
                  h.span.pipe(applySx(styles.tokenLabel)).children(label),
                ),
            ),
          ),
      ],
    }),
  );
};

export const uiKitView = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.div
    .pipe(applySx(styles.viewport))
    .attr("data-ui-kit", "true")
    .children(
      h.div.pipe(applySx(styles.content)).children(
        h.p.pipe(applySx(styles.srOnly)).attr("aria-live", "polite").children(model.announcement),
        financeShowcase(model, h),
        Desktop.view(model.desktop, (message) => Message.GotDesktop({ message }), h),
        h.header
          .pipe(applySx(financeStyles.sectionIntro))
          .children(
            h.div
              .pipe(applySx(financeStyles.sectionCopy))
              .children(
                h.span.pipe(applySx(financeStyles.eyebrow)).children("Primitive library"),
                h.h2
                  .pipe(applySx(financeStyles.sectionTitle))
                  .children("Complete component catalog"),
                h.p
                  .pipe(applySx(financeStyles.sectionDescription))
                  .children(
                    "Every Foldworks UI primitive, state, and composition remains available below the application examples.",
                  ),
              ),
            Badge.view(h, { label: "Foundations + catalog", tone: "info" }),
          ),
        Panel.view(h, {
          title: "Interaction support",
          description:
            "The stateful menu, popover, tooltip, comboboxes, toasts, tabs, dialog, select, and command palette below use styled Foldkit submodels.",
          children: [
            h.p.children(
              "Other catalog examples have different behavior limits. Check the capability guide when choosing a component.",
            ),
            h.a
              .attr("href", "/docs/ui/capabilities.md")
              .attr("target", "_blank")
              .attr("rel", "noopener")
              .children("Component capabilities"),
            " · ",
            h.a
              .attr("href", "/docs/ui/stateful.md")
              .attr("target", "_blank")
              .attr("rel", "noopener")
              .children("Stateful integration examples"),
            " · ",
            h.a
              .attr("href", "/docs/ui/primitives.md")
              .attr("target", "_blank")
              .attr("rel", "noopener")
              .children("Foundational primitives"),
          ],
        }),
        h.div
          .pipe(applySx(styles.sectionGrid))
          .children(
            h.div.pipe(applySx(styles.wide)).children(catalogView(model, h)),
            buttonsPanel(model, h),
            badgesPanel(h),
            iconsPanel(h),
            fieldsPanel(model, h),
            answersPanel(model, h),
            controlsPanel(model, h),
            choiceControlsPanel(model, h),
            compositionPanel(h),
            toolbarPanel(h),
            tokensPanel(h),
            loadingFeedbackView(h),
          ),
      ),
    );

export const view = uiKitView;
