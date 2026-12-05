import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { catalogStyles as styles } from "./catalog.styles";
import { applyStyled, type Children, type StyledConfig } from "./catalog.shared";
import { appendInlineStyle, applySx } from "./sx";

const scrollArea = <Message>(
  h: Html.H<Message>,
  config: StyledConfig<Message> &
    Readonly<{
      children: Children<Message>;
      maxHeight?: string;
      ariaLabel?: string;
    }>,
): View.Content<Message> => {
  let root = h.div.pipe(applyStyled(config, styles.scrollArea));
  if (config.maxHeight !== undefined) {
    root = appendInlineStyle(root, { maxHeight: config.maxHeight });
  }
  if (config.ariaLabel !== undefined) {
    root = root.attr("role", "region").attr("aria-label", config.ariaLabel).attr("tabindex", "0");
  }
  return root.children(...config.children);
};

const resizable = <Message>(
  h: Html.H<Message>,
  config: StyledConfig<Message> &
    Readonly<{
      children: Children<Message>;
      ariaLabel?: string;
    }>,
): View.Content<Message> => {
  let root = h.div.pipe(applyStyled(config, styles.surface, styles.resizable));
  if (config.ariaLabel !== undefined) {
    root = root.attr("role", "region").attr("aria-label", config.ariaLabel);
  }
  return root.children(...config.children);
};

const carousel = <Message>(
  h: Html.H<Message>,
  config: StyledConfig<Message> &
    Readonly<{
      id: string;
      slides: ReadonlyArray<Readonly<{ label: string; content: Children<Message> }>>;
      ariaLabel?: string;
    }>,
): View.Content<Message> =>
  h.div
    .pipe(applyStyled(config, styles.carousel))
    .attr("role", "region")
    .attr("aria-roledescription", "carousel")
    .attr("aria-label", config.ariaLabel ?? "Carousel")
    .attr("tabindex", "0")
    .children(
      ...config.slides.map((slide, index) =>
        h.section
          .pipe(applySx(styles.surface, styles.carouselItem))
          .id(`${config.id}-slide-${index + 1}`)
          .attr("role", "group")
          .attr("aria-roledescription", "slide")
          .attr("aria-label", `${index + 1} of ${config.slides.length}: ${slide.label}`)
          .children(...slide.content),
      ),
    );

export const Carousel = { view: carousel } as const;
export const Resizable = { view: resizable } as const;
export const ScrollArea = { view: scrollArea } as const;
