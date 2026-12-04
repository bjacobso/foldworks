import * as stylex from "@stylexjs/stylex";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

export type StyleInput = stylex.StyleXStyles | stylex.CompiledStyles | false | null | undefined;

export type StylableBuilder<Message = any> = View.ElementBuilder<Message, any, any, any, any> & {
  class(...tokens: ReadonlyArray<Html.ClassToken>): any;
  attr(name: any, value: any): any;
};

const toCssProperty = (name: string): string =>
  name.startsWith("--") ? name : name.replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`);

export const appendInlineStyle = <B extends StylableBuilder>(
  builder: B,
  declarations: Readonly<Record<string, string | false | null | undefined>>,
): B => {
  const parts: Array<string> = [];
  for (const [name, value] of Object.entries(declarations)) {
    if (!value) continue;
    parts.push(`${toCssProperty(name)}:${value}`);
  }
  if (parts.length === 0) return builder;
  const existing = builder.elementAttrs["style"];
  const next = existing ? `${existing};${parts.join(";")}` : parts.join(";");
  return builder.attr("style", next) as B;
};

/**
 * Pipeable StyleX modifier for `effect/ui/html` element builders (HTML and SVG).
 *
 * ```ts
 * h.div.pipe(applySx(styles.root, isActive && styles.active)).children("Hello")
 * ```
 */
export const applySx =
  (...styles: ReadonlyArray<StyleInput>) =>
  <B extends StylableBuilder>(builder: B): B => {
    const { className, style } = stylex.props(...(styles as ReadonlyArray<stylex.StyleXStyles>));
    let out = builder;
    if (className !== undefined && className !== "") {
      out = out.class(className) as B;
    }
    if (style !== undefined && Object.keys(style).length > 0) {
      out = appendInlineStyle(out, style as Record<string, string>);
    }
    return out;
  };

/** Resolve StyleX styles into `{ className, style }` for custom or non-builder consumers. */
export const sxProps = (...styles: ReadonlyArray<StyleInput>) =>
  stylex.props(...(styles as ReadonlyArray<stylex.StyleXStyles>));
