import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { catalogStyles as styles } from "./catalog.styles";
import {
  applyRoot,
  applySlot,
  applyStyled,
  clamp,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "./catalog.shared";
import { appendInlineStyle, applySx } from "./sx";

export type ProgressTone = "default" | "success" | "warning" | "danger" | "info";
export type ProgressSlot = "root" | "track" | "indicator" | "caption";

export type ProgressConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, ProgressSlot> &
  Readonly<{
    value?: number;
    max?: number;
    ariaLabel: string;
    size?: "sm" | "md";
    tone?: ProgressTone;
    /** Visible text beside the bar, such as `"2 / 9"`; also announced as `aria-valuetext`. */
    caption?: string;
  }>;

const progressTones = {
  default: undefined,
  success: styles.progressSuccess,
  warning: styles.progressWarning,
  danger: styles.progressDanger,
  info: styles.progressInfo,
} as const;

const progress = <Message>(
  config: ProgressConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const max = config.max ?? 100;
  const value = config.value === undefined ? undefined : clamp(config.value, 0, max);
  const slots = config.slotProps;
  const trackStyles = [styles.progress, config.size === "sm" && styles.progressSm] as const;
  const indicator =
    value === undefined
      ? []
      : [
          appendInlineStyle(
            h.div.pipe(
              applySlot(
                slots?.indicator,
                styles.progressIndicator,
                progressTones[config.tone ?? "default"],
              ),
            ),
            { width: `${(value / max) * 100}%` },
          ),
        ];

  const applySemantics = <B extends ReturnType<typeof h.div.attr>>(builder: B): B => {
    let out = builder
      .attr("role", "progressbar")
      .attr("aria-label", config.ariaLabel)
      .attr("aria-valuemin", "0")
      .attr("aria-valuemax", String(max));
    if (value !== undefined) out = out.attr("aria-valuenow", String(value));
    if (config.caption !== undefined) out = out.attr("aria-valuetext", config.caption);
    return out as B;
  };

  if (config.caption === undefined) {
    let root = h.div.pipe(applyRoot(config, ...trackStyles)).pipe(applySlot(slots?.track));
    root = applySemantics(root);
    return root.children(...indicator);
  }

  const root = applySemantics(h.div.pipe(applyRoot(config, styles.progressMeter)));
  return root.children(
    h.div
      .pipe(applySlot(slots?.track, ...trackStyles, styles.progressTrack))
      .children(...indicator),
    h.span
      .pipe(applySlot(slots?.caption, styles.progressCaption))
      .attr("aria-hidden", "true")
      .children(config.caption),
  );
};

const skeleton = <Message>(
  config: StyledConfig<Message> & Readonly<{ label?: string; width?: string; height?: string }>,
  h: Html.H<Message>,
): View.Content<Message> => {
  let root = h.div
    .pipe(applyStyled(config, styles.skeleton))
    .attr("aria-hidden", `${config.label === undefined}`);
  if (config.label !== undefined) {
    root = root.attr("role", "status").attr("aria-label", config.label);
  }
  if (config.width !== undefined || config.height !== undefined) {
    root = appendInlineStyle(root, {
      ...(config.width === undefined ? {} : { width: config.width }),
      ...(config.height === undefined ? {} : { height: config.height }),
    });
  }
  return root;
};

const spinner = <Message>(
  config: StyledConfig<Message> & Readonly<{ label?: string }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.span
    .pipe(applyStyled(config, styles.spinner))
    .attr("role", "status")
    .attr("aria-label", config.label ?? "Loading");

export type Toast = Readonly<{
  id: string;
  title: string;
  description?: string;
  tone?: "default" | "danger";
  action?: Readonly<{ label: string; onClick: unknown }>;
}>;

const sonner = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      toasts: ReadonlyArray<
        Omit<Toast, "action"> & Readonly<{ action?: Readonly<{ label: string; onClick: Message }> }>
      >;
      onDismiss?: (id: string) => Message;
    }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applyStyled(config))
    .attr("aria-live", "polite")
    .attr("aria-relevant", "additions removals")
    .children(
      ...config.toasts.map((toast) =>
        h.div
          .pipe(
            applySx(styles.surface, styles.alert, toast.tone === "danger" && styles.alertDanger),
          )
          .attr("data-toast-id", toast.id)
          .children(
            h.div.pipe(applySx(styles.title)).children(toast.title),
            ...(toast.description === undefined
              ? []
              : [h.p.pipe(applySx(styles.description)).children(toast.description)]),
            ...(toast.action === undefined
              ? []
              : [
                  h.button
                    .pipe(applySx(styles.menuItem))
                    .on("click", toast.action.onClick)
                    .children(toast.action.label),
                ]),
            ...(config.onDismiss === undefined
              ? []
              : [
                  h.button
                    .pipe(applySx(styles.menuItem))
                    .on("click", config.onDismiss(toast.id))
                    .attr("aria-label", `Dismiss ${toast.title}`)
                    .children("Dismiss"),
                ]),
          ),
      ),
    );

const message = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      title?: string;
      children: Children<Message>;
      isBusy?: boolean;
    }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applyStyled(config, styles.inset, styles.alert))
    .attr("role", "status")
    .attr("aria-busy", `${config.isBusy === true}`)
    .children(
      ...(config.title === undefined
        ? []
        : [h.div.pipe(applySx(styles.title)).children(config.title)]),
      ...config.children,
    );

export const Progress = { view: progress } as const;
export const Skeleton = { view: skeleton } as const;
export const Spinner = { view: spinner } as const;
export const Sonner = { view: sonner } as const;
export const StatusMessage = { view: message } as const;
