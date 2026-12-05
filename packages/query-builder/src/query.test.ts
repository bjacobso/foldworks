import { Effect, Option, Schema as S } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { describe, expect, it } from "vitest";

import * as DragAndDrop from "./interaction";
import { Message } from "./message";
import { init } from "./model";
import {
  applyNodeReorder,
  applyRuleReorder,
  groupIdFromItemId,
  groupItemId,
  ruleIdFromItemId,
  ruleItemId,
  ruleLocationFromTargetId,
  ruleTargetId,
} from "./interaction";
import {
  appendNode,
  defineAttributes,
  findNode,
  moveNode,
  moveRule,
  removeNode,
  type QueryGroup,
} from "./query";
import { summaryText } from "./summary";
import { update } from "./update";
import { validate } from "./validation";
import { readOnlyView } from "./view";

const attributes = defineAttributes([
  { id: "name", label: "Name", kind: "Text" },
  { id: "headcount", label: "Headcount", kind: "Number" },
  { id: "active", label: "Active", kind: "Boolean" },
  { id: "created", label: "Created", kind: "Date" },
  {
    id: "status",
    label: "Status",
    kind: "Select",
    options: [
      { value: "active", label: "Active" },
      { value: "paused", label: "Paused" },
    ],
  },
] as const);

const validQuery: QueryGroup = {
  _tag: "Group",
  id: "root",
  combinator: "All",
  children: [
    { _tag: "Rule", id: "rule-a", attributeId: "name", operatorId: "contains", value: "Acme" },
    {
      _tag: "Group",
      id: "group-a",
      combinator: "Any",
      children: [
        {
          _tag: "Rule",
          id: "rule-b",
          attributeId: "headcount",
          operatorId: "greater_than",
          value: "50",
        },
        { _tag: "Rule", id: "rule-c", attributeId: "status", operatorId: "is", value: "active" },
      ],
    },
  ],
};

describe("query operations", () => {
  it("appends and removes nodes without mutating unrelated branches", () => {
    const nested = validQuery.children[1];
    if (nested?._tag !== "Group") throw new Error("Expected nested group");
    const appended = appendNode(validQuery, nested.id, {
      _tag: "Rule",
      id: "rule-d",
      attributeId: "active",
      operatorId: "is",
      value: "true",
    });

    expect(appended).toBeDefined();
    expect(findNode(appended!, "rule-d")).toMatchObject({ value: "true" });
    expect(appended!.children[0]).toBe(validQuery.children[0]);
    expect(removeNode(appended!, "group-a")?.children).toHaveLength(1);
    expect(removeNode(validQuery, "root")).toBeUndefined();
  });

  it("rejects duplicate ids and unknown parent groups", () => {
    expect(appendNode(validQuery, "root", validQuery.children[0]!)).toBeUndefined();
    expect(
      appendNode(validQuery, "missing", {
        _tag: "Rule",
        id: "new",
        attributeId: "name",
        operatorId: "equals",
        value: "x",
      }),
    ).toBeUndefined();
  });

  it("moves rules within a group using pre-removal boundary indexes", () => {
    const nested = validQuery.children[1];
    if (nested?._tag !== "Group") throw new Error("Expected nested group");
    const moved = moveRule(validQuery, "rule-b", { groupId: nested.id, index: 2 });

    // Boundary 2 is after rule-c before removal, then shifts to index 1.
    expect(
      moved === undefined
        ? []
        : (findNode(moved, nested.id) as QueryGroup).children.map(({ id }) => id),
    ).toEqual(["rule-c", "rule-b"]);
  });

  it("moves rules between groups without moving their old siblings", () => {
    const nested = validQuery.children[1];
    if (nested?._tag !== "Group") throw new Error("Expected nested group");
    const moved = moveRule(validQuery, "rule-a", { groupId: nested.id, index: 1 });
    const movedNested = moved === undefined ? undefined : findNode(moved, nested.id);

    expect(moved?.children.map(({ id }) => id)).toEqual(["group-a"]);
    expect(movedNested?._tag === "Group" ? movedNested.children.map(({ id }) => id) : []).toEqual([
      "rule-b",
      "rule-a",
      "rule-c",
    ]);
    expect(findNode(moved!, "rule-a")).toBe(validQuery.children[0]);
  });

  it("moves whole groups between parents and refuses cycles", () => {
    const nestedQuery: QueryGroup = {
      ...validQuery,
      children: [
        ...validQuery.children,
        { _tag: "Group", id: "group-b", combinator: "All", children: [] },
      ],
    };
    const moved = moveNode(nestedQuery, "group-b", { groupId: "group-a", index: 0 });
    const movedNested = moved === undefined ? undefined : findNode(moved, "group-a");

    expect(moved?.children.map(({ id }) => id)).toEqual(["rule-a", "group-a"]);
    expect(movedNested?._tag === "Group" ? movedNested.children.map(({ id }) => id) : []).toEqual([
      "group-b",
      "rule-b",
      "rule-c",
    ]);
    expect(
      moveNode(nestedQuery, "group-a", { groupId: "root", index: 0 })?.children.map(({ id }) => id),
    ).toEqual(["group-a", "rule-a", "group-b"]);
    expect(moveNode(nestedQuery, "group-a", { groupId: "group-a", index: 0 })).toBeUndefined();
    expect(
      moved === undefined
        ? "missing"
        : moveNode(moved, "group-a", { groupId: "group-b", index: 0 }),
    ).toBeUndefined();
    expect(moveNode(nestedQuery, "root", { groupId: "group-a", index: 0 })).toBeUndefined();
    expect(moveRule(nestedQuery, "group-b", { groupId: "group-a", index: 0 })).toBeUndefined();
  });

  it("commits group drags through the shared reorder helper", () => {
    const reordered = applyNodeReorder({
      query: validQuery,
      reordered: DragAndDrop.OutMessage.Reordered({
        itemId: groupItemId("group-a"),
        fromContainerId: ruleTargetId({ groupId: "root", index: 1 }),
        fromIndex: 0,
        toContainerId: ruleTargetId({ groupId: "root", index: 0 }),
        toIndex: 0,
      }),
    });

    expect(reordered?.children.map(({ id }) => id)).toEqual(["group-a", "rule-a"]);
    expect(groupIdFromItemId(groupItemId("actor:group"))).toBe("actor:group");
    expect(groupIdFromItemId(ruleItemId("rule-a"))).toBeUndefined();
  });

  it("round-trips drag ids containing colons and rejects malformed targets", () => {
    const itemId = ruleItemId("employee:name");
    const targetId = ruleTargetId({ groupId: "actor:employee", index: 12 });

    expect(ruleIdFromItemId(itemId)).toBe("employee:name");
    expect(ruleLocationFromTargetId(targetId)).toEqual({ groupId: "actor:employee", index: 12 });
    expect(ruleIdFromItemId("query-rule:%E0%A4%A")).toBeUndefined();
    expect(ruleLocationFromTargetId("query-target:root:nope")).toBeUndefined();
    expect(ruleLocationFromTargetId("query-target:root:-1")).toBeUndefined();
  });

  it("rejects reorders with unknown rules or out-of-range destinations", () => {
    expect(
      applyRuleReorder({
        query: validQuery,
        reordered: DragAndDrop.OutMessage.Reordered({
          itemId: ruleItemId("missing"),
          fromContainerId: ruleTargetId({ groupId: "root", index: 0 }),
          fromIndex: 0,
          toContainerId: ruleTargetId({ groupId: "root", index: 99 }),
          toIndex: 0,
        }),
      }),
    ).toBeUndefined();
  });
});

describe("query validation", () => {
  it("accepts configured nested conditions", () => {
    expect(validate(validQuery, { attributes })).toEqual({ isValid: true, issues: [] });
  });

  it("reports actionable attribute, operator, value, option, and depth issues", () => {
    const invalid: QueryGroup = {
      _tag: "Group",
      id: "root",
      combinator: "Any",
      children: [
        { _tag: "Rule", id: "duplicate", attributeId: "missing", operatorId: "equals", value: "x" },
        {
          _tag: "Rule",
          id: "duplicate",
          attributeId: "headcount",
          operatorId: "greater_than",
          value: "many",
        },
        {
          _tag: "Rule",
          id: "bad-option",
          attributeId: "status",
          operatorId: "is",
          value: "archived",
        },
        {
          _tag: "Group",
          id: "too-deep",
          combinator: "All",
          children: [
            {
              _tag: "Rule",
              id: "missing-value",
              attributeId: "name",
              operatorId: "contains",
              value: "",
            },
          ],
        },
      ],
    };

    const codes = validate(invalid, { attributes, maxDepth: 0 }).issues.map((issue) => issue.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        "UnknownAttribute",
        "DuplicateId",
        "InvalidNumber",
        "InvalidOption",
        "MaxDepthExceeded",
        "MissingValue",
      ]),
    );
  });

  it("validates calendar dates rather than only their string shape", () => {
    const query: QueryGroup = {
      _tag: "Group",
      id: "root",
      combinator: "All",
      children: [
        { _tag: "Rule", id: "date", attributeId: "created", operatorId: "on", value: "2025-02-29" },
      ],
    };
    expect(validate(query, { attributes }).issues[0]?.code).toBe("InvalidDate");
  });

  it("runs consumer validation after built-in kind validation", () => {
    const query: QueryGroup = {
      _tag: "Group",
      id: "root",
      combinator: "All",
      children: [
        { _tag: "Rule", id: "salary", attributeId: "headcount", operatorId: "equals", value: "-1" },
      ],
    };
    const result = validate(query, {
      attributes,
      validateValue: (attribute, value) =>
        attribute.id === "headcount" && Number(value) < 0
          ? "Headcount cannot be negative."
          : undefined,
    });

    expect(result.issues).toEqual([
      expect.objectContaining({
        code: "CustomValue",
        message: "Headcount cannot be negative.",
      }),
    ]);
  });
});

describe("QueryBuilder submodel", () => {
  it("adds, edits, and removes rules through messages", () => {
    const initial = init({ id: "builder" });
    const added = update(
      initial,
      Message.AddedRule({
        groupId: initial.query.id,
        attributeId: "name",
        operatorId: "equals",
        value: "Maya",
      }),
    ).model;
    const rule = added.query.children[0];
    if (rule?._tag !== "Rule") throw new Error("Expected a rule");
    const changed = update(added, Message.ChangedValue({ ruleId: rule.id, value: "Noah" })).model;
    const changedRule = findNode(changed.query, rule.id);

    expect(changedRule?._tag === "Rule" ? changedRule.value : undefined).toBe("Noah");
    expect(update(changed, Message.RemovedNode({ nodeId: rule.id })).model.query.children).toEqual(
      [],
    );
  });

  it("ignores messages that target unknown nodes", () => {
    const model = init({ id: "builder", query: validQuery });
    expect(update(model, Message.ChangedValue({ ruleId: "missing", value: "x" })).model).toBe(
      model,
    );
    expect(update(model, Message.AddedGroup({ groupId: "missing" })).model).toBe(model);
  });

  it("commits a pointer drag between nested groups", () => {
    const initial = init({ id: "builder", query: validQuery });
    const source = ruleTargetId({ groupId: "root", index: 0 });
    const destination = ruleTargetId({ groupId: "group-a", index: 2 });
    const pressed = update(
      initial,
      Message.GotInteractionMessage({
        message: DragAndDrop.Message.PressedDraggable({
          itemId: ruleItemId("rule-a"),
          containerId: source,
          index: 0,
          clientX: 10,
          clientY: 10,
        }),
      }),
    ).model;
    const dragging = update(
      pressed,
      Message.GotInteractionMessage({
        message: DragAndDrop.Message.MovedPointer({
          clientX: 10,
          clientY: 30,
          maybeDropTarget: Option.some({ containerId: destination, index: 0 }),
        }),
      }),
    ).model;
    const dropped = update(
      dragging,
      Message.GotInteractionMessage({
        message: DragAndDrop.Message.ReleasedPointer(),
      }),
    ).model;
    const nested = findNode(dropped.query, "group-a");

    expect(dropped.interaction.dragState._tag).toBe("Idle");
    expect(dropped.query.children.map(({ id }) => id)).toEqual(["group-a"]);
    expect(nested?._tag === "Group" ? nested.children.map(({ id }) => id) : []).toEqual([
      "rule-b",
      "rule-c",
      "rule-a",
    ]);
  });

  it("renders a dense readable summary without editor controls", () => {
    const NoopMessage = UiSchema.TaggedEnum({ Noop: {} });
    const Summary = Html.component({
      name: "QuerySummaryDemo",
      model: S.Struct({}),
      message: NoopMessage,
    }).make({
      init: () => ({}),
      update: ($) => $.model,
      view: (h) => readOnlyView({ query: validQuery, attributes }, h),
    });

    Effect.gen(function* () {
      const s = yield* HtmlScene.make(Summary, {});
      s.expect(Locator.attr("data-query-readonly", "true")).toHaveText(
        /Applies when Name contains "Acme" and \(Headcount > 50 or Status is "Active"\)\./,
      );
      s.expect(Locator.attr("data-query-readonly", "true")).toHaveText(/Name\s*contains\s*Acme/);
      s.expect(Locator.tag("details")).toHaveCount(1);
      s.expect(Locator.tag("input")).toBeAbsent();
      s.expect(Locator.tag("button")).toBeAbsent();
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("describes queries as one plain-language sentence", () => {
    expect(summaryText(validQuery, attributes, "This policy applies when")).toBe(
      'This policy applies when Name contains "Acme" and (Headcount > 50 or Status is "Active").',
    );
    expect(
      summaryText(
        {
          ...validQuery,
          children: [
            { _tag: "Rule", id: "rule-d", attributeId: "name", operatorId: "is_empty", value: "" },
            { _tag: "Group", id: "group-b", combinator: "All", children: [] },
          ],
        },
        attributes,
      ),
    ).toBe("Applies when Name is empty.");
    expect(summaryText({ ...validQuery, children: [] }, attributes)).toBeUndefined();
  });
});
