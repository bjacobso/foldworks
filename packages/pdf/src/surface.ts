import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { userSpaceToPageFraction, type PdfPageGeometry } from "./page-geometry";
import type { PdfRect } from "./rect";

export type SurfaceOverlay = Readonly<{ key: string; rect: PdfRect }>;

/** CSS placement for a PDF user-space rectangle on a displayed page. */
export const overlayPosition = (
  page: PdfPageGeometry,
  rect: PdfRect,
): Readonly<{ left: string; top: string; width: string; height: string }> => {
  const fraction = userSpaceToPageFraction(page, rect);
  const percent = (value: number): string => `${value * 100}%`;
  return {
    left: percent(fraction.x),
    top: percent(fraction.y),
    width: percent(fraction.width),
    height: percent(fraction.height),
  };
};

export type PageSurfaceConfig<Message> = Readonly<{
  key: string;
  pageIndex: number;
  width: number;
  height: number;
  displayWidth: number;
  displayHeight?: number;
  label: string;
  content: ReadonlyArray<View.Content<Message>>;
  className?: string;
  dataAttributes?: Readonly<Record<string, string>>;
  attributes?: Readonly<Record<string, string | undefined>>;
}>;

/** A page-sized layer. The host supplies its image, tools, overlays, and interaction. */
export const pageSurface = <Message>(
  config: PageSurfaceConfig<Message>,
  h: Html.H<Message>,
): Html.Element<Message, never, Html.EventsOf<"div">, HTMLDivElement, "div"> => {
  let surface = h.div
    .key(config.key)
    .class(config.className ?? "fk-pdf-page-surface")
    .attr("data-pdf-page-index", String(config.pageIndex));

  for (const [name, value] of Object.entries(config.attributes ?? {})) {
    surface = surface.attr(name as any, value);
  }
  for (const [name, value] of Object.entries(config.dataAttributes ?? {})) {
    surface = surface.attr(`data-${name}`, value);
  }

  return surface
    .attr("role", "group")
    .attr("aria-label", config.label)
    .style({
      position: "relative",
      width: `${config.displayWidth}px`,
      aspectRatio: `${config.width} / ${config.height}`,
      ...(config.displayHeight === undefined ? {} : { height: `${config.displayHeight}px` }),
    })
    .children(...config.content);
};
