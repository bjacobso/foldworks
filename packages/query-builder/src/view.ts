import { Brackets, GripVertical, ListFilter, Plus, Trash2 } from "@lucide/icons";
import { Option } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { applySx, Button, Icon, type StyleInput } from "@foldworks/ui";

import * as DragAndDrop from "./interaction";
import { ruleIdFromItemId, ruleItemId, ruleTargetId } from "./interaction";
import { Message } from "./message";
import type { Model } from "./model";
import {
  defaultValueForAttribute,
  findNode,
  operatorsForAttribute,
  type AttributeDefinition,
  type Configuration,
  type QueryGroup,
  type QueryNode,
  type QueryRule,
} from "./query";
import { styles } from "./styles";
import { issuesForNode, validate, type ValidationResult } from "./validation";

export type ViewInputs = Configuration &
  Readonly<{
    label?: string;
    showValidation?: boolean;
  }>;

const toInteractionMessage = (message: DragAndDrop.Message): Message =>
  Message.GotInteractionMessage({ message });

const ruleDropTarget = (
  model: Model,
  groupId: string,
  index: number,
  h: Html.H<Message>,
): View.Content<Message> => {
  const targetId = ruleTargetId({ groupId, index });
  const isDragging = DragAndDrop.isDragging(model.interaction);
  const isActive = Option.exists(
    DragAndDrop.maybeDropTarget(model.interaction),
    (target) => target.containerId === targetId,
  );
  return h.div
    .pipe(
      applySx(
        styles.dropTarget,
        isDragging && styles.dropTargetAvailable,
        isActive && styles.dropTargetActive,
      ),
      DragAndDrop.droppable(targetId, `Move condition to position ${String(index + 1)}`),
    )
    .attr("data-query-drop-target", targetId)
    .attr("data-query-drop-active", isActive ? "true" : "false");
};

const select = (
  value: string,
  label: string,
  options: ReadonlyArray<Readonly<{ value: string; label: string }>>,
  onChange: (value: string) => Message,
  h: Html.H<Message>,
  extraStyle?: StyleInput,
): View.Content<Message> =>
  h.select
    .pipe(applySx(styles.select, extraStyle))
    .value(value)
    .attr("aria-label", label)
    .on("change", ({ value: next }) => onChange(next))
    .children(
      ...options.map((option) =>
        h.option
          .attr("value", option.value)
          .attr("selected", option.value === value ? "" : undefined)
          .children(option.label),
      ),
    );

const combinatorControl = (group: QueryGroup, h: Html.H<Message>): View.Content<Message> =>
  h.div
    .pipe(applySx(styles.combinatorControl))
    .attr("role", "group")
    .attr("aria-label", "Condition matching")
    .children(
      ...(["All", "Any"] as const).map((combinator) =>
        h.button
          .pipe(
            applySx(
              styles.combinatorButton,
              group.combinator === combinator && styles.combinatorActive,
            ),
          )
          .attr("type", "button")
          .attr("aria-pressed", group.combinator === combinator ? "true" : "false")
          .on("click", Message.ChangedCombinator({ groupId: group.id, combinator }))
          .children(combinator),
      ),
    );

const valueControl = (
  rule: QueryRule,
  attribute: AttributeDefinition,
  isInvalid: boolean,
  h: Html.H<Message>,
): View.Content<Message> => {
  const operator = operatorsForAttribute(attribute).find(
    (candidate) => candidate.id === rule.operatorId,
  );
  if (operator?.requiresValue === false) {
    return h.span.pipe(applySx(styles.hiddenValue)).children("No value needed");
  }
  if (attribute.kind === "Boolean") {
    return select(
      rule.value,
      `${attribute.label} value`,
      [
        { value: "true", label: "True" },
        { value: "false", label: "False" },
      ],
      (value) => Message.ChangedValue({ ruleId: rule.id, value }),
      h,
    );
  }
  if (attribute.kind === "Select") {
    return select(
      rule.value,
      `${attribute.label} value`,
      attribute.options ?? [],
      (value) => Message.ChangedValue({ ruleId: rule.id, value }),
      h,
    );
  }
  return h.input
    .pipe(applySx(styles.value, isInvalid && styles.invalidValue))
    .attr(
      "type",
      attribute.kind === "Number" ? "number" : attribute.kind === "Date" ? "date" : "text",
    )
    .value(rule.value)
    .attr("placeholder", attribute.placeholder ?? "Enter a value")
    .attr("aria-label", `${attribute.label} value`)
    .attr("aria-invalid", isInvalid ? "true" : "false")
    .on("input", ({ value }) => Message.ChangedValue({ ruleId: rule.id, value }));
};

const ruleView = (
  model: Model,
  rule: QueryRule,
  groupId: string,
  index: number,
  configuration: Configuration,
  validation: ValidationResult,
  h: Html.H<Message>,
): View.Content<Message> => {
  const attribute =
    configuration.attributes.find((candidate) => candidate.id === rule.attributeId) ??
    configuration.attributes[0];
  const issues = issuesForNode(validation, rule.id);
  if (attribute === undefined) {
    return h.div.pipe(applySx(styles.rule, styles.ruleInvalid)).children(
      h.span
        .pipe(
          applySx(styles.dragHandle),
          DragAndDrop.draggable({
            model: model.interaction,
            toParentMessage: toInteractionMessage,
            itemId: ruleItemId(rule.id),
            containerId: ruleTargetId({ groupId, index }),
            index: 0,
          }),
        )
        .attr("aria-label", "Move condition")
        .children(Icon.view({ icon: GripVertical, size: 15 }, h)),
      h.p
        .pipe(applySx(styles.issue))
        .children(issues[0]?.message ?? "Configure an attribute to edit this rule."),
      Button.view(
        {
          icon: Trash2,
          ariaLabel: "Remove condition",
          variant: "ghost",
          size: "icon",
          sx: [styles.removeButton, styles.ruleRemoveButton],
          onClick: Message.RemovedNode({ nodeId: rule.id }),
        },
        h,
      ),
    );
  }
  const operators = operatorsForAttribute(attribute);
  const isDragged =
    ruleIdFromItemId(
      Option.getOrUndefined(DragAndDrop.maybeDraggedItemId(model.interaction)) ?? "",
    ) === rule.id;
  return h.div
    .key(rule.id)
    .pipe(
      applySx(
        styles.rule,
        styles.responsiveRule,
        issues.length > 0 && styles.ruleInvalid,
        isDragged && styles.draggingRule,
      ),
    )
    .attr("data-query-rule", rule.id)
    .children(
      h.span
        .pipe(
          applySx(styles.dragHandle),
          DragAndDrop.draggable({
            model: model.interaction,
            toParentMessage: toInteractionMessage,
            itemId: ruleItemId(rule.id),
            containerId: ruleTargetId({ groupId, index }),
            index: 0,
          }),
        )
        .attr("aria-label", `Move ${attribute.label} condition`)
        .children(Icon.view({ icon: GripVertical, size: 15 }, h)),
      select(
        attribute.id,
        "Attribute",
        configuration.attributes.map((candidate) => ({
          value: candidate.id,
          label: candidate.label,
        })),
        (attributeId) => {
          const next =
            configuration.attributes.find((candidate) => candidate.id === attributeId) ?? attribute;
          return Message.ChangedAttribute({
            ruleId: rule.id,
            attributeId: next.id,
            operatorId: operatorsForAttribute(next)[0]?.id ?? "equals",
            value: defaultValueForAttribute(next),
          });
        },
        h,
      ),
      select(
        rule.operatorId,
        "Operator",
        operators.map((operator) => ({ value: operator.id, label: operator.label })),
        (operatorId) => Message.ChangedOperator({ ruleId: rule.id, operatorId }),
        h,
      ),
      valueControl(rule, attribute, issues.length > 0, h),
      Button.view(
        {
          icon: Trash2,
          ariaLabel: `Remove ${attribute.label} condition`,
          variant: "ghost",
          size: "icon",
          sx: [styles.removeButton, styles.ruleRemoveButton],
          onClick: Message.RemovedNode({ nodeId: rule.id }),
        },
        h,
      ),
      ...(issues[0] === undefined
        ? []
        : [h.p.pipe(applySx(styles.issue)).children(issues[0].message)]),
    );
};

const groupView = (
  model: Model,
  group: QueryGroup,
  configuration: Configuration,
  validation: ValidationResult,
  depth: number,
  isRoot: boolean,
  h: Html.H<Message>,
): View.Content<Message> => {
  const firstAttribute = configuration.attributes[0];
  const groupIssues = issuesForNode(validation, group.id);
  return h.section
    .key(group.id)
    .pipe(applySx(styles.group, !isRoot && styles.nestedGroup))
    .attr("aria-label", isRoot ? "Query" : "Condition group")
    .attr("data-query-group", group.id)
    .children(
      h.div.pipe(applySx(styles.groupHeader)).children(
        h.div
          .pipe(applySx(styles.groupLead))
          .children(
            h.span
              .pipe(applySx(styles.groupIcon))
              .children(
                Icon.view({ icon: isRoot ? ListFilter : Brackets, size: 15, strokeWidth: 2.1 }, h),
              ),
            h.span.pipe(applySx(styles.groupLabel)).children(isRoot ? "Match" : "Nested group"),
            combinatorControl(group, h),
            h.span.pipe(applySx(styles.groupLabel)).children("of the following"),
          ),
        h.div.pipe(applySx(styles.groupActions)).children(
          ...(firstAttribute === undefined
            ? []
            : [
                Button.view(
                  {
                    icon: Plus,
                    label: "Condition",
                    variant: "outline",
                    size: "sm",
                    onClick: Message.AddedRule({
                      groupId: group.id,
                      attributeId: firstAttribute.id,
                      operatorId: operatorsForAttribute(firstAttribute)[0]?.id ?? "equals",
                      value: defaultValueForAttribute(firstAttribute),
                    }),
                  },
                  h,
                ),
              ]),
          ...(depth >= (configuration.maxDepth ?? 4)
            ? []
            : [
                Button.view(
                  {
                    icon: Plus,
                    label: "Group",
                    variant: "ghost",
                    size: "sm",
                    onClick: Message.AddedGroup({ groupId: group.id }),
                  },
                  h,
                ),
              ]),
          ...(isRoot
            ? []
            : [
                Button.view(
                  {
                    icon: Trash2,
                    ariaLabel: "Remove group",
                    variant: "ghost",
                    size: "icon",
                    sx: styles.removeButton,
                    onClick: Message.RemovedNode({ nodeId: group.id }),
                  },
                  h,
                ),
              ]),
        ),
      ),
      ...(isRoot ? [] : [h.span.attr("aria-hidden", "true").pipe(applySx(styles.nestedRail))]),
      h.div
        .pipe(applySx(styles.children))
        .children(
          ...group.children.flatMap((child, index) => [
            ruleDropTarget(model, group.id, index, h),
            child._tag === "Rule"
              ? ruleView(model, child, group.id, index, configuration, validation, h)
              : groupView(model, child, configuration, validation, depth + 1, false, h),
          ]),
          ruleDropTarget(model, group.id, group.children.length, h),
          ...(group.children.length === 0
            ? [
                h.div
                  .pipe(applySx(styles.empty))
                  .children(
                    firstAttribute === undefined
                      ? "Configure at least one attribute."
                      : "Add a condition or nested group.",
                  ),
              ]
            : []),
        ),
      ...(groupIssues[0] === undefined || group.children.length === 0
        ? []
        : [h.p.pipe(applySx(styles.issue)).children(groupIssues[0].message)]),
    );
};

const ghostView = (
  model: Model,
  configuration: Configuration,
  h: Html.H<Message>,
): View.Content<Message> | null =>
  Option.match(DragAndDrop.ghostStyle(model.interaction), {
    onNone: () => null,
    onSome: (ghostStyle) => {
      const itemId = Option.getOrUndefined(DragAndDrop.maybeDraggedItemId(model.interaction));
      const ruleId = itemId === undefined ? undefined : ruleIdFromItemId(itemId);
      const rule = ruleId === undefined ? undefined : findNode(model.query, ruleId);
      if (rule?._tag !== "Rule") return null;
      const attribute = configuration.attributes.find(
        (candidate) => candidate.id === rule.attributeId,
      );
      const operator =
        attribute === undefined
          ? undefined
          : operatorsForAttribute(attribute).find((candidate) => candidate.id === rule.operatorId);
      return h.div
        .style(ghostStyle)
        .pipe(applySx(styles.ghostPosition))
        .attr("aria-hidden", "true")
        .attr("data-query-drag-ghost", "true")
        .children(
          h.div
            .pipe(applySx(styles.ghost))
            .children(
              Icon.view({ icon: GripVertical, size: 15 }, h),
              h.span
                .pipe(applySx(styles.ghostAttribute))
                .children(attribute?.label ?? rule.attributeId),
              h.span
                .pipe(applySx(styles.ghostOperator))
                .children(operator?.label ?? rule.operatorId),
              ...(operator?.requiresValue === false
                ? []
                : [h.span.pipe(applySx(styles.ghostValue)).children(rule.value || "No value")]),
            ),
        );
    },
  });

export const view = (
  model: Model,
  inputs: ViewInputs,
  h: Html.H<Message>,
): View.Content<Message> => {
  const validation = validate(model.query, inputs);
  const ghost = ghostView(model, inputs, h);
  return h.div
    .pipe(applySx(styles.editor))
    .attr("aria-label", inputs.label ?? "Query builder")
    .attr("data-query-builder", model.id)
    .children(
      groupView(model, model.query, inputs, validation, 0, true, h),
      ...(inputs.showValidation === false
        ? []
        : [
            h.div
              .pipe(
                applySx(
                  styles.summary,
                  validation.isValid ? styles.summaryValid : styles.summaryInvalid,
                ),
              )
              .children(
                h.span.pipe(applySx(validation.isValid ? styles.validDot : styles.invalidDot)),
                validation.isValid
                  ? "Query is valid"
                  : `${validation.issues.length} ${validation.issues.length === 1 ? "issue" : "issues"} to resolve`,
              ),
          ]),
      ...(ghost === null ? [] : [ghost]),
    );
};

const displayValue = (rule: QueryRule, attribute: AttributeDefinition): string => {
  if (attribute.kind === "Boolean") return rule.value === "true" ? "true" : "false";
  if (attribute.kind === "Select") {
    return attribute.options?.find((option) => option.value === rule.value)?.label ?? rule.value;
  }
  return rule.value;
};

const readonlyNode = <M>(
  node: QueryNode,
  configuration: Configuration,
  nested: boolean,
  h: Html.H<M>,
): View.Content<M> => {
  if (node._tag === "Rule") {
    const attribute = configuration.attributes.find(
      (candidate) => candidate.id === node.attributeId,
    );
    const operator =
      attribute === undefined
        ? undefined
        : operatorsForAttribute(attribute).find((candidate) => candidate.id === node.operatorId);
    return h.span
      .pipe(applySx(styles.readonlyRule))
      .children(
        h.span
          .pipe(applySx(styles.readonlyAttribute))
          .children(attribute?.label ?? node.attributeId),
        h.span.pipe(applySx(styles.readonlyOperator)).children(operator?.label ?? node.operatorId),
        ...(operator?.requiresValue === false
          ? []
          : [
              h.span
                .pipe(applySx(styles.readonlyValue))
                .children(attribute === undefined ? node.value : displayValue(node, attribute)),
            ]),
      );
  }
  const conjunction = node.combinator === "All" ? "and" : "or";
  const children = node.children.flatMap((child, index) => [
    ...(index === 0 ? [] : [h.span.pipe(applySx(styles.readonlyCombinator)).children(conjunction)]),
    readonlyNode(child, configuration, true, h),
  ]);
  return h.span
    .pipe(applySx(styles.readonlyGroup, nested && styles.readonlyNested))
    .children(...children);
};

export const readOnlyView = <M>(
  config: Readonly<{
    query: QueryGroup;
    attributes: ReadonlyArray<AttributeDefinition>;
    label?: string;
  }>,
  h: Html.H<M>,
): View.Content<M> =>
  h.div
    .key(JSON.stringify(config.query))
    .pipe(applySx(styles.readonly))
    .attr("aria-label", config.label ?? "Query summary")
    .attr("data-query-readonly", "true")
    .children(
      ...(config.query.children.length === 0
        ? [h.span.pipe(applySx(styles.readonlyOperator)).children("No conditions")]
        : [readonlyNode(config.query, { attributes: config.attributes }, false, h)]),
    );
