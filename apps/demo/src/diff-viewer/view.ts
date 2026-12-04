import {
  Check,
  ChevronRight,
  CircleCheck,
  GitPullRequest,
  MessageSquare,
  SplitSquareHorizontal,
  Rows3,
} from "@lucide/icons";
import {
  DiffViewer,
  diffTotals,
  selectionLabel,
  type DiffFile,
  type DiffSelectionRange,
  type DiffThreadMarker,
} from "@foldworks/diff-viewer";
import { Button, Icon } from "@foldworks/ui";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { reviewFiles } from "./fixture";
import { Message } from "./message";
import type { Model, ReviewComment } from "./model";

const statusLabel = (file: DiffFile): string =>
  file.status === "added"
    ? "Added"
    : file.status === "deleted"
      ? "Deleted"
      : file.status === "renamed"
        ? "Renamed"
        : "Modified";

const fileItem = (model: Model, file: DiffFile, h: Html.H<Message>): View.Content<Message> => {
  const viewed = model.viewedPaths.includes(file.path);
  const commentCount = model.comments.filter(
    (comment) => comment.path === file.path && !comment.resolved,
  ).length;
  return h.button
    .attr("type", "button")
    .class("review-demo__file")
    .attr("data-active", model.activePath === file.path ? "true" : "false")
    .on("click", Message.SelectedFile({ path: file.path }))
    .attr(
      "aria-label",
      `${file.path}, ${statusLabel(file)}, ${file.additions} additions, ${file.deletions} deletions${viewed ? ", viewed" : ""}`,
    )
    .children(
      h.span
        .class("review-demo__file-state")
        .attr("data-status", file.status)
        .children(
          viewed
            ? Icon.view({ icon: Check, size: 12, strokeWidth: 2.6 }, h)
            : statusLabel(file).slice(0, 1),
        ),
      h.span
        .class("review-demo__file-copy")
        .children(
          h.strong(file.path.split("/").pop() ?? file.path),
          h.span(
            file.path.includes("/")
              ? file.path.slice(0, file.path.lastIndexOf("/"))
              : "Repository root",
          ),
        ),
      h.span
        .class("review-demo__file-stats")
        .children(
          h.span.class("review-demo__plus").children(`+${file.additions}`),
          h.span.class("review-demo__minus").children(`−${file.deletions}`),
          ...(commentCount === 0
            ? []
            : [h.span.class("review-demo__comment-count").children(String(commentCount))]),
        ),
    );
};

const navigation = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const totals = diffTotals(reviewFiles);
  return h.aside
    .class("review-demo__navigation")
    .attr("aria-label", "Changed files")
    .children(
      h.div
        .class("review-demo__nav-heading")
        .children(
          h.div(h.strong("Files changed"), h.span(`${reviewFiles.length}`)),
          h.p(`${totals.additions} additions and ${totals.deletions} deletions`),
        ),
      h.div
        .class("review-demo__progress-track")
        .attr("aria-label", `${model.viewedPaths.length} of ${reviewFiles.length} files viewed`)
        .children(
          h.span.style({ width: `${(model.viewedPaths.length / reviewFiles.length) * 100}%` }),
        ),
      h.div
        .class("review-demo__file-list")
        .children(...reviewFiles.map((file) => fileItem(model, file, h))),
      h.div
        .class("review-demo__nav-footer")
        .children(
          h.span(`${model.viewedPaths.length} of ${reviewFiles.length} viewed`),
          h.span("⌘⇧Enter to submit"),
        ),
    );
};

const modeControl = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.div
    .class("review-demo__mode")
    .attr("role", "group")
    .attr("aria-label", "Diff layout")
    .children(
      h.button
        .attr("type", "button")
        .attr("data-active", model.mode === "Split" ? "true" : "false")
        .on("click", Message.ChangedMode({ mode: "Split" }))
        .attr("aria-label", "Side-by-side diff")
        .children(Icon.view({ icon: SplitSquareHorizontal, size: 14 }, h), "Split"),
      h.button
        .attr("type", "button")
        .attr("data-active", model.mode === "Unified" ? "true" : "false")
        .on("click", Message.ChangedMode({ mode: "Unified" }))
        .attr("aria-label", "Unified diff")
        .children(Icon.view({ icon: Rows3, size: 14 }, h), "Unified"),
    );

const thread = (comment: ReviewComment, h: Html.H<Message>): View.Content<Message> =>
  h.article
    .class("review-demo__thread")
    .attr("data-resolved", comment.resolved ? "true" : "false")
    .children(
      h.div.class("review-demo__thread-heading").children(
        h.span.class("review-demo__avatar").children(
          comment.author === "You"
            ? "YO"
            : comment.author
                .split(" ")
                .map((part) => part[0])
                .join(""),
        ),
        h.div(h.strong(comment.author), h.span(selectionLabel(comment))),
        h.span.class("review-demo__thread-status").children(comment.resolved ? "Resolved" : "Open"),
      ),
      h.p(comment.body),
      h.button
        .attr("type", "button")
        .class("review-demo__resolve")
        .on("click", Message.ToggledResolved({ id: comment.id }))
        .children(comment.resolved ? "Reopen thread" : "Resolve thread"),
    );

const composer = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  if (model.selectionPath === "" || model.selectionStartLine < 1) {
    return h.div
      .class("review-demo__comment-empty")
      .children(
        Icon.view({ icon: MessageSquare, size: 18 }, h),
        h.strong("Comment on a line"),
        h.p("Click a line for one comment, or drag across line numbers to select a range."),
      );
  }
  return h.form
    .class("review-demo__composer")
    .on("submit", Message.SubmittedComment())
    .children(
      h.div.class("review-demo__composer-heading").children(
        h.strong(
          selectionLabel({
            path: model.selectionPath,
            side: model.selectionSide,
            startLine: model.selectionStartLine,
            endLine: model.selectionEndLine,
          }),
        ),
        h.span(model.selectionPath.split("/").pop() ?? model.selectionPath),
      ),
      h.textarea
        .attr("aria-label", "Review comment")
        .attr("placeholder", "Leave a clear, actionable comment…")
        .value(model.draft)
        .on("input", ({ value }) => Message.ChangedDraft({ value })),
      h.div.class("review-demo__composer-actions").children(
        Button.view(
          {
            label: "Cancel",
            size: "xs",
            variant: "ghost",
            onClick: Message.CancelledComment(),
          },
          h,
        ),
        Button.view(
          {
            label: "Add comment",
            size: "xs",
            onClick: Message.SubmittedComment(),
            isDisabled: model.draft.trim() === "",
          },
          h,
        ),
      ),
    );
};

const inspector = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const activeComments = model.comments.filter((comment) => comment.path === model.activePath);
  const openCount = model.comments.filter((comment) => !comment.resolved).length;
  return h.aside
    .class("review-demo__inspector")
    .attr("aria-label", "Review details")
    .children(
      h.section
        .class("review-demo__summary")
        .children(
          h.div
            .class("review-demo__summary-heading")
            .children(
              Icon.view({ icon: GitPullRequest, size: 17 }, h),
              h.div(h.strong("Review summary"), h.span("PR #148 · ready for review")),
            ),
          h.p("Adds line-anchored review comments and scopes Git reads for larger change sets."),
          h.div
            .class("review-demo__checks")
            .children(
              h.span(Icon.view({ icon: CircleCheck, size: 14 }, h), "3 checks passed"),
              h.span(`${openCount} open ${openCount === 1 ? "thread" : "threads"}`),
            ),
        ),
      h.section
        .class("review-demo__comment-section")
        .children(
          h.div
            .class("review-demo__section-heading")
            .children(h.strong("Comments"), h.span(String(activeComments.length))),
          composer(model, h),
          ...activeComments.map((comment) => thread(comment, h)),
        ),
    );
};

const diffReviewView = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const activeFile = reviewFiles.find((file) => file.path === model.activePath) ?? reviewFiles[0];
  if (activeFile === undefined)
    return h.div.class("review-demo").children("No diff fixture loaded.");
  const selectedRange: DiffSelectionRange | undefined =
    model.selectionPath === ""
      ? undefined
      : {
          path: model.selectionPath,
          side: model.selectionSide,
          startLine: model.selectionStartLine,
          endLine: model.selectionEndLine,
        };
  const markers: DiffThreadMarker[] = model.comments.map((comment) => ({
    path: comment.path,
    side: comment.side,
    startLine: comment.startLine,
    endLine: comment.endLine,
    count: 1,
    resolved: comment.resolved,
  }));
  const activeIndex = reviewFiles.findIndex((file) => file.path === activeFile.path);

  return h.div
    .class("review-demo")
    .attr("data-diff-review-demo", "true")
    .children(
      h.header
        .class("review-demo__topbar")
        .children(
          h.div
            .class("review-demo__crumbs")
            .children(
              h.span("foldworks"),
              Icon.view({ icon: ChevronRight, size: 12 }, h),
              h.span("feature/inline-reviews"),
              Icon.view({ icon: ChevronRight, size: 12 }, h),
              h.strong("Add inline code review comments"),
            ),
          h.div
            .class("review-demo__topbar-actions")
            .children(
              h.span
                .class("review-demo__position")
                .children(`${activeIndex + 1} / ${reviewFiles.length}`),
              modeControl(model, h),
            ),
        ),
      h.div.class("review-demo__workspace").children(
        navigation(model, h),
        h.main.class("review-demo__canvas").children(
          h.div.class("review-demo__diff-scroll").children(
            DiffViewer.view(
              {
                file: activeFile,
                mode: model.mode,
                ...(selectedRange === undefined ? {} : { selectedRange }),
                threads: markers,
                reviewed: model.viewedPaths.includes(activeFile.path),
                onSelectLine: (selection) => Message.SelectedLine(selection),
                onStartSelection: (selection) => Message.StartedSelection(selection),
                onExtendSelection: (selection, method) =>
                  Message.ExtendedSelection({ ...selection, method }),
                onEndSelection: () => Message.EndedSelection(),
                onCancelSelection: () => Message.CancelledComment(),
                onReviewedChange: (viewed) =>
                  Message.ToggledViewed({ path: activeFile.path, viewed }),
              },
              h,
            ),
          ),
        ),
        inspector(model, h),
      ),
    );
};

export const view = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  diffReviewView(model, h);
