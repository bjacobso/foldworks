import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Check, Copy, Link, RotateCcw, Shuffle } from "@lucide/icons";
import {
  applySx,
  Badge,
  Button,
  CodeBlock,
  Disclosure,
  Field,
  Input,
  SegmentedControl,
  TabBar,
  Slider,
  Stateful,
  Switch,
} from "@foldworks/ui";
import { ThemeName } from "../theme";
import { contrast, contrastLabel, parseColor, toHex } from "./color";
import { contrastPairs, surfaceRadii, type Tokens } from "./contract";
import { exportTheme, slugify } from "./export";
import { Message } from "./message";
import { ExportFormat, type Model } from "./model";
import { fontStacks, resolveTheme } from "./palette";
import { preview } from "./preview";
import { editableTokens } from "./serialization";
import { styles } from "./styles";

const radiusNumber = (value: string): number =>
  value.endsWith("px") ? parseFloat(value) / 16 : parseFloat(value) || 0;

const contrastBadge = (fg: string, bg: string, h: Html.H<Message>): View.Content<Message> => {
  const ratio = contrast(fg, bg);
  return h.span
    .pipe(applySx(styles.contrast, ratio !== undefined && ratio < 4.5 && styles.contrastFail))
    .attr(
      "title",
      ratio === undefined ? "Contrast unavailable" : `WCAG normal text: ${ratio.toFixed(2)}:1`,
    )
    .children(contrastLabel(ratio));
};

const colorField = (
  label: string,
  value: string,
  onInput: (value: string) => Message,
  h: Html.H<Message>,
  extra: View.Content<Message> | null = null,
): View.Content<Message> =>
  h.div.pipe(applySx(styles.control)).children(
    h.span.pipe(applySx(styles.label)).children(label),
    h.div.pipe(applySx(styles.colorRow)).children(
      h.input
        .attr("type", "color")
        .pipe(applySx(styles.colorInput))
        .value(toHex(value))
        .attr("aria-label", `${label} color`)
        .on("input", ({ value: next }) => onInput(next)),
      Input.view({ value, onInput, ariaLabel: label, sx: styles.colorText }, h),
      extra,
    ),
    ...(parseColor(value)
      ? []
      : [h.span.pipe(applySx(styles.invalid)).children("Enter hex, rgb, or oklch.")]),
  );

const section = (
  name: string,
  children: readonly (View.Content<Message> | string)[],
  model: Model,
  h: Html.H<Message>,
): View.Content<Message> =>
  Disclosure.view(
    {
      id: `theme-section-${slugify(name)}`,
      label: name,
      isOpen: model.sections.includes(name),
      onToggle: (isOpen) => Message.ToggledSection({ section: name, isOpen }),
      sx: styles.section,
      slotProps: {
        trigger: { sx: styles.sectionTrigger },
        panelInner: { sx: styles.sectionInner },
      },
      children,
    },
    h,
  );

const rail = (model: Model, tokens: Tokens, h: Html.H<Message>): View.Content<Message> => {
  const theme = model.working;
  return h.aside
    .pipe(applySx(styles.rail))
    .attr("aria-label", "Theme controls")
    .children(
      section(
        "Start from",
        [
          h.p.pipe(applySx(styles.hint)).children("A foundation to make your own."),
          h.div.pipe(applySx(styles.chips)).children(
            ...ThemeName.literals.map((preset) =>
              h.button
                .attr("type", "button")
                .pipe(applySx(styles.chip, theme.preset === preset && styles.chipSelected))
                .attr("aria-pressed", theme.preset === preset ? "true" : "false")
                .attr("aria-label", `Start from ${preset}`)
                .on("click", Message.SelectedPreset({ preset }))
                .children(
                  h.div
                    .pipe(applySx(styles.swatches))
                    .attr("aria-hidden", "true")
                    .children(
                      ...["primary", "background", "accent", "chart-1", "chart-2"].map((token) =>
                        h.span.pipe(applySx(styles.swatch)).style({
                          backgroundColor: model.presets[preset]?.light[token] ?? "transparent",
                        }),
                      ),
                    ),
                  preset === "Fluent2" ? "Fluent 2" : preset,
                ),
            ),
          ),
        ],
        model,
        h,
      ),
      section(
        "Color",
        [
          colorField(
            "Primary",
            model.drafts.primary ?? (theme.primary || theme.baseline.light.primary!),
            (value) => Message.ChangedPrimary({ value }),
            h,
            contrastBadge(tokens["primary-foreground"]!, tokens.primary!, h),
          ),
          Field.select(
            {
              id: "theme-neutral",
              label: "Neutral family",
              value: theme.neutral,
              options: [
                { value: "preset", label: "From preset" },
                ...(["zinc", "slate", "stone", "gray", "neutral"] as const).map((value) => ({
                  value,
                  label: value[0]!.toUpperCase() + value.slice(1),
                })),
              ],
              onChange: (value) =>
                Message.ChangedNeutral({ value: value as Model["working"]["neutral"] }),
            },
            h,
          ),
          colorField(
            "Accent",
            model.drafts.accent ?? (theme.accent || theme.baseline.light.accent!),
            (value) => Message.ChangedAccent({ value }),
            h,
            contrastBadge(tokens["accent-foreground"]!, tokens.accent!, h),
          ),
          h.div.pipe(applySx(styles.split)).children(
            h.span.pipe(applySx(styles.label)).children("Editing tokens"),
            SegmentedControl.view(
              {
                value: model.editMode,
                ariaLabel: "Token mode",
                options: [
                  { value: "light", label: "Light" },
                  { value: "dark", label: "Dark" },
                ],
                onChange: (value) => Message.ChangedEditMode({ value }),
              },
              h,
            ),
          ),
          h.div
            .pipe(applySx(styles.row))
            .children(
              ...contrastPairs
                .slice(0, 3)
                .map(([label, fg, bg]) =>
                  h.div
                    .pipe(applySx(styles.row))
                    .children(
                      h.span.pipe(applySx(styles.hint)).children(label),
                      contrastBadge(tokens[fg]!, tokens[bg]!, h),
                    ),
                ),
            ),
          section(
            "Advanced",
            [
              h.p
                .pipe(applySx(styles.hint))
                .children("Overrides affect this mode. Reset a token to follow the palette again."),
              h.div.pipe(applySx(styles.advanced)).children(
                ...editableTokens.map((token) => {
                  const value = model.drafts[`${model.editMode}:${token}`] ?? tokens[token]!;
                  const pair = contrastPairs.find(([, fg]) => fg === token);
                  return h.div.pipe(applySx(styles.control)).children(
                    h.div
                      .pipe(applySx(styles.split))
                      .children(
                        h.span.pipe(applySx(styles.tokenLabel)).children(`--${token}`),
                        ...(pair ? [contrastBadge(tokens[pair[1]]!, tokens[pair[2]]!, h)] : []),
                      ),
                    colorField(
                      token,
                      value,
                      (value) => Message.ChangedToken({ token, value }),
                      h,
                      theme.overrides[model.editMode][token] ||
                        model.drafts[`${model.editMode}:${token}`]
                        ? Button.view(
                            {
                              icon: RotateCcw,
                              size: "icon",
                              variant: "ghost",
                              ariaLabel: `Reset ${token}`,
                              onClick: Message.ResetToken({ token }),
                            },
                            h,
                          )
                        : null,
                    ),
                  );
                }),
              ),
            ],
            model,
            h,
          ),
        ],
        model,
        h,
      ),
      section(
        "Charts",
        [
          Switch.view(
            {
              id: "theme-derive-charts",
              label: "Derive from primary",
              isChecked: theme.deriveCharts,
              onToggle: (value) => Message.ToggledCharts({ value }),
            },
            h,
          ),
          ...Array.from({ length: 5 }, (_, i) =>
            colorField(
              `chart-${i + 1}`,
              model.drafts[`${model.editMode}:chart-${i + 1}`] ?? tokens[`chart-${i + 1}`]!,
              (value) => Message.ChangedToken({ token: `chart-${i + 1}`, value }),
              h,
              theme.overrides[model.editMode][`chart-${i + 1}`]
                ? Button.view(
                    {
                      icon: RotateCcw,
                      size: "icon",
                      variant: "ghost",
                      ariaLabel: `Reset chart-${i + 1}`,
                      onClick: Message.ResetToken({ token: `chart-${i + 1}` }),
                    },
                    h,
                  )
                : null,
            ),
          ),
        ],
        model,
        h,
      ),
      section(
        "Shape",
        [
          h.div
            .pipe(applySx(styles.split))
            .children(
              h.span.pipe(applySx(styles.label)).children("Base radius"),
              h.strong.children(`${theme.radius ?? radiusNumber(tokens.radius!)}rem`),
            ),
          Slider.view(
            {
              ariaLabel: "Base radius",
              value: theme.radius ?? radiusNumber(tokens.radius!),
              min: 0,
              max: 1.25,
              step: 0.025,
              onChange: (value) => Message.ChangedRadius({ value }),
            },
            h,
          ),
          h.div
            .pipe(applySx(styles.split))
            .children(
              h.span.pipe(applySx(styles.hint)).children("Square"),
              h.span.pipe(applySx(styles.hint)).children("Rounded"),
            ),
          ...surfaceRadii.map((token) =>
            h.div.pipe(applySx(styles.control)).children(
              h.div.pipe(applySx(styles.split)).children(
                h.span.pipe(applySx(styles.label)).children(token.replace("radius-", "")),
                Button.view(
                  {
                    label: theme.radii[token] ? "Unlinked" : "Linked",
                    variant: "ghost",
                    size: "xs",
                    ariaLabel: `${theme.radii[token] ? "Link" : "Unlink"} ${token}`,
                    onClick: Message.ToggledRadiusLink({ token }),
                  },
                  h,
                ),
              ),
              ...(theme.radii[token]
                ? [
                    Slider.view(
                      {
                        ariaLabel: token,
                        value: Math.min(1.25, radiusNumber(tokens[token]!)),
                        min: 0,
                        max: 1.25,
                        step: 0.025,
                        onChange: (value) => Message.ChangedSurfaceRadius({ token, value }),
                      },
                      h,
                    ),
                  ]
                : []),
            ),
          ),
        ],
        model,
        h,
      ),
      section(
        "Typography",
        [
          Field.select(
            {
              id: "theme-font",
              label: "Font family",
              value: theme.font,
              options: [
                { value: "", label: "From preset" },
                ...Object.entries(fontStacks).map(([label, value]) => ({ label, value })),
              ],
              onChange: (value) => Message.ChangedFont({ value }),
            },
            h,
          ),
          h.p
            .pipe(applySx(styles.hint))
            .children("System stacks and the demo's existing Inter font."),
        ],
        model,
        h,
      ),
      section(
        "Elevation",
        [
          Field.select(
            {
              id: "theme-elevation",
              label: "Shadow preset",
              value: theme.elevation,
              options: ["preset", "flat", "subtle", "raised", "floating"].map((value) => ({
                value,
                label:
                  value === "preset" ? "From preset" : value[0]!.toUpperCase() + value.slice(1),
              })),
              onChange: (value) =>
                Message.ChangedElevation({ value: value as Model["working"]["elevation"] }),
            },
            h,
          ),
          Switch.view(
            {
              id: "theme-outlined",
              label: "Outlined badges & buttons",
              isChecked: theme.outlined ?? tokens["badge-border"] !== "transparent",
              onToggle: (value) => Message.ToggledOutlined({ value }),
            },
            h,
          ),
        ],
        model,
        h,
      ),
    );
};

const exportDialog = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  Stateful.Dialog.view(
    {
      key: "theme-export-dialog",
      id: "theme-export",
      open: model.exportOpen,
      onClose: () => Message.CloseExport(),
      title: "Take your theme with you",
      description: "Copy, paste, and make it yours. Both modes are included.",
      slotProps: { panel: { sx: styles.exportPanel } },
      content: ({ initialFocus }, child) => [
        h.div.pipe(applySx(styles.exportStack)).children(
          Field.input(
            {
              id: "theme-export-name",
              label: "Theme name",
              value: model.working.name,
              onInput: (value) => Message.ChangedName({ value }),
              slotProps: {
                control: { modify: (el) => initialFocus(el as never) as never },
              },
            },
            child,
          ),
          h.p
            .pipe(applySx(styles.hint))
            .children(`Selector: [data-theme="${slugify(model.working.name)}"]`),
          TabBar.view(
            {
              id: "theme-export-tabs",
              semantics: "tablist",
              ariaLabel: "Export format",
              value: model.exportFormat,
              panelId: "theme-export-code",
              tabs: ExportFormat.literals.map((value) => ({ value, label: value })),
              onChange: (value) => Message.ChangedExportFormat({ value }),
            },
            child,
          ),
          child.div
            .attr("role", "tabpanel")
            .id("theme-export-code")
            .attr("aria-labelledby", TabBar.tabId("theme-export-tabs", model.exportFormat))
            .children(
              CodeBlock.view(
                {
                  code: exportTheme(model.working, model.exportFormat),
                  title: model.exportFormat,
                  language: model.exportFormat === "JSON tokens" ? "json" : "css",
                  maxHeight: "min(52vh, 470px)",
                  copy: {
                    onCopy: Message.CopyExport(),
                    isCopied: model.copied === model.exportFormat,
                  },
                },
                child,
              ),
            ),
        ),
      ],
      footer: ({ close }, child) => [
        Button.view(
          {
            label: "Done",
            variant: "outline",
            modify: (el) => close(el as never) as never,
          },
          child,
        ),
      ],
    },
    h,
  );

export const view = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const resolved = resolveTheme(model.working);
  return h.div
    .pipe(applySx(styles.root))
    .attr("data-theme-builder", "true")
    .children(
      h.header.pipe(applySx(styles.header)).children(
        h.div.children(
          h.h1.pipe(applySx(styles.title)).children("Theme builder"),
          h.p
            .pipe(applySx(styles.subtitle))
            .children("Find your palette. Shape your interface. Take the CSS."),
        ),
        h.div.pipe(applySx(styles.row)).children(
          Button.view(
            {
              label: "Randomize",
              icon: Shuffle,
              variant: "ghost",
              size: "sm",
              isDisabled: !model.ready,
              onClick: Message.Randomize(),
            },
            h,
          ),
          Button.view(
            {
              label: "Reset",
              icon: RotateCcw,
              variant: "ghost",
              size: "sm",
              isDisabled: !model.ready,
              onClick: Message.Reset(),
            },
            h,
          ),
          Button.view(
            {
              label: model.copied === "share" ? "Copied" : "Share",
              icon: model.copied === "share" ? Check : Link,
              variant: "outline",
              size: "sm",
              isDisabled: !model.ready,
              onClick: Message.Share(),
            },
            h,
          ),
          Button.view(
            {
              label: "Copy theme",
              icon: Copy,
              size: "sm",
              isDisabled: !model.ready,
              onClick: Message.OpenExport(),
            },
            h,
          ),
        ),
      ),
      model.ready
        ? h.div.pipe(applySx(styles.body)).children(
            rail(model, resolved[model.editMode], h),
            h.section
              .pipe(applySx(styles.canvas))
              .attr("aria-label", "Live preview")
              .children(
                h.div.pipe(applySx(styles.previewToolbar)).children(
                  h.div
                    .pipe(applySx(styles.row))
                    .children(
                      h.span.pipe(applySx(styles.eyebrow)).children("Live preview"),
                      Badge.view({ label: "@foldworks/ui", tone: "muted" }, h),
                    ),
                  SegmentedControl.view(
                    {
                      value: model.previewMode,
                      ariaLabel: "Preview mode",
                      options: [
                        { value: "Light", label: "Light" },
                        { value: "Dark", label: "Dark" },
                        { value: "Side-by-side", label: "Side-by-side" },
                      ],
                      onChange: (value) => Message.ChangedPreviewMode({ value }),
                    },
                    h,
                  ),
                ),
                h.div
                  .pipe(
                    applySx(
                      styles.previews,
                      model.previewMode === "Side-by-side" && styles.previewsBoth,
                    ),
                  )
                  .children(
                    ...(model.previewMode === "Side-by-side"
                      ? (["light", "dark"] as const)
                      : ([model.previewMode === "Dark" ? "dark" : "light"] as const)
                    ).map((mode) => preview(model, mode, resolved[mode], h)),
                  ),
                h.div
                  .pipe(applySx(styles.footer))
                  .children(
                    h.span
                      .pipe(applySx(styles.hint))
                      .children("Real components. Your tokens. Every change, live."),
                    h.span
                      .pipe(applySx(styles.hint))
                      .children(`${model.working.preset} foundation · ${model.editMode} tokens`),
                  ),
              ),
          )
        : h.p.pipe(applySx(styles.hint)).children("Loading theme presets…"),
      exportDialog(model, h),
      h.p.pipe(applySx(styles.srOnly)).attr("aria-live", "polite").children(model.announcement),
    );
};
