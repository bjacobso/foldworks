import { DateTime } from "effect";
import type { Component, View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { DatePicker as KitDatePicker, type DatePickerChangeReason } from "effect/ui/kit";

import { applyRoot, applySlot, type StyledConfig, type WithSlotProps } from "../catalog.shared";
import { catalogStyles } from "../catalog.styles";
import { desktopStyles as styles } from "../desktop.styles";
import { statefulStyles } from "../stateful.styles";
import { fieldStyles } from "../styles";
import { applySx } from "../sx";
import * as Layer from "./layer";

export { DatePicker as Headless } from "effect/ui/kit";
export type {
  DatePickerChangeReason as ChangeReason,
  DatePickerEvents as Events,
  DatePickerProps as Props,
} from "effect/ui/kit";

export type Parts = Component.Headless.Parts<typeof KitDatePicker>;
export type CalendarParts = Pick<
  Parts,
  "root" | "previous" | "next" | "weekday" | "weekdays" | "months"
>;
export type Slot = "root" | "input" | "trigger" | "panel" | "calendar";

export type ViewConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    key?: string;
    value: DateTime.Utc | DateTime.Zoned | null;
    open: boolean;
    month: DateTime.Utc | DateTime.Zoned;
    today: DateTime.Utc | DateTime.Zoned;
    label: string;
    triggerLabel?: string;
    min?: DateTime.Utc | DateTime.Zoned;
    max?: DateTime.Utc | DateTime.Zoned;
    months?: number;
    firstDayOfWeek?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
    locale?: string | ReadonlyArray<string>;
    name?: string;
    form?: string;
    required?: boolean;
    isDisabled?: boolean;
    isReadOnly?: boolean;
    anchor?: Layer.PositionerOptions;
    onPick?: (date: DateTime.Utc | null) => Message | undefined;
    onOpen?: (reason: DatePickerChangeReason) => Message | undefined;
    onClose?: (reason: DatePickerChangeReason) => Message | undefined;
    onMonthChange?: (month: DateTime.Utc) => Message | undefined;
  }>;

/** Styled calendar grid rendered from `effect/ui/kit` `Calendar` / `DatePicker` parts. */
export const calendarView = <Message>(
  parts: CalendarParts,
  h: Html.H<Message>,
  slot?: StyledConfig<Message>,
): View.Content<Message> =>
  parts
    .root(h.div)
    .pipe(applySlot(slot, styles.calendar))
    .children(
      h.header
        .pipe(applySx(styles.row))
        .children(
          parts.previous(h.button).pipe(applySx(styles.button)).children("‹"),
          ...parts.months.map((month) => month.heading(h.h3).children(month.title)),
          parts.next(h.button).pipe(applySx(styles.button)).children("›"),
        ),
      ...parts.months.map((month) =>
        month.grid(h.table).children(
          h.thead.children(
            h.tr
              .pipe(applySx(styles.week, styles.muted))
              .children(
                ...parts.weekdays.map((weekday, index) =>
                  parts.weekday({ element: h.th, index }).children(weekday.short),
                ),
              ),
          ),
          h.tbody.children(
            ...month.weeks.map((week) =>
              h.tr.pipe(applySx(styles.week)).children(
                ...week.map((date) =>
                  month.cell({ element: h.td, date }).children(
                    month
                      .day({ element: h.button, date })
                      .pipe(applySx(styles.button, styles.calendarCell))
                      .children(String(DateTime.getPartUtc(date, "day"))),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );

/** Styled date picker backed by `effect/ui/kit`'s headless `DatePicker`. */
export const view = <Message>(
  config: ViewConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const position = Layer.anchor(config.anchor);

  return KitDatePicker(h, {
    ...(config.key === undefined ? {} : { key: config.key }),
    props: {
      ...position,
      value: config.value,
      open: config.open,
      month: config.month,
      today: config.today,
      ...(config.min === undefined ? {} : { min: config.min }),
      ...(config.max === undefined ? {} : { max: config.max }),
      ...(config.months === undefined ? {} : { months: config.months }),
      ...(config.firstDayOfWeek === undefined ? {} : { firstDayOfWeek: config.firstDayOfWeek }),
      ...(config.locale === undefined ? {} : { locale: config.locale }),
      ...(config.isDisabled === undefined ? {} : { disabled: config.isDisabled }),
      ...(config.isReadOnly === undefined ? {} : { readOnly: config.isReadOnly }),
      ...(config.required === undefined ? {} : { required: config.required }),
      ...(config.name === undefined || config.isDisabled ? {} : { name: config.name }),
      ...(config.form === undefined ? {} : { form: config.form }),
    },
    onEmit: {
      Picked: ({ date }) => config.onPick?.(date),
      RequestedOpen: ({ reason }) => config.onOpen?.(reason),
      RequestedClose: ({ reason }) => config.onClose?.(reason),
      RequestedMonth: ({ month }) => config.onMonthChange?.(month),
    },
    view: (parts) =>
      h.div.pipe(applyRoot(config, styles.row)).children(
        parts
          .input(h.input)
          .attr("aria-label", config.label)
          .pipe(applySlot(config.slotProps?.input, fieldStyles.control, catalogStyles.focusable)),
        parts
          .trigger(h.button)
          .pipe(applySlot(config.slotProps?.trigger, catalogStyles.toggle, catalogStyles.focusable))
          .children(config.triggerLabel ?? "Choose date"),
        parts.positioner(h.div).children(
          parts
            .popup(h.div)
            .attr("aria-label", config.label)
            .pipe(
              applySlot(
                config.slotProps?.panel,
                statefulStyles.layerPanel,
                statefulStyles.transition,
                styles.calendar,
              ),
            )
            .children(calendarView(parts, h, config.slotProps?.calendar)),
        ),
      ),
  });
};
