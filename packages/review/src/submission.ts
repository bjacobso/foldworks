import { Schema as S } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { Author } from "./data";

export const Verdict = S.Literals(["comment", "approve", "request-changes"]);
export type Verdict = typeof Verdict.Type;
export type ReviewSubmitConfig<Message> = Readonly<{
  summary: string;
  verdict: Verdict;
  pendingCount: number;
  allowedVerdicts: readonly Verdict[];
  onSummaryChange: (summary: string) => Message;
  onVerdictChange: (verdict: Verdict) => Message;
  onSubmit: Message;
  isSubmitting?: boolean;
}>;
export const ReviewSubmit = {
  view: <Message>(config: ReviewSubmitConfig<Message>, h: Html.H<Message>): View.Content<Message> =>
    h.form
      .class("fk-review__panel")
      .attr("aria-label", "Submit review")
      .on("submit", config.onSubmit)
      .children(
        h.h3.children("Submit review"),
        h.p.attr("role", "status").children(`${config.pendingCount} pending comments`),
        h.textarea
          .attr("aria-label", "Review summary")
          .value(config.summary)
          .on("input", ({ value }) => config.onSummaryChange(value)),
        h.div
          .attr("role", "group")
          .attr("aria-label", "Review verdict")
          .children(
            ...config.allowedVerdicts.map((verdict) =>
              h.button
                .attr("type", "button")
                .attr("aria-pressed", config.verdict === verdict ? "true" : "false")
                .disabled(config.isSubmitting === true)
                .on("click", config.onVerdictChange(verdict))
                .children(
                  verdict === "request-changes"
                    ? "Request changes"
                    : verdict === "approve"
                      ? "Approve"
                      : "Comment",
                ),
            ),
          ),
        h.button
          .attr("type", "submit")
          .disabled(
            config.isSubmitting === true || !config.allowedVerdicts.includes(config.verdict),
          )
          .children(config.isSubmitting ? "Submitting…" : "Submit review"),
      ),
};
export type Reviewer = Readonly<{
  author: Author;
  verdict?: Verdict;
  required?: boolean;
  ownedFileCount?: number;
}>;
export const ReviewerList = {
  view: <Message>(
    config: Readonly<{ reviewers: readonly Reviewer[]; label?: string }>,
    h: Html.H<Message>,
  ): View.Content<Message> =>
    h.section
      .class("fk-review__panel")
      .attr("aria-label", config.label ?? "Reviewers")
      .children(
        h.h3.children(config.label ?? "Reviewers"),
        h.ul.children(
          ...config.reviewers.map((reviewer) =>
            h.li
              .attr("data-verdict", reviewer.verdict ?? "requested")
              .children(
                h.strong.children(reviewer.author.name),
                h.span.children(` · ${reviewer.verdict ?? "requested"}`),
                reviewer.required ? h.span.children(" · required") : null,
                reviewer.ownedFileCount !== undefined
                  ? h.span.children(` · owner of ${reviewer.ownedFileCount} files`)
                  : null,
              ),
          ),
        ),
      ),
};
