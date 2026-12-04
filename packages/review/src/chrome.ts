import { Schema as S } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { AppHeader, Badge, ExplanationTree, type ExplanationNode } from "@foldworks/ui";
import type { Author } from "./data";

export const Check = S.Struct({
  id: S.String,
  name: S.String,
  status: S.Literals(["queued", "running", "passed", "failed", "skipped", "cancelled", "neutral"]),
  summary: S.optional(S.String),
  duration: S.optional(S.String),
  detailsHref: S.optional(S.String),
});
export type Check = typeof Check.Type;
export const checkSummary = (checks: readonly Check[]): string =>
  checks.length
    ? (["failed", "running", "queued", "passed", "skipped", "cancelled", "neutral"] as const)
        .flatMap((status) => {
          const count = checks.filter((c) => c.status === status).length;
          return count ? [`${count} ${status}`] : [];
        })
        .join(", ")
    : "No checks";
export const CheckList = {
  view: <Message>(
    config: Readonly<{
      checks: readonly Check[];
      onRerun?: (check: Check) => Message;
      renderDetails?: (check: Check) => View.Content<Message> | undefined;
    }>,
    h: Html.H<Message>,
  ): View.Content<Message> =>
    h.section
      .class("fk-review__panel")
      .attr("aria-label", "Checks")
      .children(
        h.h3.children("Checks"),
        h.p
          .attr("role", "status")
          .attr("aria-live", "polite")
          .children(checkSummary(config.checks)),
        h.ul.children(
          ...config.checks.map((check) => {
            const details = config.renderDetails?.(check);
            return h.li
              .attr("data-check-status", check.status)
              .children(
                h.strong.children(check.name),
                h.span.children(` · ${check.status}`),
                check.duration ? h.span.children(` · ${check.duration}`) : null,
                check.summary ? h.p.children(check.summary) : null,
                check.detailsHref
                  ? h.a.attr("href", check.detailsHref).children("Check details")
                  : null,
                details ? h.details.children(h.summary.children("Show details"), details) : null,
                config.onRerun
                  ? h.button
                      .attr("type", "button")
                      .on("click", config.onRerun(check))
                      .attr("aria-label", `Re-run ${check.name}`)
                      .children("Re-run")
                  : null,
              );
          }),
        ),
      ),
};
export type MergeRequirement<Message> = Readonly<{
  id: string;
  label: string;
  outcome: "met" | "unmet" | "pending" | "bypassable";
  reason: string;
  action?: Readonly<{ label: string; message: Message }>;
  children?: readonly MergeRequirement<Message>[];
}>;
export type MergeStrategy = Readonly<{ id: string; label: string }>;
export const MergeReadiness = {
  view: <Message>(
    config: Readonly<{
      requirements: readonly MergeRequirement<Message>[];
      canMerge: boolean;
      onMerge: Message;
      strategies?: readonly MergeStrategy[];
      strategy?: string;
      onStrategyChange?: (strategy: string) => Message;
    }>,
    h: Html.H<Message>,
  ): View.Content<Message> => {
    const nodes = (
      requirements: readonly MergeRequirement<Message>[],
    ): readonly ExplanationNode[] =>
      requirements.map((r) => ({
        label: `${r.label} · ${r.outcome}`,
        detail: r.reason,
        outcome: r.outcome === "met" ? "passed" : r.outcome === "unmet" ? "failed" : "unknown",
        ...(r.children ? { children: nodes(r.children) } : {}),
      }));
    const actions = (
      requirements: readonly MergeRequirement<Message>[],
    ): readonly View.Content<Message>[] =>
      requirements.flatMap((r) => [
        ...(r.action
          ? [h.button.attr("type", "button").on("click", r.action.message).children(r.action.label)]
          : []),
        ...actions(r.children ?? []),
      ]);
    return h.section
      .class("fk-review__panel")
      .attr("aria-label", "Merge readiness")
      .children(
        h.h3.children("Merge readiness"),
        ExplanationTree.view({ label: "Merge requirements", nodes: nodes(config.requirements) }, h),
        ...actions(config.requirements),
        config.strategies?.length && config.onStrategyChange
          ? h.select
              .attr("aria-label", "Merge strategy")
              .value(config.strategy ?? "")
              .on("change", ({ value }) => config.onStrategyChange!(value))
              .children(
                ...config.strategies.map((strategy) =>
                  h.option.attr("value", strategy.id).children(strategy.label),
                ),
              )
          : null,
        h.button
          .attr("type", "button")
          .disabled(!config.canMerge)
          .on("click", config.onMerge)
          .children("Merge change request"),
      );
  },
};
export type ChangeRequestStatus = "draft" | "open" | "merged" | "closed";
export const ChangeRequestHeader = {
  view: <Message>(
    config: Readonly<{
      title: string;
      status: ChangeRequestStatus;
      author: Author;
      baseLabel: string;
      headLabel: string;
      actions?: readonly View.Content<Message>[];
    }>,
    h: Html.H<Message>,
  ): View.Content<Message> =>
    h.div.class("fk-review__header").children(
      AppHeader.view(
        {
          title: config.title,
          status: [
            Badge.view(
              { label: config.status, tone: config.status === "merged" ? "info" : "neutral" },
              h,
            ),
          ],
          ...(config.actions ? { actions: config.actions } : {}),
        },
        h,
      ),
      h.p.children(`${config.author.name} proposes ${config.headLabel} → ${config.baseLabel}`),
    ),
};
