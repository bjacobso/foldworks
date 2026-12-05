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
import { contentStyles } from "./primitive.styles";
import { appendInlineStyle, applySx, type StylableBuilder } from "./sx";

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

export type LoadingSize = "xs" | "sm" | "md" | "lg";
export type SkeletonShape = "rectangle" | "text" | "circle";

export type SkeletonConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, "root"> &
  Readonly<{
    /** Omit for decorative placeholders; use Loader to label a group once. */
    label?: string;
    width?: string;
    height?: string;
    shape?: SkeletonShape;
    isAnimated?: boolean;
  }>;

const skeleton = <Message>(
  config: SkeletonConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  let root = h.div
    .pipe(
      applyRoot(
        config,
        styles.skeleton,
        config.shape === "text" && styles.skeletonText,
        config.shape === "circle" && styles.skeletonCircle,
        config.isAnimated === false && styles.loadingStatic,
      ),
    )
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
  return config.label === undefined
    ? root
    : root.children(h.span.pipe(applySx(contentStyles.visuallyHidden)).children(config.label));
};

export type SpinnerConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, "root"> &
  Readonly<{
    label?: string;
    /** Hide from accessibility APIs when a surrounding control or Loader owns the label. */
    decorative?: boolean;
    size?: LoadingSize;
    isAnimated?: boolean;
  }>;

const spinnerSizes = {
  xs: styles.spinnerXs,
  sm: undefined,
  md: styles.spinnerMd,
  lg: styles.spinnerLg,
} as const;

const spinner = <Message>(
  config: SpinnerConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const base = h.span.pipe(
    applyRoot(
      config,
      styles.spinner,
      spinnerSizes[config.size ?? "sm"],
      config.isAnimated === false && styles.loadingStatic,
    ),
  );
  if (config.decorative === true) {
    return base.attr("aria-hidden", "true");
  }
  const label = config.label ?? "Loading";
  return base
    .attr("role", "status")
    .attr("aria-label", label)
    .children(h.span.pipe(applySx(contentStyles.visuallyHidden)).children(label));
};

export type LoaderSlot = "root" | "indicator" | "label" | "content";
export type LoaderConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, LoaderSlot> &
  Readonly<{
    label?: string;
    size?: LoadingSize;
    layout?: "inline" | "block";
    hideLabel?: boolean;
    /** Decorative placeholders replacing the spinner. Defaults the layout to block. */
    children?: Children<Message>;
  }>;

/** A single polite status for a spinner with text, or a composition of skeletons. */
const loader = <Message>(
  config: LoaderConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const label = config.label ?? "Loading";
  const layout = config.layout ?? (config.children === undefined ? "inline" : "block");
  const slots = config.slotProps;
  const applyLoaderRoot = <B extends StylableBuilder<Message>>(builder: B): B =>
    builder
      .pipe(applyRoot(config, styles.loader, layout === "block" && styles.loaderBlock))
      .attr("role", "status")
      .attr("aria-label", label)
      .attr("aria-live", "polite")
      .attr("aria-atomic", "true") as B;
  const children = [
    config.children === undefined
      ? spinner(
          {
            decorative: true,
            size: config.size ?? "sm",
            slotProps: { root: slots?.indicator ?? {} },
          },
          h,
        )
      : h.div
          .pipe(applySlot(slots?.content, styles.loaderContent))
          .attr("aria-hidden", "true")
          .children(...config.children),
    h.span
      .pipe(
        applySlot(
          slots?.label,
          styles.loaderLabel,
          config.hideLabel === true && contentStyles.visuallyHidden,
        ),
      )
      .children(label),
  ];
  return layout === "inline" && config.children === undefined
    ? h.span.pipe(applyLoaderRoot).children(...children)
    : h.div.pipe(applyLoaderRoot).children(...children);
};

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
export const Loader = { view: loader } as const;
export const Sonner = { view: sonner } as const;
export const StatusMessage = { view: message } as const;
