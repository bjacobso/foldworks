import { Effect, Schema as S, Stream } from "effect";
import { Mount, type View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { rectAtOffset } from "./geometry";
import { SEVERITIES, type CompletionItem, type Diagnostic } from "./vocabulary";

/**
 * Where a popup points: an offset in the text painted under the element that
 * `selector` finds. The offset is relative to that element's text.
 */
export const Anchor = S.Struct({ selector: S.String, offset: S.Number });
export type Anchor = typeof Anchor.Type;

/** Content a host shows for a range of text, built with the host's own `h`. */
export type Hover<Message = never> = Readonly<{
  from: number;
  to: number;
  content: View.Content<Message> | null;
}>;

const GAP = 4;

/** The part of the viewport an element shows in, inside every ancestor that clips it. */
const visibleBounds = (
  element: Element,
): Readonly<{ top: number; bottom: number; left: number; right: number }> => {
  const view = element.ownerDocument.defaultView;
  let top = 0;
  let left = 0;
  let bottom = view?.innerHeight ?? Infinity;
  let right = view?.innerWidth ?? Infinity;
  for (let node = element.parentElement; node !== null; node = node.parentElement) {
    const style = view?.getComputedStyle(node);
    if (style === undefined || `${style.overflowX}${style.overflowY}` === "visiblevisible")
      continue;
    const rect = node.getBoundingClientRect();
    top = Math.max(top, rect.top);
    left = Math.max(left, rect.left);
    bottom = Math.min(bottom, rect.bottom);
    right = Math.min(right, rect.right);
  }
  return { top, bottom, left, right };
};

/**
 * Positions a popup under its anchor, or above it when there is no room
 * below, and keeps it there as the page scrolls or the popup resizes. Popups
 * are fixed to the viewport, so a container that clips its content does not
 * clip them; they hide while their anchor is scrolled out of its container.
 * A completion popup also keeps focus in the text: pressing on it never moves
 * focus, so the caret stays put.
 */
const AnchorTextPopup = Mount.makeStream(
  "AnchorTextPopup",
  { args: { selector: S.String, offset: S.Number, keepFocus: S.Boolean } },
  (element: HTMLElement, args) =>
    Stream.callback<never>(() =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const { selector, offset, keepFocus } = args;
          const popup = element;
          const doc = popup.ownerDocument;
          const view = doc.defaultView;
          let pending = 0;
          const place = () => {
            const root = doc.querySelector(selector);
            const at = root === null ? undefined : rectAtOffset(root, offset);
            if (root === null || at === undefined) {
              popup.style.visibility = "hidden";
              return;
            }
            // The anchor can scroll out of its own container; the popup then hides.
            const shown = visibleBounds(root);
            const inView =
              at.bottom > shown.top &&
              at.top < shown.bottom &&
              at.left >= shown.left - 1 &&
              at.left <= shown.right;
            popup.style.visibility = inView ? "" : "hidden";
            const viewportHeight = view?.innerHeight ?? Infinity;
            const viewportWidth = view?.innerWidth ?? Infinity;
            const height = popup.offsetHeight;
            const width = popup.offsetWidth;
            const below = at.bottom + GAP;
            const flip = below + height > viewportHeight && at.top - GAP - height >= 0;
            const top = flip ? at.top - GAP - height : below;
            const left = Math.max(4, Math.min(at.left, viewportWidth - width - 4));
            popup.style.left = `${left}px`;
            popup.style.top = `${top}px`;
            // A transformed ancestor contains fixed elements; correct for where it put us.
            const placed = popup.getBoundingClientRect();
            if (Math.abs(placed.left - left) > 0.5 || Math.abs(placed.top - top) > 0.5) {
              popup.style.left = `${2 * left - placed.left}px`;
              popup.style.top = `${2 * top - placed.top}px`;
            }
            popup.dataset.placement = flip ? "Above" : "Below";
            const active = popup.querySelector<HTMLElement>('[aria-selected="true"]');
            active?.scrollIntoView({ block: "nearest" });
          };
          const schedule = () => {
            cancelAnimationFrame(pending);
            pending = requestAnimationFrame(place);
          };
          const press = (event: Event) => {
            if (keepFocus) event.preventDefault();
          };
          place();
          const resize = new ResizeObserver(schedule);
          resize.observe(popup);
          const mutations = new MutationObserver(schedule);
          mutations.observe(popup, {
            subtree: true,
            attributes: true,
            attributeFilter: ["aria-selected"],
          });
          doc.addEventListener("scroll", schedule, { capture: true, passive: true });
          view?.addEventListener("resize", schedule);
          popup.addEventListener("pointerdown", press);
          popup.addEventListener("mousedown", press);
          return () => {
            cancelAnimationFrame(pending);
            resize.disconnect();
            mutations.disconnect();
            doc.removeEventListener("scroll", schedule, { capture: true });
            view?.removeEventListener("resize", schedule);
            popup.removeEventListener("pointerdown", press);
            popup.removeEventListener("mousedown", press);
          };
        }),
        (dispose) => Effect.sync(dispose),
      ).pipe(Effect.andThen(Effect.never)),
    ),
);

/** The element id of a completion option, for `aria-activedescendant`. */
export const optionId = (listId: string, index: number): string => `${listId}-option-${index}`;

/** Splits a label around the first match of the typed text, for emphasis. */
const emphasize = <Message>(
  label: string,
  query: string,
  h: Html.H<Message>,
): ReadonlyArray<View.Content<Message> | string> => {
  const at = query === "" ? -1 : label.toLowerCase().indexOf(query.toLowerCase());
  return at < 0
    ? [label]
    : [
        label.slice(0, at),
        h.mark.class("fw-completion__match").children(label.slice(at, at + query.length)),
        label.slice(at + query.length),
      ];
};

export type CompletionPopupConfig<Message> = Readonly<{
  /** The listbox id; options are `optionId(id, index)`. */
  id: string;
  /** The items to show, already narrowed by what was typed. */
  items: ReadonlyArray<CompletionItem>;
  index: number;
  anchor: Anchor;
  /** The typed text, emphasized in each label. */
  query?: string;
  /** Accessible name. Defaults to "Suggestions". */
  label?: string;
  onChoose: (index: number) => Message;
}>;

/**
 * A completion list anchored in text. The surface that owns the text keeps
 * focus, handles the keys, and points `aria-activedescendant` at the active
 * option.
 */
export const CompletionPopup = {
  view: <Message>(
    config: CompletionPopupConfig<Message>,
    h: Html.H<Message>,
  ): View.Content<Message> =>
    h.div
      .key(`${config.id}:${config.anchor.selector}:${config.anchor.offset}`)
      .class("fw-text-popup fw-completion")
      .attr("data-text-popup", "completion")
      .onMount(AnchorTextPopup({ ...config.anchor, keepFocus: true }))
      .children(
        h.ul
          .id(config.id)
          .attr("role", "listbox")
          .attr("aria-label", config.label ?? "Suggestions")
          .children(
            ...config.items.map((item, index) => {
              let option = h.li
                .id(optionId(config.id, index))
                .class("fw-completion__option")
                .attr("role", "option")
                .attr("aria-selected", index === config.index ? "true" : "false")
                .on("click", config.onChoose(index));
              if (item.kind !== undefined) {
                option = option.attr("data-kind", item.kind);
              }
              return option.children(
                h.span.class("fw-completion__kind").attr("aria-hidden", "true"),
                h.span
                  .class("fw-completion__label")
                  .children(...emphasize(item.label, config.query ?? "", h)),
                item.detail === undefined
                  ? null
                  : h.span.class("fw-completion__detail").children(item.detail),
              );
            }),
          ),
      ),
};

export type HoverPopupConfig<Message = never> = Readonly<{
  /** Referenced by the text's `aria-describedby` while the popup shows. */
  id: string;
  anchor: Anchor;
  /** Problems at the hovered offset, shown first. */
  diagnostics?: ReadonlyArray<Diagnostic>;
  content: View.Content<Message> | null;
}>;

const severityLabel: Readonly<Record<Diagnostic["severity"], string>> = {
  error: "Error",
  warning: "Warning",
  info: "Info",
  hint: "Hint",
};

/** Information about a range of text: its problems, then the host's content. */
export const HoverPopup = {
  view: <Message>(config: HoverPopupConfig<Message>, h: Html.H<Message>): View.Content<Message> => {
    const diagnostics = [...(config.diagnostics ?? [])].sort(
      (a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity),
    );
    return h.div
      .key(`${config.id}:${config.anchor.selector}:${config.anchor.offset}`)
      .id(config.id)
      .class("fw-text-popup fw-hover")
      .attr("role", "tooltip")
      .attr("data-text-popup", "hover")
      .onMount(AnchorTextPopup({ ...config.anchor, keepFocus: false }))
      .children(
        diagnostics.length === 0
          ? null
          : h.ul.class("fw-hover__diagnostics").children(
              ...diagnostics.map((diagnostic) =>
                h.li
                  .class("fw-hover__diagnostic")
                  .attr("data-severity", diagnostic.severity)
                  .children(
                    h.span.class("fw-hover__severity").children(severityLabel[diagnostic.severity]),
                    " ",
                    diagnostic.message,
                    diagnostic.code === undefined
                      ? null
                      : [" ", h.code.class("fw-hover__code").children(diagnostic.code)],
                  ),
              ),
            ),
        config.content === null ? null : h.div.class("fw-hover__content").children(config.content),
      );
  },
};
