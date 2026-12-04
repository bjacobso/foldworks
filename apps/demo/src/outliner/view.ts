import { Component, Mount, View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Mentions } from "@foldworks/text-intelligence";
import { ChevronsDownUp, ChevronsUpDown, Lock, Redo2, SquareCheck, Undo2 } from "@lucide/icons";
import { Button, Icon } from "@foldworks/ui";
import { History } from "@foldworks/history";
import {
  Outliner,
  find,
  shortcutHelp,
  walk,
  type Placeholder,
  type Row,
} from "@foldworks/outliner";

import { decorations, describeMark, type MarkInfo } from "./mentions";
import { Message } from "./message";
import type { Model } from "./model";
import { outlinePolicy } from "./policy";
import { QUOTED_ID } from "./sample";
import { checklistView } from "./summary";

const outlineMessage = (message: Outliner.Message): Message =>
  Message.GotOutlinerMessage({ message });

const mapHandler = <A, B>(handler: View.Handler<A, any>, f: (a: A) => B): View.Handler<B, any> =>
  typeof handler === "function"
    ? (payload: unknown) => {
        const result = (handler as (payload: unknown) => A | undefined)(payload);
        return result === undefined ? undefined : f(result);
      }
    : f(handler);

const mapOutlinerNode = (
  node: View.Node<Outliner.Message>,
  hostNodes: WeakSet<object>,
): View.Node<Message> => {
  if (hostNodes.has(node)) return node as unknown as View.Node<Message>;
  if (node._tag === "Child") {
    return {
      ...node,
      onEmit: (event: unknown) => {
        const result = node.onEmit(event);
        return result === undefined ? undefined : outlineMessage(result);
      },
    } as unknown as View.Node<Message>;
  }
  if (node._tag !== "Element") return node as unknown as View.Node<Message>;
  const handlers: Record<string, View.Handler<Message, any>> = {};
  for (const [event, handler] of Object.entries(node.handlers)) {
    handlers[event] = mapHandler(handler, outlineMessage);
  }
  const owned = node.owned?.map((layer) => {
    const layerHandlers: Record<string, View.Handler<Message, any>> = {};
    for (const [event, handler] of Object.entries(layer.handlers)) {
      layerHandlers[event] = mapHandler(handler, outlineMessage);
    }
    return { ...layer, handlers: layerHandlers };
  });
  return {
    ...node,
    handlers,
    mount:
      node.mount === undefined
        ? undefined
        : Mount.map(node.mount, (value): Message | Component.Noop =>
            Component.isNoop(value) ? Component.noop : outlineMessage(value as Outliner.Message),
          ),
    owned,
    children: node.children.map((child) => mapOutlinerNode(child, hostNodes)),
  };
};

const toolbar = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.div
    .class("outliner-demo__toolbar")
    .attr("role", "toolbar")
    .attr("aria-label", "Outline tools")
    .children(
      Button.view(
        {
          icon: Undo2,
          ariaLabel: "Undo",
          variant: "ghost",
          size: "icon",
          isDisabled: !History.canUndo(model.outline.history),
          onClick: outlineMessage(Outliner.Message.ClickedUndo()),
        },
        h,
      ),
      Button.view(
        {
          icon: Redo2,
          ariaLabel: "Redo",
          variant: "ghost",
          size: "icon",
          isDisabled: !History.canRedo(model.outline.history),
          onClick: outlineMessage(Outliner.Message.ClickedRedo()),
        },
        h,
      ),
      h.span.class("outliner-demo__divider").attr("aria-hidden", "true"),
      Button.view(
        {
          icon: ChevronsDownUp,
          label: "Collapse all",
          variant: "ghost",
          size: "sm",
          onClick: outlineMessage(Outliner.Message.SetAllCollapsed({ collapsed: true })),
        },
        h,
      ),
      Button.view(
        {
          icon: ChevronsUpDown,
          label: "Expand all",
          variant: "ghost",
          size: "sm",
          onClick: outlineMessage(Outliner.Message.SetAllCollapsed({ collapsed: false })),
        },
        h,
      ),
      h.div
        .class("outliner-demo__levels")
        .attr("role", "group")
        .attr("aria-label", "Show levels")
        .children(
          ...[1, 2, 3].map((level) =>
            h.button
              .class("outliner-demo__level")
              .attr("type", "button")
              .attr("title", `Show ${level} ${level === 1 ? "level" : "levels"}`)
              .attr("aria-label", `Show ${level} ${level === 1 ? "level" : "levels"}`)
              .on("click", outlineMessage(Outliner.Message.ExpandedToLevel({ level })))
              .children(String(level)),
          ),
        ),
      h.span.class("outliner-demo__spacer"),
      Button.view(
        {
          icon: SquareCheck,
          label: "Checkboxes",
          variant: model.showCheckboxes ? "secondary" : "ghost",
          size: "sm",
          onClick: Message.ToggledCheckboxes(),
        },
        h,
      ),
    );

/** The card for a mention or a tag. */
const markCard = (info: MarkInfo, h: Html.H<Message>): View.Content<Message> =>
  h.div
    .class("outliner-demo__card")
    .children(
      Mentions.descriptionView(info, h),
      h.span
        .class("outliner-demo__card-count")
        .children(info.count === 1 ? "On 1 item" : `On ${info.count} items`),
    );

/** Says why the quoted principles can't be edited, at the end of their first row. */
const quotedHint = (row: Row, h: Html.H<Message>): View.Content<Message> | null =>
  row.id !== QUOTED_ID
    ? null
    : h.span
        .class("outliner-demo__quoted")
        .attr("title", "Quoted word for word from Leave No Trace, so it can't be edited here")
        .children(Icon.view({ icon: Lock, size: 12 }, h), h.span.children("Quoted · read only"));

/** Lists that invite one more entry show a placeholder at their end. */
const OPEN_LISTS: Readonly<Record<string, Placeholder>> = {
  Chapters: { key: "chapter", label: "chapter" },
  "Open questions": { key: "question", label: "question" },
};

const mouseTips = (platform: Model["platform"]): ReadonlyArray<string> => {
  const option = platform === "mac" ? "⌥" : "Alt";
  const shift = platform === "mac" ? "⇧" : "Shift";
  return [
    "Drag a bullet to move it; slide left or right to change its level.",
    "Click a bullet to hoist that item. Use the path above to come back.",
    `${option}-click a triangle to open or close every level beneath it.`,
    `Drag across rows, or ${shift}-click, to select several.`,
    "Paste indented text or a Markdown list to add many items at once.",
    "Type @ to mention someone on the crew, or # to tag an item. Rest the pointer on one to see who or what it is.",
    "Fold the chapters or the volunteer day to see their progress. Click an entry there to mark it done.",
    "Done items are signed off, so nothing can be moved into one, and the quoted principles can't be edited. A refused drop shows a dashed red marker.",
  ];
};

const help = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.aside
    .class("outliner-demo__help")
    .attr("aria-label", "Outliner shortcuts")
    .children(
      h.h3.children("Keyboard shortcuts"),
      h.dl.children(
        ...shortcutHelp(model.platform).flatMap(({ keys, label }) => [
          h.dt.children(h.kbd.children(keys)),
          h.dd.children(label),
        ]),
      ),
      h.h3.children("Working with rows"),
      h.ul.children(...mouseTips(model.platform).map((tip) => h.li.children(tip))),
    );

export const view = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const all = walk(model.outline.items);
  const done = all.filter((node) => node.checked).length;
  const hostNodes = new WeakSet<object>();
  const markHost = (content: View.Content<Message>): View.Content<Outliner.Message> => {
    const node = View.toNode(content);
    hostNodes.add(node);
    return node as unknown as View.Content<Outliner.Message>;
  };

  const outlinerNode = mapOutlinerNode(
    View.toNode(
      Outliner.view(
        model.outline,
        {
          ...outlinePolicy(model.outline.items),
          label: "Field guide outline",
          showCheckboxes: model.showCheckboxes,
          decorations: decorations(model.outline.items),
          rowAccessory: (row: Row) => {
            const hint = quotedHint(row, h);
            return hint === null ? null : markHost(hint);
          },
          foldedView: (row: Row) => {
            const summary = checklistView(model.outline.items, row, h);
            return summary === null
              ? null
              : { label: summary.label, content: markHost(summary.content) };
          },
          placeholders: (parentId: string | null) => {
            const parent = parentId === null ? undefined : find(model.outline.items, parentId);
            const placeholder = parent === undefined ? undefined : OPEN_LISTS[parent.text];
            return placeholder === undefined ? [] : [placeholder];
          },
          hover: ({ text, offset, source }) => {
            const info = describeMark(model.outline.items, text, offset, source === "Keyboard");
            return info === undefined
              ? null
              : { from: info.from, to: info.to, content: markHost(markCard(info, h)) };
          },
        },
        h as unknown as Html.H<Outliner.Message>,
      ),
    ),
    hostNodes,
  );
  const keyedOutliner =
    outlinerNode._tag === "Element" && outlinerNode.elementKey === undefined
      ? { ...outlinerNode, elementKey: "outliner-demo-outline" }
      : outlinerNode;

  return h.div
    .class("outliner-demo")
    .attr("data-outliner-demo", "true")
    .children(
      h.div.class("outliner-demo__layout").children(
        h.section
          .class("outliner-demo__document")
          .attr("aria-label", "Field guide outline")
          .children(
            h.header
              .class("outliner-demo__header")
              .children(
                h.h1.class("outliner-demo__name").children("Field guide"),
                h.span.class("outliner-demo__stats").children(`${all.length} items · ${done} done`),
              ),
            toolbar(model, h),
            h.div.class("outliner-demo__page").children(keyedOutliner),
          ),
        help(model, h),
      ),
    );
};
