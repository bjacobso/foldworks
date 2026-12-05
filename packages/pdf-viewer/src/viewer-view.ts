import { Effect, Queue, Stream } from "effect";
import { Mount, type View } from "effect/ui";
import type { Html } from "effect/ui/html";

import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  FileX,
  MoveHorizontal,
  ZoomIn,
  ZoomOut,
} from "@lucide/icons";
import { Button, Empty, Icon, Skeleton } from "@foldworks/ui";
import {
  overlayPosition,
  pageSurface,
  type PdfRect,
  type PdfTextRegion,
  type PdfTextSelection,
} from "@foldworks/pdf";

import { RenderVisiblePages } from "./render-session";

import { Message } from "./viewer-message";
import {
  MAX_ZOOM_PERCENT,
  MIN_ZOOM_PERCENT,
  effectiveZoomPercent,
  nextZoomStep,
  pageDisplayWidth,
  type Model,
  type ViewerPage,
} from "./viewer-model";

export type PdfOverlayTone = "neutral" | "info" | "success" | "warning" | "danger" | "muted";

/**
 * A rectangle drawn over a page. `rect` is in PDF user space: points from the
 * bottom-left of the page's coordinate system, exactly as a widget's `/Rect`
 * stores it. The viewer accounts for the crop box offset and page rotation.
 */
export type PdfOverlay<ParentMessage> = Readonly<{
  key: string;
  /** Zero-based page index. */
  pageIndex: number;
  rect: PdfRect;
  /** Accessible name, announced by screen readers and used as the hover title by default. */
  label: string;
  tone?: PdfOverlayTone;
  /** Free-form application status, exposed as `data-status` for custom styling. */
  status?: string;
  isSelected?: boolean;
  /** Makes the overlay a button that sends this message when activated. */
  onClick?: ParentMessage;
  /** Hover text. Defaults to `label`. */
  title?: string;
}>;

/** A passage may span lines and pages. The first rectangle owns its one keyboard control. */
export type PdfHighlight<ParentMessage> = Readonly<{
  key: string;
  regions: ReadonlyArray<PdfTextRegion>;
  label: string;
  tone?: PdfOverlayTone;
  isSelected?: boolean;
  onClick?: ParentMessage;
  title?: string;
}>;

export type ViewConfig<ParentMessage> = Readonly<{
  model: Model;
  toParentMessage: (message: Message) => ParentMessage;
  overlays?: ReadonlyArray<PdfOverlay<ParentMessage>>;
  highlights?: ReadonlyArray<PdfHighlight<ParentMessage>>;
  /** Mount PDF.js' native transparent, selectable text layer. Defaults to false. */
  selectableText?: boolean;
  onSelectText?: (selection: PdfTextSelection) => ParentMessage;
  /** Rendered between the toolbar and the pages, e.g. a "Synthetic preview" alert. */
  banner?: View.Input<ParentMessage>;
  /** Text stamped faintly across every page. Decorative; pair it with a banner for screen readers. */
  watermark?: string;
  /** Extra toolbar controls rendered before the download button. */
  actions?: ReadonlyArray<View.Input<ParentMessage>>;
  /** Accessible name for the viewer region. Defaults to "PDF viewer". */
  label?: string;
  showToolbar?: boolean;
  showDownload?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}>;

const LOADING_PAGE_ASPECT = "612 / 792";

/**
 * Observe the scroller: report its width for fit-to-width zoom, report the
 * page that fills most of the viewport, and keep the viewport's center stable
 * when zoom changes the content size.
 */
const ObserveScroller = Mount.makeStream("ObservePdfViewerScroller", {}, (element: HTMLElement) =>
  Stream.callback<Message>((queue) =>
    Effect.gen(function* () {
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          const scroller = element;
          let frame = 0;
          let previousWidth = -1;
          let previousPage = -1;
          let anchorX = 0.5;
          let anchorY = 0;
          let atTop = true;
          let content: Element | null = null;

          const rememberAnchor = () => {
            atTop = scroller.scrollTop <= 1;
            anchorX =
              scroller.scrollWidth === 0
                ? 0.5
                : (scroller.scrollLeft + scroller.clientWidth / 2) / scroller.scrollWidth;
            anchorY =
              scroller.scrollHeight === 0
                ? 0
                : (scroller.scrollTop + scroller.clientHeight / 2) / scroller.scrollHeight;
          };

          const reportPage = () => {
            const viewport = scroller.getBoundingClientRect();
            let best = -1;
            let bestVisible = 0;
            for (const page of Array.from(
              scroller.querySelectorAll<HTMLElement>("[data-pdf-viewer-page]"),
            )) {
              const bounds = page.getBoundingClientRect();
              const visible =
                Math.min(bounds.bottom, viewport.bottom) - Math.max(bounds.top, viewport.top);
              if (visible > bestVisible) {
                bestVisible = visible;
                best = Number(page.dataset.pdfViewerPage);
              }
            }
            if (best >= 0 && best !== previousPage) {
              previousPage = best;
              Queue.offerUnsafe(queue, Message.ScrolledToPage({ pageIndex: best }));
            }
          };

          const reportWidth = () => {
            const width = scroller.clientWidth;
            if (width === previousWidth) return;
            previousWidth = width;
            Queue.offerUnsafe(queue, Message.MeasuredViewport({ width }));
          };

          const onScroll = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
              rememberAnchor();
              reportPage();
            });
          };

          const restoreAnchor = () => {
            if (atTop) {
              scroller.scrollTop = 0;
            } else {
              scroller.scrollTop = anchorY * scroller.scrollHeight - scroller.clientHeight / 2;
            }
            scroller.scrollLeft = anchorX * scroller.scrollWidth - scroller.clientWidth / 2;
            reportPage();
          };

          const scrollerObserver = new ResizeObserver(reportWidth);
          const contentObserver = new ResizeObserver(restoreAnchor);
          const observeContent = () => {
            const next = scroller.firstElementChild;
            if (next === content) return;
            if (content !== null) contentObserver.unobserve(content);
            content = next;
            atTop = true;
            previousPage = -1;
            if (content !== null) contentObserver.observe(content);
          };
          const mutationObserver = new MutationObserver(observeContent);

          scroller.addEventListener("scroll", onScroll, { passive: true });
          scrollerObserver.observe(scroller);
          mutationObserver.observe(scroller, { childList: true });
          observeContent();
          reportWidth();
          return {
            dispose: () => {
              cancelAnimationFrame(frame);
              scroller.removeEventListener("scroll", onScroll);
              scrollerObserver.disconnect();
              contentObserver.disconnect();
              mutationObserver.disconnect();
            },
          };
        }),
        ({ dispose }) => Effect.sync(dispose),
      );
      return yield* Effect.never;
    }),
  ),
);

const skeleton = <ParentMessage>(
  label: string,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> =>
  h.div
    .class("fk-pdf-viewer__skeleton")
    .children(Skeleton.view({ label, width: "100%", height: "100%" }, h));

const overlayView = <ParentMessage>(
  page: ViewerPage,
  overlay: PdfOverlay<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const applyCommon = <B extends { key: any; class: any; style: any; attr: any }>(el: B): B =>
    el
      .key(overlay.key)
      .class("fk-pdf-viewer__overlay")
      .style(overlayPosition(page, overlay.rect))
      .attr("data-pdf-overlay-key", overlay.key)
      .attr("data-tone", overlay.tone ?? "neutral")
      .attr("data-selected", overlay.isSelected === true ? "true" : "false")
      .attr("data-status", overlay.status)
      .attr("title", overlay.title ?? overlay.label)
      .attr("aria-label", overlay.label);

  return overlay.onClick === undefined
    ? applyCommon(h.span).attr("role", "img")
    : applyCommon(h.button)
        .attr("type", "button")
        .attr("aria-pressed", overlay.isSelected === true ? "true" : "false")
        .on("click", overlay.onClick);
};

const highlightView = <ParentMessage>(
  page: ViewerPage,
  highlight: PdfHighlight<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const first = highlight.regions.find((region) => region.rects.length > 0);
  let primary = first?.pageIndex === page.pageIndex;
  return h.span
    .key(`highlight-${highlight.key}`)
    .class("fk-pdf-viewer__highlight-group")
    .children(
      ...highlight.regions
        .filter((region) => region.pageIndex === page.pageIndex)
        .flatMap((region) =>
          region.rects.map((rect, index): View.Content<ParentMessage> => {
            const isPrimary = primary;
            primary = false;
            const commonAttrs = {
              "data-pdf-overlay-key": highlight.key,
              "data-tone": highlight.tone ?? "warning",
              "data-selected": highlight.isSelected === true ? "true" : "false",
              title: highlight.title ?? highlight.label,
              ...(isPrimary
                ? { "aria-label": highlight.label }
                : { "aria-hidden": "true" as const }),
            };
            const position = overlayPosition(page, rect);

            if (isPrimary && highlight.onClick !== undefined) {
              return h.button
                .class("fk-pdf-viewer__overlay fk-pdf-viewer__highlight")
                .style(position)
                .attrs({
                  ...commonAttrs,
                  type: "button" as const,
                  "aria-pressed": highlight.isSelected === true ? "true" : "false",
                })
                .on("click", highlight.onClick);
            }
            let span = h.span
              .class("fk-pdf-viewer__overlay fk-pdf-viewer__highlight")
              .style(position)
              .attrs({
                ...commonAttrs,
                "data-highlight-rect": String(index),
                ...(isPrimary ? { role: "img" } : {}),
                ...(highlight.onClick === undefined ? {} : { "data-clickable": "true" }),
              });
            if (highlight.onClick !== undefined) {
              span = span.on("click", highlight.onClick);
            }
            return span;
          }),
        ),
    );
};

const pageView = <ParentMessage>(
  config: ViewConfig<ParentMessage>,
  name: string,
  pageCount: number,
  page: ViewerPage,
  overlays: ReadonlyArray<PdfOverlay<ParentMessage>>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const label = `Page ${page.pageIndex + 1} of ${pageCount}`;
  return pageSurface(
    {
      key: `page-${page.pageIndex}`,
      pageIndex: page.pageIndex,
      width: page.width,
      height: page.height,
      displayWidth: pageDisplayWidth(config.model, page),
      label,
      className: "fk-pdf-viewer__page",
      dataAttributes: {
        "pdf-viewer-page": String(page.pageIndex),
        state: page.image._tag.toLowerCase(),
      },
      content: [
        page.image._tag === "Rendered"
          ? h.img
              .class("fk-pdf-viewer__page-image")
              .attr("src", page.image.url)
              .attr("alt", `${label} of ${name}`)
              .attr("draggable", "false")
          : page.image._tag === "Failed"
            ? h.div
                .class("fk-pdf-viewer__page-error")
                .attr("role", "alert")
                .children(
                  Icon.view({ icon: FileX, size: 18 }, h),
                  h.span.children(`${label} could not be rendered. ${page.image.reason}`),
                )
            : skeleton(`Rendering ${label.toLowerCase()}`, h),
        ...(config.watermark === undefined
          ? []
          : [
              h.span
                .class("fk-pdf-viewer__watermark")
                .attr("aria-hidden", "true")
                .children(config.watermark),
            ]),
        ...(config.selectableText === true
          ? [h.div.class("fk-pdf-viewer__text-layer").attr("data-pdf-text-layer", "true")]
          : []),
        ...(config.highlights ?? [])
          .filter((highlight) =>
            highlight.regions.some((region) => region.pageIndex === page.pageIndex),
          )
          .map((highlight) => highlightView(page, highlight, h)),
        ...(overlays.length === 0
          ? []
          : [
              h.div
                .class("fk-pdf-viewer__overlays")
                .children(...overlays.map((overlay) => overlayView(page, overlay, h))),
            ]),
      ],
    },
    h,
  );
};

const toolbarView = <ParentMessage>(
  config: ViewConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const { model, toParentMessage } = config;
  const ready = model.document._tag === "Ready" ? model.document : undefined;
  const pageCount = ready?.pages.length ?? 0;
  const zoom = effectiveZoomPercent(model);
  const name = model.document._tag === "Empty" ? "No document" : model.document.name;
  return h.div
    .class("fk-pdf-viewer__toolbar")
    .attr("role", "toolbar")
    .attr("aria-label", "PDF controls")
    .children(
      h.div
        .class("fk-pdf-viewer__document")
        .children(
          h.span
            .class("fk-pdf-viewer__document-icon")
            .children(Icon.view({ icon: FileText, size: 15 }, h)),
          h.div.children(
            h.strong.attr("title", name).children(name),
            h.span.children(
              ready === undefined
                ? model.document._tag === "Loading"
                  ? "Opening…"
                  : ""
                : `${pageCount} page${pageCount === 1 ? "" : "s"}`,
            ),
          ),
        ),
      h.div.class("fk-pdf-viewer__controls").children(
        Button.view(
          {
            icon: ChevronLeft,
            ariaLabel: "Previous page",
            variant: "ghost",
            size: "icon",
            isDisabled: ready === undefined || model.currentPageIndex <= 0,
            onClick: toParentMessage(
              Message.RequestedPage({ pageIndex: model.currentPageIndex - 1 }),
            ),
          },
          h,
        ),
        h.span
          .class("fk-pdf-viewer__page-label")
          .children(
            ready === undefined
              ? "Page – of –"
              : `Page ${model.currentPageIndex + 1} of ${pageCount}`,
          ),
        Button.view(
          {
            icon: ChevronRight,
            ariaLabel: "Next page",
            variant: "ghost",
            size: "icon",
            isDisabled: ready === undefined || model.currentPageIndex >= pageCount - 1,
            onClick: toParentMessage(
              Message.RequestedPage({ pageIndex: model.currentPageIndex + 1 }),
            ),
          },
          h,
        ),
        h.span.class("fk-pdf-viewer__divider").attr("aria-hidden", "true"),
        Button.view(
          {
            icon: ZoomOut,
            ariaLabel: "Zoom out",
            variant: "ghost",
            size: "icon",
            isDisabled: Math.round(zoom) <= MIN_ZOOM_PERCENT,
            onClick: toParentMessage(Message.ChangedZoom({ percent: nextZoomStep(zoom, "out") })),
          },
          h,
        ),
        Button.view(
          {
            label: `${Math.round(zoom)}%`,
            ariaLabel: `Zoom ${Math.round(zoom)} percent. Reset to 100 percent`,
            variant: "ghost",
            size: "sm",
            onClick: toParentMessage(Message.ChangedZoom({ percent: 100 })),
          },
          h,
        ),
        Button.view(
          {
            icon: ZoomIn,
            ariaLabel: "Zoom in",
            variant: "ghost",
            size: "icon",
            isDisabled: Math.round(zoom) >= MAX_ZOOM_PERCENT,
            onClick: toParentMessage(Message.ChangedZoom({ percent: nextZoomStep(zoom, "in") })),
          },
          h,
        ),
        Button.view(
          {
            label: "Fit width",
            icon: MoveHorizontal,
            variant: model.zoom._tag === "FitWidth" ? "secondary" : "ghost",
            size: "sm",
            onClick: toParentMessage(Message.SelectedFitWidth()),
          },
          h,
        ),
      ),
      h.div.class("fk-pdf-viewer__actions").children(
        ...(config.actions ?? []),
        ...(config.showDownload === false
          ? []
          : [
              Button.view(
                {
                  label: "Download",
                  icon: Download,
                  variant: "outline",
                  size: "sm",
                  isDisabled: ready === undefined,
                  onClick: toParentMessage(Message.ClickedDownload()),
                },
                h,
              ),
            ]),
      ),
    );
};

const contentView = <ParentMessage>(
  config: ViewConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const { model } = config;
  switch (model.document._tag) {
    case "Empty":
      return h.div.class("fk-pdf-viewer__state").children(
        Empty.view(
          {
            title: config.emptyTitle ?? "No PDF loaded",
            ...(config.emptyDescription === undefined
              ? {}
              : { description: config.emptyDescription }),
            media: Icon.view({ icon: FileText, size: 20 }, h),
          },
          h,
        ),
      );
    case "Failed":
      return h.div
        .class("fk-pdf-viewer__state")
        .attr("role", "alert")
        .children(
          Empty.view(
            {
              title: "That PDF did not open",
              description: model.document.reason,
              media: Icon.view({ icon: FileX, size: 20 }, h),
            },
            h,
          ),
        );
    case "Loading":
      // Keyed by revision so each new document starts scrolled to the top.
      return h.div
        .key(`document-${model.revision}`)
        .class("fk-pdf-viewer__pages")
        .children(
          h.div
            .class("fk-pdf-viewer__page")
            .attr("data-state", "pending")
            .style({
              width: `${pageDisplayWidth(model, { width: 612 })}px`,
              aspectRatio: LOADING_PAGE_ASPECT,
            })
            .children(skeleton(`Opening ${model.document.name}`, h)),
        );
    case "Ready": {
      const document = model.document;
      const overlays = config.overlays ?? [];
      return h.div
        .key(
          `document-${model.revision}-${model.renderScale}-${model.maxCachedPages}-${config.selectableText === true}`,
        )
        .class("fk-pdf-viewer__pages")
        .onMount(
          Mount.map(
            RenderVisiblePages({
              revision: model.revision,
              bytesBase64: document.bytesBase64,
              scale: model.renderScale,
              maxCachedPages: model.maxCachedPages,
              selectableText: config.selectableText === true,
            }),
            (message) =>
              message._tag === "SelectedText" && config.onSelectText !== undefined
                ? config.onSelectText(message.selection)
                : config.toParentMessage(message),
          ),
        )
        .children(
          ...document.pages.map((page) =>
            pageView(
              config,
              document.name,
              document.pages.length,
              page,
              overlays.filter((overlay) => overlay.pageIndex === page.pageIndex),
              h,
            ),
          ),
        );
    }
  }
};

export const view = <ParentMessage>(
  config: ViewConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const isBusy =
    config.model.document._tag === "Loading" ||
    (config.model.document._tag === "Ready" &&
      config.model.document.pages.some(
        (page) =>
          config.model.visiblePageIndexes.includes(page.pageIndex) && page.image._tag === "Pending",
      ));

  return h.section
    .class("fk-pdf-viewer")
    .attr("id", config.model.id)
    .attr("aria-label", config.label ?? "PDF viewer")
    .attr("data-document-state", config.model.document._tag.toLowerCase())
    .children(
      ...(config.showToolbar === false ? [] : [toolbarView(config, h)]),
      ...(config.banner === undefined
        ? []
        : [h.div.class("fk-pdf-viewer__banner").children(config.banner)]),
      h.div
        .class("fk-pdf-viewer__scroller")
        .attr("data-pdf-viewer-scroller", "true")
        .attr("tabindex", "0")
        .attr(
          "aria-label",
          config.model.document._tag === "Ready"
            ? `${config.model.document.name} pages`
            : "PDF pages",
        )
        .attr("aria-busy", isBusy ? "true" : "false")
        .onMount(Mount.map(ObserveScroller(), config.toParentMessage))
        .children(contentView(config, h)),
      h.div
        .class("fk-pdf-viewer__sr-only")
        .attr("aria-live", "polite")
        .children(config.model.announcement),
    );
};
