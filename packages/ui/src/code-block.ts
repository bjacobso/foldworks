import { Check, Copy } from "@lucide/icons";
import { Effect } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { applyRoot, applySlot, type StyledConfig, type WithSlotProps } from "./catalog.shared";
import { codeBlockStyles as styles } from "./details.styles";
import * as Icon from "./icon";
import { contentStyles } from "./primitive.styles";
import { appendInlineStyle, applySx } from "./sx";

/** Token kinds match `@foldworks/code-editor`'s lexer, so its `highlight` export plugs in directly. */
export type TokenKind =
  | "plain"
  | "keyword"
  | "string"
  | "number"
  | "comment"
  | "type"
  | "property"
  | "punctuation";
export type Token = Readonly<{ text: string; kind?: TokenKind }>;
/** Splits source into lines of tokens. Keep highlighters pure; CodeBlock calls them on every render. */
export type Highlighter = (
  code: string,
  language: string | undefined,
) => ReadonlyArray<ReadonlyArray<Token>>;
export type Slot = "root" | "header" | "title" | "copy" | "viewport" | "pre" | "code";

export type Copy<Message> = Readonly<{
  onCopy: Message;
  /** Swap the button to its confirmed state; the parent clears it, usually after a short delay. */
  isCopied?: boolean;
  label?: string;
  copiedLabel?: string;
}>;

export type ViewConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    code: string;
    language?: string;
    highlight?: Highlighter;
    /** Header text, such as a file name. The header also appears for `copy`, showing `language` when untitled. */
    title?: string;
    /** Accessible name for the scrollable region. Defaults to `title`, then "Code". */
    ariaLabel?: string;
    /** CSS max height, such as `"240px"`. The code scrolls and becomes keyboard focusable. */
    maxHeight?: string;
    wrap?: boolean;
    lineNumbers?: boolean;
    copy?: Copy<Message>;
  }>;

const kindStyles = {
  plain: undefined,
  keyword: styles.keyword,
  string: styles.string,
  number: styles.number,
  comment: styles.comment,
  type: styles.type,
  property: styles.property,
  punctuation: styles.punctuation,
} as const;

const plainLines = (code: string): ReadonlyArray<ReadonlyArray<Token>> =>
  code.split("\n").map((text) => [{ text }]);

/** Normalizes line endings and drops one trailing newline so snippets don't end with an empty line. */
const normalize = (code: string): string => code.replace(/\r\n?/g, "\n").replace(/\n$/, "");

/** Writes text to the clipboard. Use it inside an application Command that answers `copy.onCopy`. */
export const writeClipboard = (text: string): Effect.Effect<boolean> =>
  Effect.promise(() =>
    globalThis.navigator?.clipboard === undefined
      ? Promise.resolve(false)
      : globalThis.navigator.clipboard.writeText(text).then(
          () => true,
          () => false,
        ),
  );

const tokenView = <Message>(h: Html.H<Message>, token: Token): View.Input<Message> => {
  const style = kindStyles[token.kind ?? "plain"];
  return style === undefined ? token.text : h.span.pipe(applySx(style)).children(token.text);
};

const copyButton = <Message>(
  h: Html.H<Message>,
  copy: Copy<Message>,
  config: ViewConfig<Message>,
  isFloating: boolean,
): View.Content<Message> => {
  const isCopied = copy.isCopied === true;
  const label = isCopied ? (copy.copiedLabel ?? "Copied") : (copy.label ?? "Copy");
  return h.button
    .pipe(applySlot(config.slotProps?.copy, styles.copy, isFloating && styles.copyFloating))
    .attr("type", "button")
    .on("click", copy.onCopy)
    .attr("aria-label", isCopied ? label : `${label} ${config.title ?? "code"}`)
    .children(Icon.view(h, { icon: isCopied ? Check : Copy, size: 14 }), label);
};

export const view = <Message>(
  h: Html.H<Message>,
  config: ViewConfig<Message>,
): View.Content<Message> => {
  const code = normalize(config.code);
  const lines =
    config.highlight === undefined ? plainLines(code) : config.highlight(code, config.language);
  const heading = config.title ?? (config.copy === undefined ? undefined : config.language);
  const hasHeader = heading !== undefined;
  const numberWidth = `${String(lines.length).length}ch`;
  const children: ReadonlyArray<View.Input<Message>> =
    config.lineNumbers === true || config.highlight !== undefined
      ? lines.map((line, index) =>
          h.span.pipe(applySx(styles.line)).children(
            ...(config.lineNumbers === true
              ? [
                  appendInlineStyle(h.span.pipe(applySx(styles.lineNumber)), {
                    minWidth: numberWidth,
                  })
                    .attr("aria-hidden", "true")
                    .children(String(index + 1)),
                ]
              : []),
            ...line.map((token) => tokenView(h, token)),
          ),
        )
      : [code];

  let root = h.div.pipe(applyRoot(config, styles.root));
  if (config.language !== undefined) {
    root = root.attr("data-language", config.language);
  }

  let viewport = h.div.pipe(
    applySlot(
      config.slotProps?.viewport,
      styles.viewport,
      config.maxHeight !== undefined && styles.viewportFocusable,
    ),
  );
  if (config.maxHeight !== undefined) {
    viewport = appendInlineStyle(viewport, { maxHeight: config.maxHeight })
      .attr("role", "region")
      .attr("aria-label", config.ariaLabel ?? config.title ?? "Code")
      .attr("tabindex", "0");
  }

  return root.children(
    ...(hasHeader
      ? [
          h.div
            .pipe(applySlot(config.slotProps?.header, styles.header))
            .children(
              h.span.pipe(applySlot(config.slotProps?.title, styles.title)).children(heading),
              ...(config.copy === undefined ? [] : [copyButton(h, config.copy, config, false)]),
            ),
        ]
      : config.copy === undefined
        ? []
        : [copyButton(h, config.copy, config, true)]),
    viewport.children(
      h.pre
        .pipe(
          applySlot(
            config.slotProps?.pre,
            styles.pre,
            config.wrap === true && styles.wrap,
            !hasHeader && config.copy !== undefined && styles.preFloatingCopy,
          ),
        )
        .children(
          h.code.pipe(applySlot(config.slotProps?.code, styles.code)).children(...children),
        ),
    ),
    ...(config.copy === undefined
      ? []
      : [
          h.span
            .pipe(applySx(contentStyles.visuallyHidden))
            .attr("role", "status")
            .children(config.copy.isCopied === true ? (config.copy.copiedLabel ?? "Copied") : ""),
        ]),
  );
};
