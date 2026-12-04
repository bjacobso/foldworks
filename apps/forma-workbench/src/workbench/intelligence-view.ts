import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { hoverFact } from "./adapter.js";
import { preview } from "./values.js";

/** Outline and source popups render exactly the same language facts. */
export const hoverContent = <Message>(
  fact: NonNullable<ReturnType<typeof hoverFact>>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .class("wb__hover")
    .children(
      h.strong.children(fact.title),
      h.p.children(fact.type ?? fact.kind),
      ...(fact.observed?.value == null ? [] : [h.code.children(preview(fact.observed.value))]),
      ...(fact.requirements.length === 0
        ? []
        : [h.p.children(`Requires: ${fact.requirements.join(", ")}`)]),
      ...(fact.doc === undefined ? [] : [h.p.children(fact.doc)]),
      ...(fact.definition === undefined
        ? []
        : [
            h.p.children(
              `Defined in ${fact.definition.sourceId} · ${fact.references.length} references`,
            ),
          ]),
    );
