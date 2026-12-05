import { Component, Mount, View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { applySx, Panel } from "@foldworks/ui";
import { QueryBuilder, validate, type QueryGroup } from "@foldworks/query-builder";

import { attributes, validateValue } from "./configuration";
import { Message } from "./message";
import type { Model } from "./model";
import { styles } from "./styles";

const mapHandler = <A, B>(handler: View.Handler<A, any>, f: (a: A) => B): View.Handler<B, any> =>
  typeof handler === "function"
    ? (payload: unknown) => {
        const result = (handler as (payload: unknown) => A | undefined)(payload);
        return result === undefined ? undefined : f(result);
      }
    : f(handler);

const mapNode = <A, B>(node: View.Node<A>, f: (a: A) => B): View.Node<B> => {
  if (node._tag !== "Element") return node as unknown as View.Node<B>;
  const handlers: Record<string, View.Handler<B, any>> = {};
  for (const [event, handler] of Object.entries(node.handlers)) {
    handlers[event] = mapHandler(handler, f);
  }
  const owned = node.owned?.map((layer) => {
    const layerHandlers: Record<string, View.Handler<B, any>> = {};
    for (const [event, handler] of Object.entries(layer.handlers)) {
      layerHandlers[event] = mapHandler(handler, f);
    }
    return { ...layer, handlers: layerHandlers };
  });
  return {
    ...node,
    handlers,
    mount:
      node.mount === undefined
        ? undefined
        : Mount.map(node.mount, (value): B | Component.Noop =>
            value === Component.noop ? Component.noop : f(value as A),
          ),
    owned,
    children: node.children.map((child) => mapNode(child, f)),
  };
};

const editor = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  mapNode(
    View.toNode(
      QueryBuilder.view(
        model.builder,
        {
          attributes,
          maxDepth: 3,
          label: "Employee filter query",
          summaryPrefix: "This segment includes employees when",
          validateValue,
        },
        h as unknown as Html.H<QueryBuilder.Message>,
      ),
    ),
    (message) => Message.GotQueryBuilderMessage({ message }),
  );

const queryCounts = (group: QueryGroup): Readonly<{ rules: number; groups: number }> =>
  group.children.reduce(
    (counts, child) =>
      child._tag === "Rule"
        ? { ...counts, rules: counts.rules + 1 }
        : (() => {
            const nested = queryCounts(child);
            return {
              rules: counts.rules + nested.rules,
              groups: counts.groups + nested.groups + 1,
            };
          })(),
    { rules: 0, groups: 0 },
  );

export const view = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const validation = validate(model.builder.query, { attributes, maxDepth: 3, validateValue });
  const counts = queryCounts(model.builder.query);
  return h.div
    .pipe(applySx(styles.viewport))
    .attr("data-query-builder-demo", "true")
    .children(
      h.div.pipe(applySx(styles.content)).children(
        h.div
          .pipe(applySx(styles.hero))
          .children(
            h.div
              .pipe(applySx(styles.heroCopy))
              .children(
                h.p.pipe(applySx(styles.eyebrow)).children("Audience logic"),
                h.h2.pipe(applySx(styles.title)).children("Build precise employee segments"),
                h.p
                  .pipe(applySx(styles.intro))
                  .children(
                    "Compose typed filters with nested logic. One Effect UI model drives editing, validation, serialization, and the compact display surface.",
                  ),
              ),
            h.div
              .pipe(applySx(styles.metrics))
              .children(
                h.span.pipe(applySx(styles.metric)).children(`${counts.rules} conditions`),
                h.span
                  .pipe(applySx(styles.metric))
                  .children(`${counts.groups} nested ${counts.groups === 1 ? "group" : "groups"}`),
                h.span
                  .pipe(applySx(styles.metric, styles.metricAccent))
                  .children(
                    h.span.attr("aria-hidden", "true").pipe(applySx(styles.metricDot)),
                    validation.isValid ? "Ready to run" : `${validation.issues.length} to resolve`,
                  ),
              ),
          ),
        h.div.pipe(applySx(styles.preview)).children(
          h.span.attr("aria-hidden", "true").pipe(applySx(styles.previewGlow)),
          h.div
            .pipe(applySx(styles.previewHeader))
            .children(
              h.p.pipe(applySx(styles.previewLabel)).children("Live query summary"),
              h.span.pipe(applySx(styles.previewHint)).children("Read-only · compact density"),
            ),
          QueryBuilder.readOnlyView(
            {
              query: model.builder.query,
              attributes,
              label: "Current employee filter",
              summaryPrefix: "This segment includes employees when",
            },
            h,
          ),
        ),
        h.div.pipe(applySx(styles.split)).children(
          Panel.view(
            {
              title: "Query editor",
              description: validation.isValid
                ? "All conditions are valid and ready to evaluate."
                : `${validation.issues.length} conditions need attention.`,
              children: [editor(model, h)],
              sx: styles.editorPanel,
            },
            h,
          ),
          Panel.view(
            {
              title: "Serializable model",
              description: "Every interaction produces a validated, portable query document.",
              children: [
                h.pre
                  .pipe(applySx(styles.code))
                  .children(JSON.stringify(model.builder.query, null, 2)),
              ],
              sx: styles.codePanel,
            },
            h,
          ),
        ),
      ),
    );
};
