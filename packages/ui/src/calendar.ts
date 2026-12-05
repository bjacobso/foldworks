import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { catalogStyles as styles } from "./catalog.styles";
import { applyStyled, type StyledConfig } from "./catalog.shared";
import { applySx } from "./sx";

export type DateValue = Readonly<{ year: number; month: number; day: number }>;

const key = (date: DateValue): string =>
  `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;

const calendar = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      year: number;
      month: number;
      selected?: DateValue;
      locale?: string;
      onSelect: (date: DateValue) => Message;
      onPreviousMonth?: Message;
      onNextMonth?: Message;
      isDateDisabled?: (date: DateValue) => boolean;
    }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const locale = config.locale ?? "en-US";
  const date = new Date(Date.UTC(config.year, config.month - 1, 1));
  const label = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
  const dayCount = new Date(Date.UTC(config.year, config.month, 0)).getUTCDate();
  const offset = date.getUTCDay();
  const cells = [
    ...Array.from({ length: offset }, () => undefined),
    ...Array.from({ length: dayCount }, (_, index) => index + 1),
  ];

  const prevButtonBase = h.button
    .pipe(applySx(styles.pageButton, styles.focusable))
    .attr("type", "button")
    .attr("aria-label", "Previous month");
  const prevButton =
    config.onPreviousMonth === undefined
      ? prevButtonBase.disabled(true)
      : prevButtonBase.on("click", config.onPreviousMonth);

  const nextButtonBase = h.button
    .pipe(applySx(styles.pageButton, styles.focusable))
    .attr("type", "button")
    .attr("aria-label", "Next month");
  const nextButton =
    config.onNextMonth === undefined
      ? nextButtonBase.disabled(true)
      : nextButtonBase.on("click", config.onNextMonth);

  return h.div.pipe(applyStyled(config, styles.surface, styles.calendar)).children(
    h.header
      .pipe(applySx(styles.calendarHeader))
      .children(
        prevButton.children("‹"),
        h.div.pipe(applySx(styles.title)).attr("aria-live", "polite").children(label),
        nextButton.children("›"),
      ),
    h.div
      .pipe(applySx(styles.calendarGrid))
      .attr("role", "grid")
      .attr("aria-label", label)
      .children(
        ...["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) =>
          h.div
            .pipe(applySx(styles.description))
            .attr("role", "columnheader")
            .attr("aria-label", day)
            .children(day),
        ),
        ...cells.map((day, index) => {
          if (day === undefined) {
            return h.div.key(`empty-${index}`).attr("role", "gridcell");
          }
          const value = { year: config.year, month: config.month, day };
          const isSelected = config.selected !== undefined && key(config.selected) === key(value);
          const isDisabled = config.isDateDisabled?.(value) === true;
          return h.button
            .pipe(
              applySx(
                styles.calendarCell,
                styles.focusable,
                isSelected && styles.calendarCellSelected,
              ),
            )
            .key(key(value))
            .attr("type", "button")
            .attr("role", "gridcell")
            .attr("aria-selected", `${isSelected}`)
            .disabled(isDisabled)
            .on("click", config.onSelect(value))
            .children(String(day));
        }),
      ),
  );
};

export const Calendar = { view: calendar, key } as const;
