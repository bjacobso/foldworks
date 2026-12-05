// A folded checklist shows how far along it is instead of nothing: a bar of
// done against total, and each entry as a chip that marks it done or not.

import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { find, type Items, type Row } from "@foldworks/outliner";

import { marksOf } from "./mentions";
import { Message } from "./message";

/** Lists that read as checklists, and what their entries are called. */
const CHECKLISTS: Readonly<Record<string, string>> = {
  Chapters: "chapters",
  "Volunteer day, April 12": "tasks",
};

/** An entry's text without its tags, to keep chips short. */
const plain = (text: string): string =>
  marksOf(text)
    .filter((mark) => mark.kind === "tag")
    .reduceRight((rest, mark) => rest.slice(0, mark.from) + rest.slice(mark.to), text)
    .replace(/\s+/g, " ")
    .trim() || "untitled";

/** A progress summary for a folded checklist, or nothing for other rows. */
export const checklistView = (
  items: Items,
  row: Row,
  h: Html.H<Message>,
): Readonly<{ label: string; content: View.Content<Message> }> | null => {
  const noun = CHECKLISTS[row.text];
  const entries = noun === undefined ? undefined : find(items, row.id)?.children;
  if (noun === undefined || entries === undefined || entries.length === 0) return null;
  const done = entries.filter((entry) => entry.checked).length;
  const summary = `${done} of ${entries.length} ${noun} done`;
  return {
    label: `${row.text}: ${summary}`,
    content: h.div.class("outliner-demo__summary").children(
      h.div.class("outliner-demo__progress").children(
        h.span
          .class("outliner-demo__bar")
          .attr("aria-hidden", "true")
          .children(
            h.span
              .class("outliner-demo__bar-fill")
              .style({ width: `${(done / entries.length) * 100}%` }),
          ),
        h.span.class("outliner-demo__progress-text").children(summary),
      ),
      h.div.class("outliner-demo__chips").children(
        ...entries.map((entry) =>
          h.button
            .class("outliner-demo__chip")
            .attr("type", "button")
            .attr("aria-pressed", entry.checked ? "true" : "false")
            .attr("title", entry.checked ? "Mark not done" : "Mark done")
            .attr("data-done", String(entry.checked))
            .on("click", Message.ToggledDone({ id: entry.id }))
            .children(plain(entry.text)),
        ),
      ),
    ),
  };
};
