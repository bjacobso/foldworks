import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import {
  applyRoot,
  applySlot,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "./catalog.shared";
import { contentStyles } from "./primitive.styles";
import { readOnlyValueStyles as styles } from "./styles";
import { applySx } from "./sx";

/**
 * How a form control renders. `"control"` is the editable (or natively
 * `isReadOnly`) control; `"value"` shows the current answer as legible,
 * read-only text through `ReadOnlyValue`.
 */
export type Presentation = "control" | "value";

export type Slot = "root" | "empty" | "hiddenInput";

export type ViewConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    /** Plain-text answer. Line breaks are preserved. */
    value?: string;
    /** Rich answer content, such as address lines. Takes precedence over `value`. */
    children?: Children<Message>;
    id?: string;
    ariaLabel?: string;
    ariaLabelledBy?: string;
    ariaDescribedBy?: string;
    /** Visible text when there is no answer. Defaults to an em dash announced as "No value". */
    emptyLabel?: string;
    isMultiline?: boolean;
    isInvalid?: boolean;
    density?: "default" | "compact";
    /** Submit the answer with a surrounding form, as a native read-only control would. */
    name?: string;
    /** Submitted value when it differs from the displayed text, for example an option value. */
    formValue?: string;
  }>;

const isEmpty = <Message>(config: ViewConfig<Message>): boolean =>
  config.children === undefined
    ? config.value === undefined || config.value === ""
    : config.children.length === 0;

const emptyContent = <Message>(
  h: Html.H<Message>,
  config: ViewConfig<Message>,
): Children<Message> =>
  config.emptyLabel === undefined
    ? [
        h.span.attr("aria-hidden", "true").children("—"),
        h.span.pipe(applySx(contentStyles.visuallyHidden)).children("No value"),
      ]
    : [config.emptyLabel];

/**
 * A read-only answer: the value stays at full contrast, remains focusable and
 * selectable, and is exposed as a read-only textbox rather than a disabled one.
 */
export const view = <Message>(
  h: Html.H<Message>,
  config: ViewConfig<Message>,
): View.Content<Message> => {
  const empty = isEmpty(config);
  const submitted = config.formValue ?? config.value ?? "";
  let root = h.div
    .pipe(
      applyRoot(
        config,
        styles.root,
        config.density === "compact" && styles.compact,
        config.isInvalid === true && styles.invalid,
      ),
    )
    .attr("role", "textbox")
    .attr("aria-readonly", "true")
    .attr("tabindex", "0")
    .attr("data-readonly", "true")
    .attr("data-empty", empty ? "true" : "false");

  if (config.id !== undefined) root = root.id(config.id);
  if (config.ariaLabel !== undefined) root = root.attr("aria-label", config.ariaLabel);
  if (config.ariaLabelledBy !== undefined)
    root = root.attr("aria-labelledby", config.ariaLabelledBy);
  if (config.ariaDescribedBy !== undefined)
    root = root.attr("aria-describedby", config.ariaDescribedBy);
  if (config.isMultiline === true) root = root.attr("aria-multiline", "true");
  if (config.isInvalid === true) root = root.attr("aria-invalid", "true");

  return root.children(
    ...(empty
      ? [
          h.span
            .pipe(applySlot(config.slotProps?.empty, styles.empty))
            .children(...emptyContent(h, config)),
        ]
      : (config.children ?? [config.value ?? ""])),
    ...(config.name === undefined
      ? []
      : [
          h.input
            .pipe(applySlot(config.slotProps?.hiddenInput))
            .attr("type", "hidden")
            .attr("name", config.name)
            .value(submitted),
        ]),
  );
};

/** Label of the option whose value matches, or the value itself when unmatched. Empty values have no answer. */
export const optionLabel = (
  value: string | undefined,
  options: ReadonlyArray<Readonly<{ value: string; label: string }>>,
): string | undefined =>
  value === undefined || value === ""
    ? undefined
    : (options.find((option) => option.value === value)?.label ?? value);
