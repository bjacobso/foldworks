import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import {
  applyRoot,
  applySlot,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "./catalog.shared";
import { descriptionListStyles as styles } from "./details.styles";
import { appendInlineStyle, applySx } from "./sx";

export type Layout = "horizontal" | "stacked";
/** `code` renders monospace text, `chips` lays out badges or tags, and `muted` de-emphasizes the value. */
export type ValueFormat = "text" | "code" | "muted" | "chips";
export type Slot = "root" | "row" | "term" | "value";

export type Item<Message = never> = Readonly<{
  term: string | Children<Message>;
  /** Omitted, empty, and blank values render `emptyValue`. */
  value?: string | Children<Message>;
  format?: ValueFormat;
}>;

export type ViewConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    items: ReadonlyArray<Item<Message>>;
    /** `horizontal` aligns terms in a shared column; `stacked` places each term above its value. */
    layout?: Layout;
    size?: "sm" | "md";
    /** Separate rows with a hairline. */
    dividers?: boolean;
    /** CSS width of the horizontal term column, such as `"10rem"`. Defaults to the widest term, up to 40%. */
    termWidth?: string;
    emptyValue?: string;
  }>;

const toChildren = <Message>(content: string | Children<Message>): Children<Message> =>
  typeof content === "string" ? [content] : content;

const isEmpty = <Message>(value: string | Children<Message> | undefined): boolean =>
  value === undefined || (typeof value === "string" ? value.trim() === "" : value.length === 0);

const valueView = <Message>(
  h: Html.H<Message>,
  item: Item<Message>,
  config: ViewConfig<Message>,
): View.Content<Message> => {
  if (isEmpty(item.value)) {
    return h.dd
      .pipe(applySlot(config.slotProps?.value, styles.value, styles.empty))
      .children(config.emptyValue ?? "—");
  }
  const children = toChildren(item.value ?? []);
  switch (item.format ?? "text") {
    case "code":
      return h.dd
        .pipe(applySlot(config.slotProps?.value, styles.value))
        .children(h.code.pipe(applySx(styles.code, styles.codeChip)).children(...children));
    case "chips":
      return h.dd
        .pipe(applySlot(config.slotProps?.value, styles.value, styles.chips))
        .children(...children);
    case "muted":
      return h.dd
        .pipe(applySlot(config.slotProps?.value, styles.value, styles.muted))
        .children(...children);
    case "text":
      return h.dd.pipe(applySlot(config.slotProps?.value, styles.value)).children(...children);
  }
};

export const view = <Message>(
  h: Html.H<Message>,
  config: ViewConfig<Message>,
): View.Content<Message> => {
  const horizontal = (config.layout ?? "horizontal") === "horizontal";
  const dividers = config.dividers === true;
  const base = h.dl.pipe(
    applyRoot(
      config,
      styles.root,
      config.size === "sm" && styles.sm,
      horizontal ? styles.horizontal : styles.stacked,
      dividers && styles.divided,
    ),
  );
  const root =
    horizontal && config.termWidth !== undefined
      ? appendInlineStyle(base, { gridTemplateColumns: `${config.termWidth} minmax(0, 1fr)` })
      : base;
  return root.children(
    ...config.items.map((item, index) =>
      h.div
        .pipe(
          applySlot(
            config.slotProps?.row,
            horizontal ? styles.rowHorizontal : styles.rowStacked,
            dividers && styles.rowDivided,
            dividers && index > 0 && styles.rowDivider,
          ),
        )
        .children(
          h.dt
            .pipe(applySlot(config.slotProps?.term, styles.term))
            .children(...toChildren(item.term)),
          valueView(h, item, config),
        ),
    ),
  );
};
