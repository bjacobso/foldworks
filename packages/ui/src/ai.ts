import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { catalogStyles as styles } from "./catalog.styles";
import { applyStyled, type Children, type StyledConfig } from "./catalog.shared";
import { applySx } from "./sx";

const attachment = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      name: string;
      metadata?: string;
      media?: View.Input<Message>;
      action?: View.Input<Message>;
    }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applyStyled(config, styles.inset, styles.attachment))
    .children(
      ...(config.media === undefined ? [] : [config.media]),
      h.div
        .pipe(applySx(styles.itemContent))
        .children(
          h.div.pipe(applySx(styles.title)).children(config.name),
          ...(config.metadata === undefined
            ? []
            : [h.div.pipe(applySx(styles.description)).children(config.metadata)]),
        ),
      ...(config.action === undefined ? [] : [config.action]),
    );

const bubble = <Message>(
  config: StyledConfig<Message> & Readonly<{ children: Children<Message>; isOwn?: boolean }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applyStyled(config, styles.bubble, config.isOwn === true && styles.bubbleOwn))
    .children(...config.children);

const marker = <Message>(
  config: StyledConfig<Message> & Readonly<{ children: Children<Message> }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.mark.pipe(applyStyled(config, styles.marker)).children(...config.children);

const message = <Message>(
  config: StyledConfig<Message> &
    Readonly<{
      author: string;
      children: Children<Message>;
      avatar?: View.Input<Message>;
      isOwn?: boolean;
    }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.article
    .pipe(applyStyled(config, styles.message, config.isOwn === true && styles.messageOwn))
    .attr("aria-label", `${config.author} message`)
    .children(
      ...(config.avatar === undefined ? [] : [config.avatar]),
      bubble(
        {
          children: config.children,
          ...(config.isOwn === undefined ? {} : { isOwn: config.isOwn }),
        },
        h,
      ),
    );

const messageScroller = <Message>(
  config: StyledConfig<Message> & Readonly<{ children: Children<Message>; ariaLabel?: string }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applyStyled(config, styles.messageScroller))
    .attr("role", "log")
    .attr("aria-live", "polite")
    .attr("aria-label", config.ariaLabel ?? "Messages")
    .attr("tabindex", "0")
    .children(...config.children);

export const Attachment = { view: attachment } as const;
export const Bubble = { view: bubble } as const;
export const Marker = { view: marker } as const;
export const Message = { view: message } as const;
export const MessageScroller = { view: messageScroller } as const;
