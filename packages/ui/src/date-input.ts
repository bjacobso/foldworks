import { Schema as S } from "effect";
import { UiSchema, type View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Calendar } from "./calendar";
import * as ReadOnlyValue from "./read-only-value";
import { GuardComposition } from "./text-interaction";
import { applySx } from "./sx";
import { desktopStyles as styles } from "./desktop.styles";

export const CalendarDate = S.Struct({
  year: S.Number,
  month: S.Number,
  day: S.Number,
});
export type Date = typeof CalendarDate.Type;

export const DayOfWeek = S.Literals([
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
]);
export type DayOfWeek = typeof DayOfWeek.Type;

const DAYS_OF_WEEK: ReadonlyArray<DayOfWeek> = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export const LocaleConfig = S.Struct({
  firstDayOfWeek: DayOfWeek,
  monthNames: S.Array(S.String),
  shortMonthNames: S.Array(S.String),
  dayNames: S.Array(S.String),
  shortDayNames: S.Array(S.String),
});
export type LocaleConfig = typeof LocaleConfig.Type;

const isCalendarDate = (date: Date): boolean => {
  if (
    !Number.isInteger(date.year) ||
    !Number.isInteger(date.month) ||
    !Number.isInteger(date.day) ||
    date.month < 1 ||
    date.month > 12 ||
    date.day < 1 ||
    date.day > 31
  ) {
    return false;
  }
  const d = new globalThis.Date(0);
  d.setUTCFullYear(date.year, date.month - 1, date.day);
  return (
    d.getUTCFullYear() === date.year &&
    d.getUTCMonth() === date.month - 1 &&
    d.getUTCDate() === date.day
  );
};

const compareDates = (a: Date, b: Date): number =>
  a.year - b.year || a.month - b.month || a.day - b.day;

const isBefore = (a: Date, b: Date): boolean => compareDates(a, b) < 0;
const isAfter = (a: Date, b: Date): boolean => compareDates(a, b) > 0;
const isEqual = (a: Date, b: Date): boolean => compareDates(a, b) === 0;

const dayOfWeek = (date: Date): DayOfWeek => {
  const d = new globalThis.Date(0);
  d.setUTCFullYear(date.year, date.month - 1, date.day);
  return DAYS_OF_WEEK[d.getUTCDay()]!;
};

export type Codec = Readonly<{
  format: (date: Date) => string;
  parse: (text: string) => Date | undefined;
  hint: string;
}>;

export const iso: Codec = {
  format: (date) =>
    `${String(date.year).padStart(4, "0")}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`,
  parse: (text) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!match) return;
    const date = { year: +match[1]!, month: +match[2]!, day: +match[3]! };
    return isCalendarDate(date) ? date : undefined;
  },
  hint: "YYYY-MM-DD",
};

/** Gregorian numeric dates with Latin digits; no guessed Date.parse or timezone conversion. */
export const numericLocale = (locale: string): Codec => {
  const formatter = new Intl.DateTimeFormat(locale, {
    calendar: "gregory",
    numberingSystem: "latn",
    timeZone: "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const sample = formatter.formatToParts(new globalThis.Date("2006-11-22T12:00:00Z"));
  const fields: string[] = [];
  const pattern = sample
    .map((part) => {
      if (["year", "month", "day"].includes(part.type)) {
        fields.push(part.type);
        return part.type === "year" ? "(\\d{4})" : "(\\d{1,2})";
      }
      return part.value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("");
  return {
    hint: sample
      .map((part) =>
        part.type === "year"
          ? "YYYY"
          : part.type === "month"
            ? "MM"
            : part.type === "day"
              ? "DD"
              : part.value,
      )
      .join(""),
    format: (date) => {
      const value = new globalThis.Date(0);
      value.setUTCFullYear(date.year, date.month - 1, date.day);
      return formatter.format(value);
    },
    parse: (text) => {
      const match = new RegExp(`^${pattern}$`).exec(text);
      if (!match) return;
      const parts = Object.fromEntries(fields.map((field, i) => [field, Number(match[i + 1])]));
      const date = { year: parts.year!, month: parts.month!, day: parts.day! };
      return isCalendarDate(date) ? date : undefined;
    },
  };
};

/** Locale names and explicit week start for calendar views. */
export const calendarLocale = (locale: string, firstDayOfWeek: DayOfWeek): LocaleConfig => {
  const format = (options: Intl.DateTimeFormatOptions, month: number, day: number) =>
    new Intl.DateTimeFormat(locale, {
      ...options,
      calendar: "gregory",
      numberingSystem: "latn",
      timeZone: "UTC",
    }).format(new globalThis.Date(globalThis.Date.UTC(2026, month, day)));
  return S.decodeUnknownSync(LocaleConfig)({
    firstDayOfWeek,
    monthNames: Array.from({ length: 12 }, (_, month) => format({ month: "long" }, month, 1)),
    shortMonthNames: Array.from({ length: 12 }, (_, month) => format({ month: "short" }, month, 1)),
    // March 1, 2026 is a Sunday. Day names are stored Sunday-first.
    dayNames: Array.from({ length: 7 }, (_, day) => format({ weekday: "long" }, 2, day + 1)),
    shortDayNames: Array.from({ length: 7 }, (_, day) => format({ weekday: "short" }, 2, day + 1)),
  });
};

export const Model = S.Struct({
  id: S.String,
  isOpen: S.Boolean,
  viewYear: S.Number,
  viewMonth: S.Number,
  draft: S.NullOr(S.String),
  error: S.String,
});
export type Model = typeof Model.Type;

export const Message = UiSchema.TaggedEnum({
  ToggledPicker: {},
  ClosedPicker: {},
  ChangedMonth: { year: S.Number, month: S.Number },
  SelectedDate: { date: S.NullOr(CalendarDate) },
  Changed: { text: S.String },
  Committed: {},
  Cancelled: {},
});
export type Message = typeof Message.Type;

export const OutMessage = UiSchema.TaggedEnum({
  Changed: { value: S.NullOr(CalendarDate) },
});
export type OutMessage = typeof OutMessage.Type;

export type InitConfig = Readonly<{
  id: string;
  today?: Date;
  initialYear?: number;
  initialMonth?: number;
}>;

export type Config = Readonly<{
  value: Date | null;
  codec?: Codec;
  min?: Date;
  max?: Date;
  disabledDates?: ReadonlyArray<Date>;
  disabledDaysOfWeek?: ReadonlyArray<DayOfWeek>;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  required?: boolean;
}>;

export type UpdateResult = Readonly<{
  model: Model;
  outMessage?: OutMessage;
}>;

export const init = (config: InitConfig): Model => {
  const now = new globalThis.Date();
  const viewYear = config.initialYear ?? config.today?.year ?? now.getUTCFullYear();
  const viewMonth = config.initialMonth ?? config.today?.month ?? now.getUTCMonth() + 1;
  return {
    id: config.id,
    isOpen: false,
    viewYear,
    viewMonth,
    draft: null,
    error: "",
  };
};

export const isAllowed = (date: Date, config: Config): boolean =>
  isCalendarDate(date) &&
  (!config.min || !isBefore(date, config.min)) &&
  (!config.max || !isAfter(date, config.max)) &&
  !config.disabledDates?.some((disabled) => isEqual(date, disabled)) &&
  !config.disabledDaysOfWeek?.includes(dayOfWeek(date));

export const update = (model: Model, message: Message, config: Config): UpdateResult => {
  if (message._tag === "ClosedPicker") {
    return { model: { ...model, isOpen: false } };
  }
  if (config.isDisabled || config.isReadOnly) return { model };
  if (message._tag === "ToggledPicker") {
    const anchor = config.value;
    return {
      model: {
        ...model,
        isOpen: !model.isOpen,
        ...(anchor ? { viewYear: anchor.year, viewMonth: anchor.month } : {}),
      },
    };
  }
  if (message._tag === "ChangedMonth") {
    return {
      model: { ...model, viewYear: message.year, viewMonth: message.month },
    };
  }
  if (message._tag === "SelectedDate") {
    const value = message.date;
    const valid = value === null ? !config.required : isAllowed(value, config);
    return {
      model: {
        ...model,
        isOpen: false,
        draft: null,
        error: "",
        ...(value ? { viewYear: value.year, viewMonth: value.month } : {}),
      },
      ...(valid ? { outMessage: OutMessage.Changed({ value }) } : {}),
    };
  }
  if (message._tag === "Changed") {
    return { model: { ...model, draft: message.text, error: "" } };
  }
  if (message._tag === "Cancelled") {
    return { model: { ...model, draft: null, error: "" } };
  }
  if (model.draft === null) return { model };
  const text = model.draft.trim();
  const value = text === "" ? null : (config.codec ?? iso).parse(text);
  const error =
    value === undefined
      ? `Enter a date as ${(config.codec ?? iso).hint}.`
      : value === null
        ? config.required
          ? "Choose a date."
          : ""
        : !isAllowed(value, config)
          ? "This date is unavailable."
          : "";
  if (error) return { model: { ...model, error } };
  return {
    model: {
      ...model,
      draft: null,
      error: "",
      ...(value ? { viewYear: value.year, viewMonth: value.month } : {}),
    },
    outMessage: OutMessage.Changed({ value: value ?? null }),
  };
};

const shiftMonth = (year: number, month: number, delta: number) => {
  const zeroBased = year * 12 + (month - 1) + delta;
  return { year: Math.floor(zeroBased / 12), month: (((zeroBased % 12) + 12) % 12) + 1 };
};

export const view = <ParentMessage>(
  config: Config &
    Readonly<{
      model: Model;
      label: string;
      name?: string;
      /** `"value"` shows the formatted date as a read-only answer, without the picker. */
      presentation?: ReadOnlyValue.Presentation;
      toParentMessage: (message: Message) => ParentMessage;
    }>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const { model, toParentMessage: send } = config;
  const codec = config.codec ?? iso;
  if (config.presentation === "value") {
    return h.div.pipe(applySx(styles.column)).children(
      h.span.id(`${model.id}-label`).children(config.label),
      ReadOnlyValue.view(
        {
          id: `${model.id}-input`,
          ariaLabelledBy: `${model.id}-label`,
          ...(config.value ? { value: codec.format(config.value) } : {}),
          ...(config.name && !config.isDisabled
            ? { name: config.name, formValue: config.value ? iso.format(config.value) : "" }
            : {}),
        },
        h,
      ),
    );
  }

  let input = h.input
    .onMount(GuardComposition())
    .id(`${model.id}-input`)
    .attr("type", "text")
    .value(model.draft ?? (config.value ? codec.format(config.value) : ""))
    .attr("placeholder", codec.hint)
    .disabled(config.isDisabled === true)
    .attr("aria-invalid", `${Boolean(model.error)}`)
    .attr("aria-describedby", `${model.id}-status`)
    .on("input", ({ value }) => send(Message.Changed({ text: value })))
    .on("blur", send(Message.Committed()))
    .on(
      "keydown",
      ({ key }) =>
        key === "Enter"
          ? send(Message.Committed())
          : key === "Escape" && model.draft !== null
            ? send(Message.Cancelled())
            : undefined,
      { preventDefault: true },
    )
    .pipe(applySx(styles.control));
  if (config.isReadOnly === true) {
    input = input.attr("readonly", "");
  }

  const prev = shiftMonth(model.viewYear, model.viewMonth, -1);
  const next = shiftMonth(model.viewYear, model.viewMonth, 1);

  return h.div.pipe(applySx(styles.column)).children(
    h.label.attr("for", `${model.id}-input`).children(config.label),
    h.div.pipe(applySx(styles.row)).children(
      input,
      h.button
        .attr("type", "button")
        .attr("aria-label", `Choose ${config.label}`)
        .attr("aria-expanded", `${model.isOpen}`)
        .attr("aria-haspopup", "dialog")
        .disabled(config.isDisabled === true || config.isReadOnly === true)
        .on("click", send(Message.ToggledPicker()))
        .pipe(applySx(styles.button))
        .children(config.value ? codec.format(config.value) : "Choose date"),
    ),
    ...(model.isOpen
      ? [
          Calendar.view(
            {
              year: model.viewYear,
              month: model.viewMonth,
              ...(config.value ? { selected: config.value } : {}),
              onSelect: (date) => send(Message.SelectedDate({ date })),
              onPreviousMonth: send(Message.ChangedMonth(prev)),
              onNextMonth: send(Message.ChangedMonth(next)),
              isDateDisabled: (date) => !isAllowed(date, config),
            },
            h,
          ),
        ]
      : []),
    ...(config.name && !config.isDisabled
      ? [
          h.input
            .attr("type", "hidden")
            .attr("name", config.name)
            .value(config.value ? iso.format(config.value) : ""),
        ]
      : []),
    h.p
      .id(`${model.id}-status`)
      .attr("role", "status")
      .pipe(applySx(model.error ? styles.error : styles.muted))
      .children(model.error || codec.hint),
  );
};
