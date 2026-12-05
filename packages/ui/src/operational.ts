import * as stylex from "@stylexjs/stylex";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import * as Badge from "./badge";
import { applySx } from "./sx";
import { colors, radii, space, typography } from "./tokens.stylex.js";

const styles = stylex.create({
  stack: { display: "flex", flexDirection: "column", gap: space.md, minWidth: 0 },
  row: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: space.sm },
  muted: { color: colors.foregroundMuted, fontSize: typography.sizeSm, lineHeight: 1.5 },
  label: { fontSize: typography.sizeSm, fontWeight: typography.weightSemibold },
  value: {
    fontSize: typography.sizeXl,
    fontWeight: typography.weightSemibold,
    fontVariantNumeric: "tabular-nums",
  },
  list: {
    display: "flex",
    flexDirection: "column",
    gap: space.md,
    listStyle: "none",
    padding: 0,
    margin: 0,
  },
  branch: {
    borderLeftWidth: "1px",
    borderLeftStyle: "solid",
    borderLeftColor: colors.border,
    paddingLeft: space.lg,
    marginTop: space.sm,
  },
  box: {
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: space.md,
  },
  title: { fontSize: typography.sizeMd, fontWeight: typography.weightSemibold, margin: 0 },
  before: { color: colors.foregroundMuted, textDecoration: "line-through" },
  after: { fontWeight: typography.weightSemibold },
});

export type ExplanationNode = Readonly<{
  label: string;
  outcome: "passed" | "failed" | "unknown";
  detail?: string;
  children?: ReadonlyArray<ExplanationNode>;
}>;

const explanation = <Message>(
  nodes: ReadonlyArray<ExplanationNode>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.ul.pipe(applySx(styles.list)).children(
    ...nodes.map((node) =>
      h.li.children(
        h.div.pipe(applySx(styles.row)).children(
          Badge.view(
            {
              label:
                node.outcome === "passed"
                  ? "✓ Passed"
                  : node.outcome === "failed"
                    ? "× Failed"
                    : "? Unknown",
              tone:
                node.outcome === "passed"
                  ? "success"
                  : node.outcome === "failed"
                    ? "danger"
                    : "neutral",
            },
            h,
          ),
          h.span.pipe(applySx(styles.label)).children(node.label),
        ),
        ...(node.detail === undefined
          ? []
          : [h.p.pipe(applySx(styles.muted)).children(node.detail)]),
        ...(node.children?.length
          ? [h.div.pipe(applySx(styles.branch)).children(explanation(node.children, h))]
          : []),
      ),
    ),
  );

export const ExplanationTree = {
  view: <Message>(
    config: Readonly<{ label: string; nodes: ReadonlyArray<ExplanationNode> }>,
    h: Html.H<Message>,
  ): View.Content<Message> =>
    h.section.attr("aria-label", config.label).children(explanation(config.nodes, h)),
};

export const ValueInspector = {
  view: <Message>(
    config: Readonly<{
      label: string;
      value: string;
      origin: "Entered" | "Imported" | "Derived";
      freshness: "Current" | "Stale" | "Not evaluated";
      context?: string;
      children?: ReadonlyArray<View.Input<Message>>;
    }>,
    h: Html.H<Message>,
  ): View.Content<Message> =>
    h.section
      .pipe(applySx(styles.stack))
      .attr("aria-label", `${config.label} details`)
      .children(
        h.div.pipe(applySx(styles.row)).children(
          h.h3.pipe(applySx(styles.title)).children(config.label),
          Badge.view({ label: config.origin }, h),
          Badge.view(
            {
              label: config.freshness,
              tone: config.freshness === "Current" ? "success" : "warning",
            },
            h,
          ),
        ),
        h.p.pipe(applySx(styles.value)).children(config.value),
        ...(config.context === undefined
          ? []
          : [h.p.pipe(applySx(styles.muted)).children(config.context)]),
        ...(config.children ?? []),
      ),
};

export type ValueChange = Readonly<{ label: string; before: string; after: string }>;
export type Consequence = Readonly<{
  kind: "added" | "removed" | "changed";
  label: string;
  detail?: string;
}>;

export const ChangeSetPreview = {
  view: <Message>(
    config: Readonly<{
      label: string;
      basis: string;
      /** Value changes. Omit them when `content` shows the change, such as a `TreeDiff`. */
      changes?: ReadonlyArray<ValueChange>;
      /** Omit to leave out the Consequences heading. */
      consequences?: ReadonlyArray<Consequence>;
      /** Shown after the basis, for another view of the change, such as a `TreeDiff`. */
      content?: ReadonlyArray<View.Input<Message>>;
      notices?: ReadonlyArray<string>;
      actions?: ReadonlyArray<View.Input<Message>>;
    }>,
    h: Html.H<Message>,
  ): View.Content<Message> =>
    h.section
      .pipe(applySx(styles.stack))
      .attr("aria-label", config.label)
      .children(
        h.h3.pipe(applySx(styles.title)).children(config.label),
        h.p.pipe(applySx(styles.muted)).children(config.basis),
        ...(config.content ?? []),
        ...(config.changes === undefined
          ? []
          : [
              h.ul
                .pipe(applySx(styles.list))
                .children(
                  ...config.changes.map((change) =>
                    h.li
                      .pipe(applySx(styles.box))
                      .children(
                        h.div.pipe(applySx(styles.label)).children(change.label),
                        h.div
                          .pipe(applySx(styles.row))
                          .children(
                            h.span.pipe(applySx(styles.before)).children(change.before),
                            h.span.attr("aria-label", "changes to").children("→"),
                            h.span.pipe(applySx(styles.after)).children(change.after),
                          ),
                      ),
                  ),
                ),
            ]),
        ...(config.consequences === undefined
          ? []
          : [
              h.h4.pipe(applySx(styles.title)).children("Consequences"),
              h.ul.pipe(applySx(styles.list)).children(
                ...config.consequences.map((item) =>
                  h.li.children(
                    h.div.pipe(applySx(styles.row)).children(
                      Badge.view(
                        {
                          label:
                            item.kind === "added"
                              ? "+ Added"
                              : item.kind === "removed"
                                ? "− Removed"
                                : "~ Changed",
                          tone: item.kind === "added" ? "info" : "neutral",
                        },
                        h,
                      ),
                      h.span.pipe(applySx(styles.label)).children(item.label),
                    ),
                    ...(item.detail === undefined
                      ? []
                      : [h.p.pipe(applySx(styles.muted)).children(item.detail)]),
                  ),
                ),
              ),
            ]),
        ...(config.notices ?? []).map((notice) => h.p.pipe(applySx(styles.muted)).children(notice)),
        h.div.pipe(applySx(styles.row)).children(...(config.actions ?? [])),
      ),
};

export type TimelineEntry = Readonly<{
  /** Open host-defined activity kind; omitted for existing transaction entries. */
  kind?: string;
  id: string;
  title: string;
  actor: string;
  timestamp: string;
  context: string;
  changes: ReadonlyArray<ValueChange>;
}>;

export const TransactionTimeline = {
  view: <Message>(
    config: Readonly<{
      label: string;
      entries: ReadonlyArray<TimelineEntry>;
      emptyText?: string;
      renderBody?: (entry: TimelineEntry) => View.Input<Message> | undefined;
    }>,
    h: Html.H<Message>,
  ): View.Content<Message> =>
    h.section
      .pipe(applySx(styles.stack))
      .attr("aria-label", config.label)
      .children(
        h.h3.pipe(applySx(styles.title)).children(config.label),
        ...(config.entries.length === 0
          ? [h.p.pipe(applySx(styles.muted)).children(config.emptyText ?? "No changes recorded.")]
          : []),
        h.ol.pipe(applySx(styles.list)).children(
          ...config.entries.map((entry) => {
            const body = config.renderBody?.(entry);
            return h.li
              .pipe(applySx(styles.box))
              .attr("data-entry-kind", entry.kind ?? "transaction")
              .children(
                h.h4.pipe(applySx(styles.title)).children(entry.title),
                h.p.pipe(applySx(styles.muted)).children(`${entry.actor} · ${entry.timestamp}`),
                ...(body ? [body] : []),
                ...entry.changes.map((change) =>
                  h.p
                    .pipe(applySx(styles.label))
                    .children(`${change.label}: ${change.before} → ${change.after}`),
                ),
                h.p.pipe(applySx(styles.muted)).children(entry.context),
                h.p.pipe(applySx(styles.muted)).children(entry.id),
              );
          }),
        ),
      ),
};
