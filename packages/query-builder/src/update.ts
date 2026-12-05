import * as DragAndDrop from "./interaction";
import { applyNodeReorder } from "./interaction";
import { Message } from "./message";
import type { Model } from "./model";
import { nextAvailableId } from "./model";
import { appendNode, findNode, mapNode, removeNode } from "./query";

export type UpdateReturn = Readonly<{ model: Model }>;

const updateInteraction = (model: Model, interactionMessage: DragAndDrop.Message): UpdateReturn => {
  const result = DragAndDrop.update(model.interaction, interactionMessage);
  const next: Model = { ...model, interaction: result.model };
  if (result.outMessage === undefined) return { model: next };
  return DragAndDrop.OutMessage.match(result.outMessage, {
    Cancelled: (): UpdateReturn => ({ model: next }),
    Reordered: (reordered): UpdateReturn => {
      const query = applyNodeReorder({
        query: next.query,
        reordered: DragAndDrop.OutMessage.Reordered(reordered),
      });
      return query === undefined || query === next.query
        ? { model: next }
        : { model: { ...next, query } };
    },
  });
};

export const update = (model: Model, message: Message): UpdateReturn =>
  Message.match(message, {
    GotInteractionMessage: ({ message: interactionMessage }): UpdateReturn =>
      updateInteraction(model, interactionMessage),
    CompletedGhostPortal: (): UpdateReturn => ({ model }),
    AddedRule: ({ groupId, attributeId, operatorId, value }): UpdateReturn => {
      const id = `rule-${model.nextId}`;
      const query = appendNode(model.query, groupId, {
        _tag: "Rule",
        id,
        attributeId,
        operatorId,
        value,
      });
      return query === undefined
        ? { model }
        : { model: { ...model, query, nextId: nextAvailableId(query, model.nextId + 1) } };
    },
    AddedGroup: ({ groupId }): UpdateReturn => {
      const id = `group-${model.nextId}`;
      const query = appendNode(model.query, groupId, {
        _tag: "Group",
        id,
        combinator: "All",
        children: [],
      });
      return query === undefined
        ? { model }
        : { model: { ...model, query, nextId: nextAvailableId(query, model.nextId + 1) } };
    },
    RemovedNode: ({ nodeId }): UpdateReturn => {
      const query = removeNode(model.query, nodeId);
      return query === undefined ? { model } : { model: { ...model, query } };
    },
    ChangedCombinator: ({ groupId, combinator }): UpdateReturn => {
      const node = findNode(model.query, groupId);
      return node?._tag !== "Group"
        ? { model }
        : {
            model: {
              ...model,
              query: mapNode(model.query, groupId, (candidate) =>
                candidate._tag === "Group" ? { ...candidate, combinator } : candidate,
              ),
            },
          };
    },
    ChangedAttribute: ({ ruleId, attributeId, operatorId, value }): UpdateReturn => {
      const node = findNode(model.query, ruleId);
      return node?._tag !== "Rule"
        ? { model }
        : {
            model: {
              ...model,
              query: mapNode(model.query, ruleId, (candidate) =>
                candidate._tag === "Rule"
                  ? { ...candidate, attributeId, operatorId, value }
                  : candidate,
              ),
            },
          };
    },
    ChangedOperator: ({ ruleId, operatorId }): UpdateReturn => {
      const node = findNode(model.query, ruleId);
      return node?._tag !== "Rule"
        ? { model }
        : {
            model: {
              ...model,
              query: mapNode(model.query, ruleId, (candidate) =>
                candidate._tag === "Rule" ? { ...candidate, operatorId } : candidate,
              ),
            },
          };
    },
    ChangedValue: ({ ruleId, value }): UpdateReturn => {
      const node = findNode(model.query, ruleId);
      return node?._tag !== "Rule"
        ? { model }
        : {
            model: {
              ...model,
              query: mapNode(model.query, ruleId, (candidate) =>
                candidate._tag === "Rule" ? { ...candidate, value } : candidate,
              ),
            },
          };
    },
  });
