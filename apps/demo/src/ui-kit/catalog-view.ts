import {
  Eye,
  EyeOff,
  FileText,
  Folder,
  Inbox,
  Paperclip,
  Search,
  Settings,
  User,
} from "@lucide/icons";
import { Schema as S } from "effect";
import { UiSchema, type View } from "effect/ui";
import { Html } from "effect/ui/html";
import { highlight } from "@foldworks/code-editor";
import {
  Accordion,
  Alert,
  AlertDialog,
  AppHeader,
  applySx,
  AspectRatio,
  Attachment,
  Avatar,
  Badge,
  Breadcrumb,
  Bubble,
  Button,
  ButtonGroup,
  Calendar,
  Card,
  Carousel,
  Chart,
  CodeBlock,
  Collapsible,
  Combobox,
  ContextMenu,
  DescriptionList,
  Direction,
  Drawer,
  DropdownMenu,
  Empty,
  Form,
  Heading,
  HoverCard,
  Icon,
  Input,
  InputGroup,
  InputOtp,
  Item,
  Kbd,
  Label,
  Layout,
  Legend,
  Link,
  Loader,
  Marker,
  Menubar,
  Message as ChatMessage,
  MessageScroller,
  NativeSelect,
  NavigationMenu,
  NumberField,
  Pagination,
  Popover,
  Progress,
  RadioGroup,
  Resizable,
  ScrollArea,
  Separator,
  Sheet,
  Sidebar,
  Skeleton,
  Slider,
  Sonner,
  Spinner,
  SplitView,
  Stat,
  Stateful,
  Stepper,
  TabBar,
  Table,
  Tag,
  Text,
  Textarea,
  Toggle,
  ToggleGroup,
  Tooltip,
  VisuallyHidden,
} from "@foldworks/ui";

import {
  AccountTabs,
  ActionMenu,
  DepartmentCombobox,
  DepartmentSelect,
  ToolCombobox,
} from "./components";
import { Message } from "./message";
import { catalogSnippet, type Model, ToastVariant } from "./model";
import { uiKitStyles as styles } from "./styles";

const action = (label: string) => Message.ClickedAction({ action: label });
const toggleComponent = (component: string, isOpen: boolean) =>
  Message.ToggledComponent({ component, isOpen });

const ToastTriggerMessage = UiSchema.TaggedEnum({
  Clicked: { variant: ToastVariant },
});

const ToastTriggerEvents = UiSchema.TaggedEnum({
  Requested: { variant: ToastVariant },
});

const ToastTriggers = Html.component({
  name: "CatalogToastTriggers",
  model: S.Struct({ count: S.Int }),
  message: ToastTriggerMessage,
  events: ToastTriggerEvents,
}).make({
  init: () => ({ count: 0 }),
  update: ($, message) =>
    ToastTriggerMessage.match(message, {
      Clicked: ({ variant }) => {
        const next = $.model.count + 1;
        return $.evolve({ count: next })
          .send(Stateful.Toast.Headless, {
            _tag: "RequestedAdd",
            toast: {
              id: `catalog-toast-${next}`,
              title: `${variant[0]!.toUpperCase()}${variant.slice(1)} notification`,
              description: "Hover to pause the timer or use Dismiss to remove it.",
              type: variant,
            },
          })
          .emit(ToastTriggerEvents.Requested({ variant }));
      },
    }),
  view: (h) =>
    Layout.Row.view(h, {
      gap: "sm",
      wrap: true,
      children: (["info", "success", "warning", "error"] as const).map((variant) =>
        Button.view(h, {
          label: `${variant[0]!.toUpperCase()}${variant.slice(1)} toast`,
          size: "sm",
          variant: variant === "error" ? "danger" : variant === "success" ? "primary" : "outline",
          onClick: ToastTriggerMessage.Clicked({ variant }),
        }),
      ),
    }),
});

const section = (
  title: string,
  children: ReadonlyArray<View.Input<Message>>,
  h: Html.H<Message>,
  wide = false,
): View.Content<Message> =>
  h.section
    .pipe(applySx(styles.catalogSection, wide && styles.catalogSectionWide))
    .children(h.h3.pipe(applySx(styles.catalogHeading)).children(title), ...children);

const departmentOptions = [
  { value: "Engineering", label: "Engineering", group: "Product" },
  { value: "Operations", label: "Operations", group: "Business", isDisabled: true },
  { value: "People", label: "People", keywords: ["team", "hr"], group: "Business" },
] as const;

const toolOptions = [
  { value: "Menu", label: "Menu", group: "Floating layers" },
  { value: "Popover", label: "Popover", group: "Floating layers" },
  { value: "Combobox", label: "Combobox", group: "Inputs" },
  { value: "Toast", label: "Toast", group: "Feedback" },
] as const;

const foundations = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  section(
    "First-principles foundations",
    [
      Layout.Container.view(h, {
        size: "full",
        query: true,
        padding: "none",
        children: [
          Layout.Stack.view(h, {
            gap: { base: "sm", lg: "lg" },
            responsiveTo: "container",
            children: [
              Heading.view(h, {
                level: 4,
                size: "lg",
                children: ["Semantic content and local layout"],
              }),
              Text.view(h, {
                tone: "muted",
                children: [
                  "Resize the page: this grid follows its container, while heading level and visual size remain independent.",
                ],
              }),
              Link.view(h, {
                href: "/docs/ui/primitives.md",
                target: "_blank",
                children: ["Read the primitives guide"],
              }),
              Layout.Grid.view(h, {
                columns: { base: 1, sm: 2, lg: 3 },
                gap: { base: "sm", lg: "lg" },
                responsiveTo: "container",
                children: ["Container query", "Responsive gap", "One-to-twelve columns"].map(
                  (label) => h.div.pipe(applySx(styles.catalogTile)).children(label),
                ),
              }),
              Layout.Row.view(h, {
                direction: { base: "column", sm: "row" },
                responsiveTo: "container",
                gap: "sm",
                align: "start",
                wrap: true,
                children: [
                  Tag.view(h, { label: "Static" }),
                  Tag.view(h, {
                    label: "Selectable",
                    isSelected: true,
                    onSelect: action("Selectable tag"),
                  }),
                  Tag.view(h, {
                    label: "Removable",
                    tone: "success",
                    onRemove: action("Remove tag"),
                  }),
                ],
              }),
              VisuallyHidden.view(h, {
                children: ["The layout examples above adapt without changing reading order."],
              }),
            ],
          }),
        ],
      }),
      NumberField.view(h, {
        id: "catalog-number",
        label: "Completion",
        value: model.sliderValue,
        min: 0,
        max: 100,
        step: 5,
        description: "Native number input with clamped step controls.",
        onChange: (value) => Message.ChangedSlider({ value: value ?? 0 }),
      }),
      Stepper.view(h, {
        currentStepId: model.foundationStep,
        steps: [
          { id: "Compose", label: "Compose", description: "Prepare the change" },
          { id: "Validate", label: "Validate", description: "Run checks" },
          { id: "Ship", label: "Ship", description: "Publish safely" },
        ],
        onSelect: (value) =>
          Message.SelectedFoundationStep({ value: value as "Compose" | "Validate" | "Ship" }),
      }),
    ],
    h,
    true,
  );

const statefulFoundations = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  section(
    "Stateful floating primitives",
    [
      Text.view(h, {
        tone: "muted",
        children: [
          "These examples run Foldkit state machines for keyboard navigation, focus return, dismissal, collision-aware anchoring, and timed lifecycle behavior.",
        ],
      }),
      h.div.pipe(applySx(styles.catalogOverlayButtons)).children(
        ActionMenu.view(
          {
            key: "catalog-action-menu",
            open: model.isActionMenuOpen,
            trigger: ["Stateful menu"],
            ariaLabel: "Document actions",
            items: [
              {
                value: "Edit",
                label: "Edit document",
                group: "Document",
                shortcut: "⌘E",
                media: [Icon.view(h, { icon: FileText, size: 15 })],
              },
              { value: "Duplicate", label: "Duplicate", group: "Document", shortcut: "⌘D" },
              { value: "Delete", label: "Delete", group: "Danger zone", isDestructive: true },
            ],
            onOpen: () => Message.SetActionMenuOpen({ open: true }),
            onClose: () => Message.SetActionMenuOpen({ open: false }),
            onPick: (value) => Message.SelectedActionMenu({ value }),
          },
          h,
        ),
        Stateful.Popover.view(h, {
          key: "catalog-stateful-popover",
          open: model.isPopoverOpen,
          trigger: ["Stateful popover"],
          ariaLabel: "Deployment details",
          showArrow: true,
          anchor: { side: "bottom", align: "start" },
          onOpen: () => Message.SetPopoverOpen({ open: true }),
          onClose: () => Message.SetPopoverOpen({ open: false }),
          content: [
            Layout.Stack.view(h, {
              gap: "sm",
              children: [
                Heading.view(h, { level: 5, size: "sm", children: ["Deployment details"] }),
                Text.view(h, {
                  size: "sm",
                  tone: "muted",
                  children: ["Anchored, portaled, focus-managed content."],
                }),
                Tag.view(h, { label: "Ready", tone: "success" }),
              ],
            }),
          ],
        }),
        Stateful.Tooltip.view(h, {
          key: "catalog-stateful-tooltip",
          open: model.isTooltipOpen,
          delay: 250,
          trigger: ["Hover or focus"],
          label: "Escape dismisses this collision-aware tooltip",
          onOpen: () => Message.SetTooltipOpen({ open: true }),
          onClose: () => Message.SetTooltipOpen({ open: false }),
        }),
      ),
      Layout.Grid.view(h, {
        columns: { base: 1, md: 2 },
        gap: "lg",
        children: [
          Layout.Stack.view(h, {
            gap: "sm",
            children: [
              Label.view(h, {
                for: "catalog-department-combobox",
                children: ["Single-select combobox"],
              }),
              DepartmentCombobox.view(
                {
                  key: "catalog-department-combobox",
                  id: "catalog-department-combobox",
                  open: model.isDepartmentComboboxOpen,
                  options: departmentOptions,
                  query: model.departmentComboboxQuery,
                  value: model.department,
                  ariaLabel: "Department combobox",
                  name: "stateful-department",
                  openOnFocus: true,
                  onOpen: () => Message.SetDepartmentComboboxOpen({ open: true }),
                  onClose: () => Message.SetDepartmentComboboxOpen({ open: false }),
                  onInputChange: (query) => Message.ChangedDepartmentComboboxQuery({ query }),
                  onSelect: (value) =>
                    Message.SelectedDepartmentCombobox({
                      value: Array.isArray(value) ? (value[0] ?? null) : value,
                    }),
                },
                h,
              ),
              Text.view(h, {
                size: "sm",
                tone: "muted",
                children: [`Selected: ${model.department}`],
              }),
            ],
          }),
          Layout.Stack.view(h, {
            gap: "sm",
            children: [
              Label.view(h, {
                for: "catalog-tool-combobox",
                children: ["Multi-select combobox"],
              }),
              ToolCombobox.view(
                {
                  key: "catalog-tool-combobox",
                  id: "catalog-tool-combobox",
                  open: model.isToolComboboxOpen,
                  multiple: true,
                  options: toolOptions,
                  query: model.toolComboboxQuery,
                  value: model.selectedTools,
                  ariaLabel: "UI tools combobox",
                  name: "stateful-tools",
                  openOnFocus: true,
                  onOpen: () => Message.SetToolComboboxOpen({ open: true }),
                  onClose: () => Message.SetToolComboboxOpen({ open: false }),
                  onInputChange: (query) => Message.ChangedToolComboboxQuery({ query }),
                  onSelect: (value) =>
                    Message.SelectedToolsCombobox({
                      values: Array.isArray(value) ? [...value] : value === null ? [] : [value],
                    }),
                },
                h,
              ),
              Layout.Row.view(h, {
                gap: "xs",
                wrap: true,
                children: model.selectedTools.map((value) =>
                  Tag.view(h, {
                    label: value,
                    isSelected: true,
                    onRemove: Message.RemovedTool({ value }),
                  }),
                ),
              }),
            ],
          }),
        ],
      }),
      Stateful.Toast.view(h, {
        key: "catalog-toasts",
        position: "BottomRight",
        timeout: 4000,
        ariaLabel: "Demo notifications",
        onDismiss: (id) => Message.DismissedToast({ id }),
        children: [
          ToastTriggers(h, {
            onEmit: {
              Requested: ({ variant }) => Message.RequestedToast({ variant }),
            },
          }),
        ],
      }),
    ],
    h,
    true,
  );

const dataDisplay = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  section(
    "Data display and feedback",
    [
      Alert.view(h, {
        title: "Deployment ready",
        description: "All checks completed successfully.",
      }),
      Alert.view(h, {
        title: "Payment failed",
        description: "Update the card on file.",
        tone: "danger",
      }),
      h.div
        .pipe(applySx(styles.catalogRow))
        .children(
          Avatar.view(h, { alt: "Maya Chen", fallback: "MC", size: "lg" }),
          Kbd.view(h, { keys: ["⌘", "K"] }),
          Spinner.view(h, { label: "Syncing" }),
        ),
      Progress.view(h, { value: model.sliderValue, ariaLabel: "Project completion" }),
      Skeleton.view(h, { label: "Loading account summary", height: "36px" }),
      Card.view(h, {
        title: "Team plan",
        description: "A complete card composition.",
        children: ["12 active members"],
        footer: [
          Button.view(h, {
            label: "Manage",
            size: "sm",
            variant: "outline",
            onClick: action("Manage team"),
          }),
        ],
      }),
      Item.view(h, {
        media: Icon.view(h, { icon: FileText, size: 18 }),
        title: "Quarterly report.pdf",
        description: "2.4 MB · Updated now",
        actions: [
          Button.view(h, {
            label: "Open",
            size: "sm",
            variant: "ghost",
            onClick: action("Open report"),
          }),
        ],
      }),
      Item.view(h, {
        title: "Review report activity",
        description: "Open the latest activity",
        trailing: ["3 new"],
        onClick: action("Review report activity"),
        isSelected: true,
      }),
      AspectRatio.view(h, {
        ratio: 3 / 1,
        children: [h.div.pipe(applySx(styles.catalogMedia)).children("Aspect ratio · 3:1")],
      }),
      Chart.view(h, { ariaLabel: "Monthly revenue", values: [34, 72, 56, 91, 68] }),
      Table.view(h, {
        caption: "Recent invoices",
        rowHeaders: true,
        columns: ["Invoice", "Status", { label: "Amount", align: "end" }],
        rows: [
          {
            key: "INV-024",
            cells: ["INV-024", "Paid", "$320"],
            onClick: action("Open invoice INV-024"),
            ariaLabel: "Open invoice INV-024",
            isSelected: true,
            tone: "success",
          },
          {
            key: "INV-025",
            cells: ["INV-025", "Pending", "$180"],
            onClick: action("Open invoice INV-025"),
            ariaLabel: "Open invoice INV-025",
            tone: "warning",
          },
        ],
      }),
      Empty.view(h, {
        media: Icon.view(h, { icon: Inbox, size: 18 }),
        title: "No messages",
        description: "New conversations will appear here.",
        actions: [Button.view(h, { label: "Compose", size: "sm", onClick: action("Compose") })],
      }),
      Sonner.view(h, {
        toasts: [
          { id: "saved", title: "Changes saved", description: "Your workspace is up to date." },
        ],
      }),
      Separator.view(h, { decorative: false }),
    ],
    h,
  );

const forms = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  section(
    "Forms and selection",
    [
      Form.view(h, {
        ariaLabel: "Component form example",
        onSubmit: action("Submit form"),
        children: [
          Label.view(h, { for: "catalog-input", children: ["Project name"] }),
          Input.view(h, {
            id: "catalog-input",
            value: model.name,
            placeholder: "Project name",
            onInput: (value) => Message.ChangedName({ value }),
          }),
        ],
      }),
      InputGroup.view(h, {
        prefix: [Icon.view(h, { icon: Search, size: 15 })],
        control: InputGroup.input(h, {
          ariaLabel: "Search projects",
          placeholder: "Search projects",
          value: model.commandQuery,
          onInput: (value) => Message.ChangedCommandQuery({ value }),
        }),
        suffix: [Kbd.view(h, { keys: ["/"] })],
      }),
      Textarea.view(h, {
        ariaLabel: "Project description",
        value: model.notes,
        onInput: (value) => Message.ChangedNotes({ value }),
      }),
      NativeSelect.view(h, {
        value: model.department,
        ariaLabel: "Native department select",
        onChange: (value) =>
          Message.SelectedDepartment({
            value: value === "Engineering" || value === "Operations" ? value : "People",
          }),
        options: ["Engineering", "Operations", "People"].map((value) => ({
          value,
          label: value,
        })),
      }),
      DepartmentSelect.view(
        {
          key: "catalog-select",
          open: model.isDepartmentSelectOpen,
          value: model.department,
          ariaLabel: "Custom department select",
          name: "department",
          options: [
            { value: "Engineering", label: "Engineering" },
            { value: "Operations", label: "Operations", isDisabled: true },
            { value: "People", label: "People" },
          ],
          onOpen: () => Message.SetDepartmentSelectOpen({ open: true }),
          onClose: () => Message.SetDepartmentSelectOpen({ open: false }),
          onSelect: (value) =>
            value === null
              ? Message.SetDepartmentSelectOpen({ open: false })
              : Message.SelectedDepartment({ value }),
        },
        h,
      ),
      InputOtp.view(h, {
        value: model.otp,
        length: 6,
        onInput: (value) => Message.ChangedOtp({ value }),
      }),
      RadioGroup.view(h, {
        name: "catalog-department",
        value: model.department,
        ariaLabel: "Catalog department",
        onChange: (value) => Message.SelectedDepartment({ value }),
        options: [
          { value: "Engineering", label: "Engineering" },
          { value: "Operations", label: "Operations" },
          { value: "People", label: "People" },
        ],
      }),
      Slider.view(h, {
        value: model.sliderValue,
        ariaLabel: "Completion",
        onChange: (value) => Message.ChangedSlider({ value }),
      }),
      h.div.pipe(applySx(styles.catalogRow)).children(
        Toggle.view(h, {
          label: "Bold",
          isPressed: model.termsAccepted,
          onToggle: (isChecked) => Message.ToggledTerms({ isChecked }),
        }),
        ToggleGroup.view(h, {
          values: [model.selectedView],
          ariaLabel: "Density",
          onChange: (values) => Message.SelectedView({ value: values[0] ?? "Overview" }),
          options: [
            { value: "Overview", label: "Comfortable" },
            { value: "Details", label: "Compact" },
            { value: "Activity", label: "Dense" },
          ],
        }),
      ),
      h.div.pipe(applySx(styles.catalogRow)).children(
        Toggle.view(h, {
          label: "Failing journeys only",
          isPressed: model.mixedPermissions,
          count: 0,
          countLabel: "0 journeys",
          onToggle: (isChecked) => Message.ToggledMixedPermissions({ isChecked }),
        }),
        ToggleGroup.view(h, {
          values: [model.selectedView],
          ariaLabel: "Form pages",
          onChange: (values) => Message.SelectedView({ value: values[0] ?? "Overview" }),
          options: [
            { value: "Overview", label: "Page 1", count: 3, countLabel: "3 hidden fields" },
            {
              value: "Details",
              label: "Page 2",
              needsAttention: true,
              attentionLabel: "Linked field is on this page",
            },
            { value: "Activity", label: "Page 3", isDisabled: true },
          ],
        }),
      ),
      ButtonGroup.view(h, {
        ariaLabel: "Alignment",
        children: [
          Button.view(h, {
            label: "Left",
            size: "sm",
            variant: "outline",
            onClick: action("Align left"),
          }),
          Button.view(h, {
            label: "Center",
            size: "sm",
            variant: "outline",
            onClick: action("Align center"),
          }),
          Button.view(h, {
            label: "Right",
            size: "sm",
            variant: "outline",
            onClick: action("Align right"),
          }),
        ],
      }),
    ],
    h,
  );

const navigation = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  section(
    "Navigation",
    [
      Breadcrumb.view(h, {
        items: [
          { label: "Home", href: "#" },
          { label: "Settings", href: "#" },
        ],
        current: "Billing",
      }),
      NavigationMenu.view(h, {
        items: [
          { label: "Products", href: "#" },
          { label: "Docs", href: "#" },
          { label: "Pricing", href: "#" },
        ],
      }),
      Pagination.view(h, {
        page: model.page,
        pageCount: 4,
        onChange: (page) => Message.SelectedPage({ page }),
      }),
      AccountTabs.view(
        {
          key: "catalog-tabs",
          value: model.selectedView,
          ariaLabel: "Account views",
          tabs: [
            { value: "Overview", label: "Overview", content: ["Account overview"] },
            { value: "Details", label: "Details", content: ["Account details"] },
            { value: "Activity", label: "Activity", content: ["Recent activity"] },
          ],
          onSelect: (value) => Message.SelectedView({ value }),
        },
        h,
      ),
      TabBar.view(h, {
        id: "catalog-tab-bar",
        ariaLabel: "Form views",
        value: model.selectedView,
        tabs: [
          { value: "Overview", label: "Overview" },
          {
            value: "Details",
            label: "Scenarios",
            badge: [Badge.view(h, { label: "2", tone: "danger" })],
          },
          { value: "PDF", label: "PDF", hint: "Not added", isDisabled: true },
          { value: "Translations", label: "Translations", hint: "Planned", isDisabled: true },
        ],
        onChange: (value) =>
          value === "PDF" || value === "Translations"
            ? action(value)
            : Message.SelectedView({ value }),
        trailing: [Badge.view(h, { label: "Ready", tone: "success", dot: true })],
      }),
      h.div.pipe(applySx(styles.catalogRow)).children(
        h.div.pipe(applySx(styles.catalogSidebar)).children(
          Sidebar.view(h, {
            header: [h.strong.children("Acme")],
            groups: [
              {
                label: "Workspace",
                items: [
                  {
                    label: "Overview",
                    href: "#",
                    isCurrent: true,
                    media: Icon.view(h, { icon: Folder, size: 15 }),
                  },
                  {
                    label: "Settings",
                    href: "#",
                    media: Icon.view(h, { icon: Settings, size: 15 }),
                  },
                ],
              },
            ],
            footer: ["maya@example.com"],
          }),
        ),
        h.div.pipe(applySx(styles.catalogSidebar)).children(
          Sidebar.view(h, {
            ariaLabel: "Form pages",
            groups: [
              {
                label: "Pages",
                items: [1, 2, 3].map((page) => ({
                  label: `Page ${page}`,
                  onClick: Message.SelectedPage({ page }),
                  isCurrent: model.page === page,
                  count: page * 4,
                  countLabel: `${page * 4} fields`,
                })),
              },
            ],
          }),
        ),
      ),
    ],
    h,
  );

const disclosureAndLayout = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  section(
    "Disclosure and layout",
    [
      Layout.Container.view(h, {
        query: true,
        size: "full",
        padding: "none",
        children: [
          AppHeader.view(h, {
            title: "Compliance library",
            breadcrumb: {
              items: [{ label: "Forms", onClick: action("Forms breadcrumb") }],
              current: "I-9",
            },
            status: [Badge.view(h, { label: "Staging", tone: "warning" })],
            actions: [
              Button.view(h, {
                label: "Help",
                size: "sm",
                variant: "ghost",
                onClick: action("Help"),
              }),
            ],
          }),
          SplitView.view(h, {
            responsiveTo: "container",
            collapseBelow: "sm",
            gap: "sm",
            ariaLabel: "Form and document",
            panes: [
              {
                key: "fields",
                label: "Fields",
                width: "minmax(12rem, 1fr)",
                children: [h.div.pipe(applySx(styles.catalogTile)).children("Field list")],
              },
              {
                key: "preview",
                label: "PDF preview",
                width: "minmax(12rem, 2fr)",
                sticky: true,
                children: [h.div.pipe(applySx(styles.catalogTile)).children("Document preview")],
              },
            ],
          }),
        ],
      }),
      Accordion.view(h, {
        items: [
          {
            id: "catalog-accordion-one",
            label: "Is it accessible?",
            isOpen: model.isDetailsOpen,
            onToggle: (isOpen) => Message.ToggledDetails({ isOpen }),
            children: ["Yes. Keyboard and ARIA behavior comes from Foldkit."],
          },
          {
            id: "catalog-accordion-two",
            label: "Can it be themed?",
            isOpen: false,
            onToggle: (isOpen) => Message.ToggledDetails({ isOpen }),
            children: ["Yes. Every color resolves through semantic CSS variables."],
          },
        ],
      }),
      Collapsible.view(h, {
        id: "catalog-collapsible",
        label: "Advanced options",
        isOpen: model.openComponent === "Collapsible",
        onToggle: (isOpen) => toggleComponent("Collapsible", isOpen),
        children: ["Additional configuration"],
      }),
      Carousel.view(h, {
        id: "catalog-carousel",
        slides: [1, 2, 3].map((value) => ({
          label: `Slide ${value}`,
          content: [h.div.pipe(applySx(styles.catalogTile)).children(`Carousel slide ${value}`)],
        })),
      }),
      Resizable.view(h, {
        ariaLabel: "Resizable panel",
        children: [
          h.div.pipe(applySx(styles.catalogTile)).children("Drag the bottom-right corner"),
        ],
      }),
      ScrollArea.view(h, {
        ariaLabel: "Release notes",
        maxHeight: "120px",
        children: [
          h.div
            .pipe(applySx(styles.catalogScrollContent))
            .children(
              ...Array.from({ length: 8 }, (_, index) =>
                h.div.pipe(applySx(styles.catalogScrollItem)).children(`Release note ${index + 1}`),
              ),
            ),
        ],
      }),
      Direction.view(h, {
        direction: "rtl",
        children: [
          h.div.pipe(applySx(styles.catalogTile)).children("Right-to-left direction scope"),
        ],
      }),
    ],
    h,
    true,
  );

const overlayDialog = (
  kind: "Dialog" | "AlertDialog" | "Sheet" | "Drawer",
  model: Model,
  h: Html.H<Message>,
): View.Content<Message> => {
  if (kind === "Dialog")
    return Stateful.Dialog.view(h, {
      key: "catalog-dialog",
      open: model.isDialogOpen,
      title: "Dialog example",
      description: "Edit your profile. Escape closes and restores focus to the trigger.",
      onOpen: () => Message.SetDialogOpen({ open: true }),
      onClose: () => Message.SetDialogOpen({ open: false }),
      content: ({ initialFocus }, child) => [
        child.label.attr("for", "dialog-name").children("Display name"),
        Input.view(child, {
          id: "dialog-name",
          ariaLabel: "Display name",
          value: model.name,
          onInput: (value) => Message.ChangedName({ value }),
          modify: (el) => initialFocus(el as never) as never,
        }),
      ],
      footer: ({ close }, child) => [
        Button.view(child, {
          label: "Close",
          variant: "outline",
          modify: (el) => close(el as never) as never,
        }),
      ],
    });
  const component = kind === "AlertDialog" ? AlertDialog : kind === "Sheet" ? Sheet : Drawer;
  return component.view(h, {
    id: `catalog-${kind.toLocaleLowerCase()}`,
    title: kind === "AlertDialog" ? "Delete project?" : `${kind} example`,
    description:
      kind === "AlertDialog"
        ? "This action cannot be undone."
        : "A controlled overlay owned by the parent model.",
    children: ["Overlay content"],
    isOpen: model.openComponent === kind,
    onOpenChange: (isOpen) => toggleComponent(kind, isOpen),
    footer: [
      Button.view(h, {
        label: "Close",
        variant: "outline",
        onClick: toggleComponent(kind, false),
      }),
    ],
  });
};

const overlaysAndMenus = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const menuGroups = [
    {
      label: "Actions",
      items: [
        { id: "edit", label: "Edit", onSelect: action("Edit") },
        { id: "duplicate", label: "Duplicate", onSelect: action("Duplicate") },
        { id: "delete", label: "Delete", isDestructive: true, onSelect: action("Delete") },
      ],
    },
  ];
  return section(
    "Overlays, menus, and command",
    [
      h.div.pipe(applySx(styles.catalogOverlayButtons)).children(
        ...(["Dialog", "AlertDialog", "Sheet", "Drawer"] as const).map((kind) =>
          Button.view(h, {
            label: kind,
            size: "sm",
            variant: "outline",
            onClick:
              kind === "Dialog"
                ? Message.SetDialogOpen({ open: true })
                : toggleComponent(kind, true),
          }),
        ),
      ),
      overlayDialog("Dialog", model, h),
      overlayDialog("AlertDialog", model, h),
      overlayDialog("Sheet", model, h),
      overlayDialog("Drawer", model, h),
      h.div.pipe(applySx(styles.catalogRow)).children(
        Popover.view(h, {
          id: "catalog-popover",
          trigger: ["Popover"],
          content: ["Contextual settings"],
          isOpen: model.openComponent === "Popover",
          onOpenChange: (isOpen) => toggleComponent("Popover", isOpen),
        }),
        HoverCard.view(h, {
          id: "catalog-hover-card",
          trigger: ["Hover card"],
          content: ["Preview account details"],
          isOpen: model.openComponent === "HoverCard",
          onOpenChange: (isOpen) => toggleComponent("HoverCard", isOpen),
        }),
        Tooltip.view(h, {
          id: "catalog-tooltip",
          trigger: ["Tooltip"],
          label: "Helpful context",
          isOpen: model.openComponent === "Tooltip",
          onOpenChange: (isOpen) => toggleComponent("Tooltip", isOpen),
        }),
        Tooltip.view(h, {
          mode: "stateless",
          id: "catalog-stateless-tooltip",
          trigger: ["CSS tooltip"],
          label: "Shown on hover or focus without model state",
          placement: "bottom",
        }),
        DropdownMenu.view(h, {
          id: "catalog-dropdown",
          trigger: ["Dropdown menu"],
          groups: menuGroups,
          isOpen: model.openComponent === "DropdownMenu",
          onOpenChange: (isOpen) => toggleComponent("DropdownMenu", isOpen),
        }),
      ),
      ContextMenu.view(h, {
        id: "catalog-context",
        groups: menuGroups,
        isOpen: model.openComponent === "ContextMenu",
        onOpen: toggleComponent("ContextMenu", true),
        children: [
          h.div.pipe(applySx(styles.catalogTile)).children("Right-click for the context menu"),
        ],
      }),
      Menubar.view(h, {
        menus: ["File", "Edit", "View"].map((label) => ({
          id: label.toLocaleLowerCase(),
          label,
          groups: menuGroups,
          isOpen: model.openComponent === `Menubar${label}`,
          onToggle: toggleComponent(`Menubar${label}`, model.openComponent !== `Menubar${label}`),
        })),
      }),
      Stateful.Command.view(h, {
        key: "catalog-command",
        query: model.statefulCommandQuery,
        placeholder: "Type a command or search...",
        ariaLabel: "Workspace commands",
        onSearchChange: (query) => Message.ChangedStatefulCommandQuery({ query }),
        onSelect: (value) => Message.SelectedCommand({ value }),
        items: [
          {
            value: "profile",
            label: "Open profile",
            group: "Navigation",
            media: [Icon.view(h, { icon: User, size: 15 })],
          },
          { value: "admin", label: "Administration", group: "Navigation", isDisabled: true },
          {
            value: "settings",
            label: "Open settings",
            keywords: ["preferences"],
            group: "Navigation",
            media: [Icon.view(h, { icon: Settings, size: 15 })],
          },
          { value: "publish", label: "Publish changes", group: "Actions" },
        ],
      }),
      Combobox.view(h, {
        id: "catalog-combobox",
        value: model.commandQuery,
        ariaLabel: "Select framework",
        placeholder: "Select framework",
        onChange: (value) => Message.ChangedCommandQuery({ value }),
        options: [
          { value: "Foldkit", label: "Foldkit" },
          { value: "React", label: "React" },
        ],
      }),
    ],
    h,
    true,
  );
};

const calendarAndMessages = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  section(
    "Calendar and messages",
    [
      Calendar.view(h, {
        year: 2026,
        month: 9,
        selected: { year: 2026, month: 9, day: model.selectedCalendarDay },
        onSelect: ({ day }) => Message.SelectedCalendarDay({ day }),
      }),
      MessageScroller.view(h, {
        children: [
          ChatMessage.view(h, {
            author: "Maya",
            avatar: Avatar.view(h, { alt: "Maya", fallback: "MC" }),
            children: [
              "Can you review the ",
              Marker.view(h, { children: ["launch plan"] }),
              " today?",
            ],
          }),
          ChatMessage.view(h, {
            author: "You",
            isOwn: true,
            children: ["Yes — I’ll leave comments before noon."],
          }),
          Attachment.view(h, {
            media: Icon.view(h, { icon: Paperclip, size: 16 }),
            name: "launch-plan.pdf",
            metadata: "1.8 MB",
            action: Button.view(h, {
              label: "Open",
              size: "sm",
              variant: "ghost",
              onClick: action("Open attachment"),
            }),
          }),
          Bubble.view(h, { children: ["Standalone message bubble"] }),
        ],
      }),
    ],
    h,
  );

const metricsAndDetails = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  section(
    "Metrics and details",
    [
      h.div.pipe(applySx(styles.statGrid)).children(
        Stat.view(h, {
          label: "Passing journeys",
          value: "4 / 4",
          tone: "success",
          description: "Every expectation holds.",
        }),
        Stat.view(h, {
          label: "Coverage gaps",
          value: "3",
          tone: "danger",
          delta: { value: "2", trend: "down", tone: "success", label: "since last release" },
        }),
        Stat.view(h, {
          label: "Needs review",
          value: "2",
          tone: "warning",
          description: "Conditions without a journey.",
        }),
        Stat.view(h, {
          label: "Mapped fields",
          value: "279",
          delta: { value: "+12", trend: "up", label: "this week" },
          children: [
            Progress.view(h, {
              value: 279,
              max: 310,
              size: "sm",
              ariaLabel: "Mapped fields",
              caption: "90%",
            }),
          ],
        }),
      ),
      h.div.pipe(applySx(styles.detailsGrid)).children(
        Card.view(h, {
          title: "Release source",
          description: "Horizontal rows with dividers.",
          children: [
            DescriptionList.view(h, {
              dividers: true,
              items: [
                { term: "Form", value: "I-9 Employment Eligibility" },
                { term: "Edition", value: "08/01/23", format: "code" },
                {
                  term: "Status",
                  value: [Badge.view(h, { label: "Ready", tone: "success", dot: true })],
                  format: "chips",
                },
                {
                  term: "Tags",
                  value: [
                    Badge.view(h, { label: "Calculated", tone: "accent", variant: "outline" }),
                    Badge.view(h, { label: "Hidden", tone: "muted" }),
                    Badge.view(h, { label: "text", tone: "info", mono: true }),
                  ],
                  format: "chips",
                },
                { term: "Reviewer" },
              ],
            }),
          ],
        }),
        Card.view(h, {
          title: "Field inspector",
          description: "Stacked, compact rows.",
          children: [
            DescriptionList.view(h, {
              layout: "stacked",
              size: "sm",
              items: [
                { term: "Key", value: "applicant.alien_number", format: "code" },
                {
                  term: "Visibility",
                  value: "Shown when citizenship is not citizen",
                  format: "muted",
                },
                {
                  term: "Coverage",
                  value: [
                    Progress.view(h, {
                      value: 2,
                      max: 9,
                      size: "sm",
                      tone: "warning",
                      ariaLabel: "Condition coverage",
                      caption: "2 / 9",
                    }),
                  ],
                },
              ],
            }),
          ],
        }),
      ),
      h.div.pipe(applySx(styles.detailsGrid)).children(
        h.div.pipe(applySx(styles.catalogStack)).children(
          Progress.view(h, {
            value: 9,
            max: 9,
            size: "sm",
            tone: "success",
            ariaLabel: "Complete coverage",
            caption: "9 / 9",
          }),
          Progress.view(h, {
            value: 2,
            max: 9,
            size: "sm",
            tone: "warning",
            ariaLabel: "Partial coverage",
            caption: "2 / 9",
          }),
          Progress.view(h, {
            value: 0,
            max: 4,
            size: "sm",
            tone: "danger",
            ariaLabel: "Missing coverage",
            caption: "0 / 4",
          }),
          Progress.view(h, {
            value: model.sliderValue,
            tone: "info",
            ariaLabel: "Verification",
            caption: `${model.sliderValue}%`,
          }),
          Legend.view(h, {
            ariaLabel: "PDF widget states",
            items: [
              { label: "Filled", marker: { kind: "swatch", tone: "success", fill: "soft" } },
              {
                label: "Blank",
                marker: { kind: "swatch", tone: "neutral", fill: "outline" },
              },
              {
                label: "Omitted",
                marker: { kind: "swatch", tone: "warning", fill: "dashed" },
              },
              { label: "Missing", marker: { kind: "swatch", tone: "danger", fill: "solid" } },
            ],
          }),
        ),
        Legend.view(h, {
          ariaLabel: "Field visibility",
          orientation: "vertical",
          items: [
            {
              label: "Shown",
              value: "214",
              marker: { kind: "icon", icon: Eye, tone: "accent" },
            },
            {
              label: "Hidden",
              value: "65",
              marker: { kind: "icon", icon: EyeOff, tone: "muted" },
            },
            {
              label: "Required",
              description: "Blocks release when missing",
              marker: { kind: "symbol", symbol: "*", tone: "danger" },
            },
            {
              label: "Chart series",
              marker: { kind: "swatch", shape: "line", color: "var(--chart-2)" },
            },
          ],
        }),
      ),
      h.div.pipe(applySx(styles.detailsGrid)).children(
        CodeBlock.view(h, {
          code: catalogSnippet,
          language: "liquid",
          title: "legal-name.liquid",
          lineNumbers: true,
          copy: { onCopy: Message.ClickedCopySnippet(), isCopied: model.isSnippetCopied },
        }),
        CodeBlock.view(h, {
          code: '{\n  "field": "applicant.alien_number",\n  "required": true,\n  "pages": [1, 2]\n}',
          language: "json",
          highlight,
          maxHeight: "96px",
          ariaLabel: "Field payload",
        }),
      ),
      Card.view(h, {
        title: "Journeys",
        description: "A flush card lets tables reach its edges.",
        flush: true,
        children: [
          Table.view(h, {
            columns: ["Journey", "Result", "Pages"],
            rows: [
              ["Citizen, no preparer", Badge.view(h, { label: "Passes", tone: "success" }), "3"],
              ["Permanent resident", Badge.view(h, { label: "2 failures", tone: "danger" }), "4"],
            ],
          }),
        ],
      }),
    ],
    h,
    true,
  );

export const loadingFeedbackView = (h: Html.H<Message>): View.Content<Message> =>
  section(
    "Loading feedback",
    [
      Layout.Row.view(h, {
        gap: "md",
        children: [
          Spinner.view(h, { label: "Extra small spinner", size: "xs" }),
          Spinner.view(h, { label: "Small spinner", size: "sm" }),
          Spinner.view(h, { label: "Medium spinner", size: "md" }),
          Spinner.view(h, { label: "Large spinner", size: "lg" }),
        ],
      }),
      Loader.view(h, { label: "Syncing account", size: "md" }),
      Loader.view(h, { label: "Loading workspace", layout: "block", size: "lg" }),
      Loader.view(h, {
        label: "Loading profile card",
        hideLabel: true,
        children: [
          Layout.Row.view(h, {
            gap: "md",
            children: [
              Skeleton.view(h, { shape: "circle" }),
              Layout.Stack.view(h, {
                gap: "sm",
                sx: styles.catalogSkeletonDetails,
                children: [
                  Skeleton.view(h, { shape: "text", width: "60%" }),
                  Skeleton.view(h, { shape: "text", width: "85%" }),
                ],
              }),
            ],
          }),
          Skeleton.view(h, { height: "64px", sx: styles.catalogSkeletonMedia }),
        ],
      }),
    ],
    h,
  );

export const catalogView = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.div
    .pipe(applySx(styles.catalogGrid))
    .attr("data-component-catalog", "true")
    .children(
      foundations(model, h),
      statefulFoundations(model, h),
      dataDisplay(model, h),
      forms(model, h),
      navigation(model, h),
      disclosureAndLayout(model, h),
      overlaysAndMenus(model, h),
      calendarAndMessages(model, h),
      metricsAndDetails(model, h),
    );
