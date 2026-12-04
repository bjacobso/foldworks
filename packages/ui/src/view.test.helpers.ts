import { Effect, Layer, Schema } from "effect";
import { View } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlScene, TestGlobalEvents, TestHtmlHost } from "effect/ui/html/testing";
import { TestHost } from "effect/ui/testing";

export const testHostLayer = Layer.mergeAll(
  TestHost.layer(),
  TestHtmlHost.layer(),
  TestGlobalEvents.layer,
);

export type RenderedNode = View.Node<any, any>;
export type RenderedElement = View.Element<any, any>;

export const render = <Message = never>(
  view: (h: Html.H<Message>) => View.Content<Message>,
): RenderedNode => {
  const Component = Html.component({
    name: "TestView",
    model: Schema.Struct({}),
    message: Schema.Any as Schema.Codec<Message, any>,
  }).make({
    init: () => ({}),
    update: ($) => $.model,
    view: (h) => view(h),
  });
  return Effect.gen(function* () {
    const scene = yield* HtmlScene.make(Component, {});
    return scene.view;
  }).pipe(Effect.scoped, Effect.runSync);
};

interface SimpleMatcher {
  readonly tag?: string;
  readonly id?: string;
  readonly classes: ReadonlyArray<string>;
  readonly attrs: ReadonlyArray<Readonly<{ name: string; value?: string }>>;
}

const splitDescendantParts = (selector: string): Array<string> => {
  const parts: Array<string> = [];
  let current = "";
  let bracketDepth = 0;
  let quote: string | null = null;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i]!;
    if (quote !== null) {
      current += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === "[") {
      bracketDepth++;
      current += ch;
      continue;
    }
    if (ch === "]") {
      bracketDepth = Math.max(0, bracketDepth - 1);
      current += ch;
      continue;
    }
    if (/\s/.test(ch) && bracketDepth === 0) {
      if (current.length > 0) {
        parts.push(current);
        current = "";
      }
      continue;
    }
    current += ch;
  }
  if (current.length > 0) parts.push(current);
  return parts;
};

const parseSimple = (part: string): SimpleMatcher => {
  let rest = part;
  let tag: string | undefined;
  let id: string | undefined;
  const classes: Array<string> = [];
  const attrs: Array<Readonly<{ name: string; value?: string }>> = [];

  const tagMatch = /^[a-zA-Z][a-zA-Z0-9-]*/.exec(rest);
  if (tagMatch !== null) {
    tag = tagMatch[0].toLowerCase();
    rest = rest.slice(tagMatch[0].length);
  }

  while (rest.length > 0) {
    if (rest[0] === "#") {
      const m = /^#([a-zA-Z0-9_-]+)/.exec(rest);
      if (m === null) throw new Error(`Unsupported selector: ${part}`);
      id = m[1]!;
      rest = rest.slice(m[0].length);
    } else if (rest[0] === ".") {
      const m = /^\.([a-zA-Z0-9_-]+)/.exec(rest);
      if (m === null) throw new Error(`Unsupported selector: ${part}`);
      classes.push(m[1]!);
      rest = rest.slice(m[0].length);
    } else if (rest[0] === "[") {
      const m = /^\[([^=\]]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/.exec(rest);
      if (m === null) throw new Error(`Unsupported selector: ${part}`);
      const name = m[1]!.trim();
      const value = m[2] ?? m[3] ?? m[4];
      attrs.push(value === undefined ? { name } : { name, value });
      rest = rest.slice(m[0].length);
    } else {
      throw new Error(`Unsupported selector: ${part}`);
    }
  }

  return {
    ...(tag === undefined ? {} : { tag }),
    ...(id === undefined ? {} : { id }),
    classes,
    attrs,
  };
};

const matchesSimple = (el: RenderedElement, matcher: SimpleMatcher): boolean => {
  if (matcher.tag !== undefined && el.tag.toLowerCase() !== matcher.tag) return false;
  if (matcher.id !== undefined && el.attrs["id"] !== matcher.id) return false;
  if (matcher.classes.length > 0) {
    const tokens = (el.attrs["class"] ?? "").split(/\s+/).filter(Boolean);
    for (const cls of matcher.classes) {
      if (!tokens.includes(cls)) return false;
    }
  }
  for (const attr of matcher.attrs) {
    const actual = el.attrs[attr.name];
    if (actual === undefined) return false;
    if (attr.value !== undefined && actual !== attr.value) return false;
  }
  return true;
};

const walkElements = (
  node: RenderedNode,
  ancestors: ReadonlyArray<RenderedElement>,
  visit: (el: RenderedElement, ancestors: ReadonlyArray<RenderedElement>) => void,
): void => {
  if (node._tag === "Element") {
    visit(node, ancestors);
    const nextAncestors = [...ancestors, node];
    for (const child of node.children) {
      walkElements(child, nextAncestors, visit);
    }
  }
};

export const findAll = (root: RenderedNode, selector: string): Array<RenderedElement> => {
  const parts = splitDescendantParts(selector).map(parseSimple);
  if (parts.length === 0) return [];
  const last = parts[parts.length - 1]!;
  const ancestorMatchers = parts.slice(0, -1);
  const results: Array<RenderedElement> = [];

  walkElements(root, [], (el, ancestors) => {
    if (!matchesSimple(el, last)) return;
    if (ancestorMatchers.length === 0) {
      results.push(el);
      return;
    }
    let idx = ancestorMatchers.length - 1;
    for (let i = ancestors.length - 1; i >= 0 && idx >= 0; i--) {
      if (matchesSimple(ancestors[i]!, ancestorMatchers[idx]!)) {
        idx--;
      }
    }
    if (idx < 0) {
      results.push(el);
    }
  });

  return results;
};

export const query = (root: RenderedNode, selector: string): RenderedElement | undefined =>
  findAll(root, selector)[0];

export const find = (root: RenderedNode, selector: string): RenderedElement => {
  const match = query(root, selector);
  if (match === undefined) throw new Error(`Expected ${selector}`);
  return match;
};

export const has = (root: RenderedNode, selector: string): boolean =>
  query(root, selector) !== undefined;

export const attr = (root: RenderedNode, selector: string, name: string): string | undefined =>
  find(root, selector).attrs[name];

export const value = (root: RenderedNode, selector: string): unknown => {
  const el = find(root, selector);
  return el.props["value"] ?? el.attrs["value"];
};

export const text = (root: RenderedNode, selector: string): string =>
  View.textOf(find(root, selector));

export const classes = (root: RenderedNode, selector: string): Array<string> =>
  (attr(root, selector, "class") ?? "").split(/\s+/).filter(Boolean);

export const inlineStyle = (
  root: RenderedNode,
  selector: string,
): Readonly<Record<string, string>> => {
  const raw = attr(root, selector, "style") ?? "";
  const out: Record<string, string> = {};
  for (const part of raw.split(";")) {
    const colon = part.indexOf(":");
    if (colon === -1) continue;
    const key = part.slice(0, colon).trim();
    const value = part.slice(colon + 1).trim();
    if (key.length > 0) out[key] = value;
  }
  return out;
};
