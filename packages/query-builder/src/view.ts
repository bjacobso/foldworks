import { ChevronDown, GripVertical, Plus, Trash2 } from "@lucide/icons";
import * as stylex from "@stylexjs/stylex";
import { Effect, Option, Queue, Stream } from "effect";
import { Mount, type View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { applySx, Button, Icon, type StyleInput } from "@foldworks/ui";

import * as DragAndDrop from "./interaction";
import { groupItemId, nodeIdFromItemId, ruleItemId, ruleTargetId } from "./interaction";
import { Message } from "./message";
import type { Model } from "./model";
import {
  defaultValueForAttribute,
  findNode,
  groupHeight,
  operatorsForAttribute,
  type AttributeDefinition,
  type Combinator,
  type Configuration,
  type QueryGroup,
  type QueryNode,
  type QueryRule,
} from "./query";
import { styles } from "./styles";
import {
  DEFAULT_SUMMARY_PREFIX,
  combinatorDescription,
  combinatorLabel,
  displayValue,
  summarizeQuery,
} from "./summary";
import { issuesForNode, validate, type ValidationResult } from "./validation";

export type ViewInputs = Configuration &
  Readonly<{
    label?: string;
    showValidation?: boolean;
    /** Renders the plain-language description below the editor. Defaults to true. */
    showSummary?: boolean;
    /** Leads the plain-language description, for example "This policy applies when". */
    summaryPrefix?: string;
  }>;

const toInteractionMessage = (message: DragAndDrop.Message): Message =>
  Message.GotInteractionMessage({ message });

const draggedNode = (model: Model): QueryNode | undefined => {
  const itemId = Option.getOrUndefined(DragAndDrop.maybeDraggedItemId(model.interaction));
  const nodeId = itemId === undefined ? undefined : nodeIdFromItemId(itemId);
  return nodeId === undefined ? undefined : findNode(model.query, nodeId);
};

const ruleDropTarget = (
  model: Model,
  groupId: string,
  index: number,
  isAllowed: boolean,
  h: Html.H<Message>,
): View.Content<Message> => {
  const targetId = ruleTargetId({ groupId, index });
  if (!isAllowed) {
    return h.div.pipe(applySx(styles.dropTarget)).attr("data-query-drop-disabled", targetId);
  }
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
  h.span.pipe(applySx(styles.combinatorControl)).children(
    h.select
      .pipe(applySx(styles.combinatorSelect))
      .value(group.combinator)
      .attr("aria-label", "Condition matching")
      .on("change", ({ value: combinator }) =>
        Message.ChangedCombinator({
          groupId: group.id,
          combinator: combinator === "Any" ? "Any" : "All",
        }),
      )
      .children(
        ...(["All", "Any"] as const satisfies ReadonlyArray<Combinator>).map((combinator) =>
          h.option
            .attr("value", combinator)
            .attr("selected", group.combinator === combinator ? "" : undefined)
            .children(combinatorLabel(combinator)),
        ),
      ),
    h.span
      .attr("aria-hidden", "true")
      .pipe(applySx(styles.combinatorChevron))
      .children(Icon.view({ icon: ChevronDown, size: 12, strokeWidth: 2.2 }, h)),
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
      styles.valueSlot,
    );
  }
  if (attribute.kind === "Select") {
    return select(
      rule.value,
      `${attribute.label} value`,
      attribute.options ?? [],
      (value) => Message.ChangedValue({ ruleId: rule.id, value }),
      h,
      styles.valueSlot,
    );
  }
  return h.input
    .pipe(applySx(styles.value, styles.valueSlot, isInvalid && styles.invalidValue))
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

const dragHandle = (
  model: Model,
  node: QueryNode,
  groupId: string,
  index: number,
  label: string,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.span
    .pipe(
      applySx(styles.dragHandle, node._tag === "Group" && styles.groupDragHandle),
      DragAndDrop.draggable({
        model: model.interaction,
        toParentMessage: toInteractionMessage,
        itemId: node._tag === "Rule" ? ruleItemId(node.id) : groupItemId(node.id),
        containerId: ruleTargetId({ groupId, index }),
        index: 0,
      }),
    )
    .attr("aria-label", label)
    .children(Icon.view({ icon: GripVertical, size: 14 }, h));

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
    return h.div.pipe(applySx(styles.rule, stylex.defaultMarker())).children(
      dragHandle(model, rule, groupId, index, "Move condition", h),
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
  return h.div
    .key(rule.id)
    .pipe(
      applySx(
        styles.rule,
        stylex.defaultMarker(),
        draggedNode(model)?.id === rule.id && styles.draggingRule,
      ),
    )
    .attr("data-query-rule", rule.id)
    .children(
      dragHandle(model, rule, groupId, index, `Move ${attribute.label} condition`, h),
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

type GroupPlacement = Readonly<{
  parentId: string;
  index: number;
}>;

const groupView = (
  model: Model,
  group: QueryGroup,
  configuration: Configuration,
  validation: ValidationResult,
  depth: number,
  placement: GroupPlacement | undefined,
  isInsideDragged: boolean,
  h: Html.H<Message>,
): View.Content<Message> => {
  const firstAttribute = configuration.attributes[0];
  const groupIssues = issuesForNode(validation, group.id);
  const maxDepth = configuration.maxDepth ?? 4;
  const dragged = draggedNode(model);
  const isDragged = dragged?.id === group.id;
  const containsDragged = isInsideDragged || isDragged;
  // A dragged group cannot land inside itself or push its descendants past maxDepth.
  const acceptsDrop =
    dragged === undefined || (!containsDragged && depth + groupHeight(dragged) <= maxDepth);
  const label = `${combinatorLabel(group.combinator)} group`;
  return h.section
    .key(group.id)
    .pipe(
      applySx(
        styles.group,
        placement !== undefined && styles.nestedGroup,
        isDragged && styles.draggingRule,
      ),
    )
    .attr("aria-label", placement === undefined ? "Query" : "Condition group")
    .attr("data-query-group", group.id)
    .children(
      h.div.pipe(applySx(styles.groupHeader)).children(
        ...(placement === undefined
          ? []
          : [dragHandle(model, group, placement.parentId, placement.index, `Move ${label}`, h)]),
        combinatorControl(group, h),
        h.span
          .pipe(applySx(styles.groupDescription))
          .children(combinatorDescription(group.combinator)),
        ...(placement === undefined
          ? []
          : [
              Button.view(
                {
                  icon: Trash2,
                  ariaLabel: `Remove ${label}`,
                  variant: "ghost",
                  size: "icon",
                  sx: [styles.removeButton, styles.groupRemoveButton],
                  onClick: Message.RemovedNode({ nodeId: group.id }),
                },
                h,
              ),
            ]),
      ),
      h.div
        .pipe(applySx(styles.children))
        .children(
          ...group.children.flatMap((child, index) => [
            ruleDropTarget(model, group.id, index, acceptsDrop, h),
            child._tag === "Rule"
              ? ruleView(model, child, group.id, index, configuration, validation, h)
              : groupView(
                  model,
                  child,
                  configuration,
                  validation,
                  depth + 1,
                  { parentId: group.id, index },
                  containsDragged,
                  h,
                ),
          ]),
          ruleDropTarget(model, group.id, group.children.length, acceptsDrop, h),
          ...(group.children.length === 0
            ? [
                h.div
                  .pipe(applySx(styles.empty))
                  .children(
                    firstAttribute === undefined
                      ? "Configure at least one attribute."
                      : "No conditions yet.",
                  ),
              ]
            : []),
        ),
      ...(groupIssues[0] === undefined || group.children.length === 0
        ? []
        : [h.p.pipe(applySx(styles.issue)).children(groupIssues[0].message)]),
      h.div.pipe(applySx(styles.groupActions)).children(
        ...(firstAttribute === undefined
          ? []
          : [
              Button.view(
                {
                  icon: Plus,
                  label: "Add condition",
                  variant: "ghost",
                  size: "sm",
                  sx: styles.addButton,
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
        ...(depth >= maxDepth
          ? []
          : [
              Button.view(
                {
                  icon: Plus,
                  label: "Add group",
                  variant: "ghost",
                  size: "sm",
                  sx: styles.addButton,
                  onClick: Message.AddedGroup({ groupId: group.id }),
                },
                h,
              ),
            ]),
      ),
    );
};

const countRules = (group: QueryGroup): number =>
  group.children.reduce(
    (count, child) => count + (child._tag === "Rule" ? 1 : countRules(child)),
    0,
  );

const ghostContent = (
  node: QueryNode,
  configuration: Configuration,
  h: Html.H<Message>,
): ReadonlyArray<View.Content<Message>> => {
  if (node._tag === "Group") {
    const rules = countRules(node);
    return [
      h.span.pipe(applySx(styles.ghostCombinator)).children(combinatorLabel(node.combinator)),
      h.span.pipe(applySx(styles.ghostOperator)).children(combinatorDescription(node.combinator)),
      h.span
        .pipe(applySx(styles.ghostValue))
        .children(`${rules} ${rules === 1 ? "condition" : "conditions"}`),
    ];
  }
  const attribute = configuration.attributes.find((candidate) => candidate.id === node.attributeId);
  const operator =
    attribute === undefined
      ? undefined
      : operatorsForAttribute(attribute).find((candidate) => candidate.id === node.operatorId);
  return [
    h.span.pipe(applySx(styles.ghostAttribute)).children(attribute?.label ?? node.attributeId),
    h.span.pipe(applySx(styles.ghostOperator)).children(operator?.label ?? node.operatorId),
    ...(operator?.requiresValue === false
      ? []
      : [h.span.pipe(applySx(styles.ghostValue)).children(node.value || "No value")]),
  ];
};

const portalElementToRoot = (element: HTMLElement): (() => void) => {
  const root = element.getRootNode();
  const target = root instanceof ShadowRoot ? root : (element.ownerDocument?.body ?? document.body);
  if (target === null || element.parentNode === target) return () => {};
  const placeholder = element.ownerDocument.createComment("query-builder-ghost-portal");
  const parent = element.parentNode;
  if (parent !== null) {
    parent.insertBefore(placeholder, element);
  }
  target.appendChild(element);
  return () => {
    if (placeholder.parentNode !== null) {
      placeholder.parentNode.insertBefore(element, placeholder);
      placeholder.remove();
    } else if (element.parentNode === target) {
      element.remove();
    }
  };
};

// Fixed coordinates from DragAndDrop are viewport-relative. A transformed
// editor ancestor changes the containing block for fixed descendants, so
// render the preview in the containing document's overlay root.
const PortalGhost = Mount.makeStream("QueryBuilderGhostPortal", {}, (element: HTMLElement) =>
  Stream.callback<Message>((queue) =>
    Effect.gen(function* () {
      yield* Effect.acquireRelease(
        Effect.sync(() => portalElementToRoot(element)),
        (cleanup) => Effect.sync(cleanup),
      );
      Queue.offerUnsafe(queue, Message.CompletedGhostPortal());
      return yield* Effect.never;
    }),
  ),
);

const ghostView = (
  model: Model,
  configuration: Configuration,
  h: Html.H<Message>,
): View.Content<Message> | null =>
  Option.match(DragAndDrop.ghostStyle(model.interaction), {
    onNone: () => null,
    onSome: (ghostStyle) => {
      const node = draggedNode(model);
      if (node === undefined) return null;
      return h.div
        .style(ghostStyle)
        .pipe(applySx(styles.ghostPosition))
        .onMount(PortalGhost())
        .attr("aria-hidden", "true")
        .attr("data-query-drag-ghost", "true")
        .children(
          h.div
            .pipe(applySx(styles.ghost))
            .children(
              Icon.view({ icon: GripVertical, size: 15 }, h),
              ...ghostContent(node, configuration, h),
            ),
        );
    },
  });

const sentence = <M>(
  query: QueryGroup,
  attributes: ReadonlyArray<AttributeDefinition>,
  prefix: string,
  h: Html.H<M>,
): View.Content<M> =>
  h.p
    .pipe(applySx(styles.sentence))
    .attr("data-query-summary", "true")
    .children(
      `${prefix} `,
      ...summarizeQuery(query, attributes).map((segment): View.Input<M> => {
        switch (segment.kind) {
          case "Attribute":
            return h.strong.pipe(applySx(styles.sentenceAttribute)).children(segment.text);
          case "Value":
            return h.span.pipe(applySx(styles.sentenceValue)).children(segment.text);
          case "Text":
            return segment.text;
        }
      }),
      ".",
    );

export const view = (
  model: Model,
  inputs: ViewInputs,
  h: Html.H<Message>,
): View.Content<Message> => {
  const validation = validate(model.query, inputs);
  const showSummary = inputs.showSummary !== false && model.query.children.length > 0;
  const showIssues = inputs.showValidation !== false && !validation.isValid;
  const ghost = ghostView(model, inputs, h);
  return h.div
    .pipe(applySx(styles.editor))
    .attr("aria-label", inputs.label ?? "Query builder")
    .attr("data-query-builder", model.id)
    .children(
      h.div
        .pipe(applySx(styles.editorBody))
        .children(groupView(model, model.query, inputs, validation, 0, undefined, false, h)),
      ...(showSummary || showIssues
        ? [
            h.div.pipe(applySx(styles.footer)).children(
              ...(showSummary
                ? [
                    sentence(
                      model.query,
                      inputs.attributes,
                      inputs.summaryPrefix ?? DEFAULT_SUMMARY_PREFIX,
                      h,
                    ),
                  ]
                : []),
              ...(showIssues
                ? [
                    h.span
                      .pipe(applySx(styles.issueCount))
                      .attr("aria-live", "polite")
                      .children(
                        h.span.attr("aria-hidden", "true").pipe(applySx(styles.invalidDot)),
                        `${validation.issues.length} ${validation.issues.length === 1 ? "issue" : "issues"} to resolve`,
                      ),
                  ]
                : []),
            ),
          ]
        : []),
      ...(ghost === null ? [] : [ghost]),
    );
};

const readonlyRule = <M>(
  rule: QueryRule,
  configuration: Configuration,
  h: Html.H<M>,
): View.Content<M> => {
  const attribute = configuration.attributes.find((candidate) => candidate.id === rule.attributeId);
  const operator =
    attribute === undefined
      ? undefined
      : operatorsForAttribute(attribute).find((candidate) => candidate.id === rule.operatorId);
  return h.div
    .pipe(applySx(styles.readonlyRule))
    .children(
      h.span.pipe(applySx(styles.readonlyAttribute)).children(attribute?.label ?? rule.attributeId),
      h.span.pipe(applySx(styles.readonlyOperator)).children(operator?.label ?? rule.operatorId),
      ...(operator?.requiresValue === false
        ? []
        : [
            h.code
              .pipe(applySx(styles.readonlyValue))
              .children(attribute === undefined ? rule.value : displayValue(rule, attribute)),
          ]),
    );
};

const readonlyGroup = <M>(
  group: QueryGroup,
  configuration: Configuration,
  isNested: boolean,
  h: Html.H<M>,
): View.Content<M> =>
  h.div
    .pipe(applySx(styles.readonlyGroup, isNested && styles.readonlyNested))
    .children(
      h.div
        .pipe(applySx(styles.readonlyHeader))
        .children(
          h.span
            .pipe(applySx(styles.readonlyCombinator))
            .children(combinatorLabel(group.combinator)),
          h.span
            .pipe(applySx(styles.groupDescription))
            .children(combinatorDescription(group.combinator)),
        ),
      ...group.children.map((child: QueryNode) =>
        child._tag === "Rule"
          ? readonlyRule(child, configuration, h)
          : readonlyGroup(child, configuration, true, h),
      ),
    );

export const readOnlyView = <M>(
  config: Readonly<{
    query: QueryGroup;
    attributes: ReadonlyArray<AttributeDefinition>;
    label?: string;
    /** Leads the plain-language description, for example "This policy applies when". */
    summaryPrefix?: string;
    /** Whether the structured logic starts expanded. Defaults to true. */
    isLogicOpen?: boolean;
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
        ? [h.p.pipe(applySx(styles.sentence)).children("No conditions")]
        : [
            sentence(
              config.query,
              config.attributes,
              config.summaryPrefix ?? DEFAULT_SUMMARY_PREFIX,
              h,
            ),
            h.details
              .pipe(applySx(styles.logic, stylex.defaultMarker()))
              .open(config.isLogicOpen !== false)
              .children(
                h.summary.pipe(applySx(styles.logicToggle)).children(
                  h.span
                    .attr("aria-hidden", "true")
                    .pipe(applySx(styles.logicChevron))
                    .children(Icon.view({ icon: ChevronDown, size: 14 }, h)),
                  h.span.pipe(applySx(styles.logicShowLabel)).children("Show logic"),
                  h.span.pipe(applySx(styles.logicHideLabel)).children("Hide logic"),
                ),
                readonlyGroup(config.query, { attributes: config.attributes }, false, h),
              ),
          ]),
    );
