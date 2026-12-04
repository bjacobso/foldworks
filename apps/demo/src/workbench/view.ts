import { Option } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { DataGrid } from "@foldworks/data-grid";
import {
  Alert,
  applySx,
  Badge,
  Button,
  ChangeSetPreview,
  ExplanationTree,
  Icon,
  Select,
  TransactionTimeline,
  ValueInspector,
  ValueTree,
} from "@foldworks/ui";
import { ArrowRight, Braces, CircleHelp, History, Table2, Users } from "@lucide/icons";

import { consequences, eligible, requirements, RULE_VERSION, type Worker } from "./domain";
import { Message } from "./message";
import type { Model } from "./model";
import { recordNodes } from "./record";
import { styles as s } from "./styles";

const text = (value: string, h: Html.H<Message>): View.Content<Message> =>
  h.p.pipe(applySx(s.subtitle)).children(value);
const action = (
  label: string,
  onClick: Message,
  h: Html.H<Message>,
  disabled = false,
): View.Content<Message> =>
  Button.view({ label, onClick, size: "sm", variant: "outline", isDisabled: disabled }, h);

const columns = (model: Model) =>
  DataGrid.defineColumns<Worker, Message>()([
    {
      id: "name",
      header: "Worker",
      width: 205,
      accessor: (worker) => worker.name,
      renderCell: ({ row }, h) =>
        h.button
          .pipe(applySx(s.link, model.selectedId === row.id && s.selected))
          .attr("type", "button")
          .disabled(model.applying || Option.isSome(model.proposal))
          .attr("aria-label", `Inspect ${row.name}`)
          .on("click", Message.SelectedWorker({ id: row.id, panel: "Overview" }))
          .children(row.name),
    },
    { id: "employer", header: "Employer", width: 100, accessor: (worker) => worker.employer },
    {
      id: "state",
      header: "State",
      width: 84,
      accessor: (worker) => worker.state,
      renderCell: ({ row }, h) =>
        h.button
          .pipe(applySx(s.link))
          .attr("type", "button")
          .attr("aria-label", `Edit ${row.name} state, ${row.state}`)
          .disabled(model.applying || Option.isSome(model.proposal) || !!model.storageError)
          .on("click", Message.SelectedWorker({ id: row.id, panel: "Edit" }))
          .children(row.state),
    },
    {
      id: "i9",
      header: "I-9",
      width: 105,
      accessor: (worker) => worker.i9Complete,
      renderCell: ({ row }, h) =>
        Badge.view(
          {
            label: row.i9Complete ? "Complete" : "Missing",
            tone: row.i9Complete ? "neutral" : "warning",
          },
          h,
        ),
    },
    {
      id: "eligible",
      header: "ƒ Eligible",
      width: 125,
      accessor: eligible,
      renderCell: ({ row }, h) =>
        h.button
          .pipe(applySx(s.link))
          .attr("type", "button")
          .attr("aria-label", `Explain ${row.name} eligibility`)
          .disabled(model.applying || Option.isSome(model.proposal))
          .on("click", Message.SelectedWorker({ id: row.id, panel: "Explain" }))
          .children(
            Badge.view(
              {
                label: eligible(row) ? "✓ Eligible" : "× Ineligible",
                tone: eligible(row) ? "success" : "danger",
              },
              h,
            ),
          ),
    },
    {
      id: "tasks",
      header: "ƒ Open tasks",
      width: 100,
      accessor: (worker) => requirements(worker).length,
      align: "End",
    },
  ]);

const overview = (model: Model, worker: Worker, h: Html.H<Message>): View.Content<Message> =>
  h.div.pipe(applySx(s.stack)).children(
    h.dl.children(
      ...(
        [
          ["Employer", worker.employer],
          ["State", worker.state],
          ["Employment", worker.active ? "Active" : "Inactive"],
          ["I-9", worker.i9Complete ? "Complete" : "Missing"],
        ] as const
      ).map(([label, value]) =>
        h.div
          .pipe(applySx(s.property))
          .children(h.dt.pipe(applySx(s.label)).children(label), h.dd.children(value)),
      ),
    ),
    ValueInspector.view(
      {
        label: "Eligibility",
        value: eligible(worker) ? "Eligible" : "Ineligible",
        origin: "Derived",
        freshness: "Current",
        context: `Evaluated from saved revision ${model.snapshot.revision}.`,
        children: [
          Button.view(
            {
              label: "Why this result?",
              icon: CircleHelp,
              variant: "outline",
              onClick: Message.OpenedPanel({ panel: "Explain" }),
            },
            h,
          ),
        ],
      },
      h,
    ),
    h.div
      .pipe(applySx(s.stack))
      .children(
        h.h3.pipe(applySx(s.cardTitle)).children(`Open tasks · ${requirements(worker).length}`),
        ...requirements(worker).map((item) => text(item, h)),
        ...(requirements(worker).length ? [] : [text("No open tasks.", h)]),
      ),
    Button.view(
      {
        label: "Propose state change",
        trailingIcon: ArrowRight,
        onClick: Message.OpenedPanel({ panel: "Edit" }),
        isDisabled: !!model.storageError,
      },
      h,
    ),
  );

const explain = (model: Model, worker: Worker, h: Html.H<Message>): View.Content<Message> =>
  h.div.pipe(applySx(s.stack)).children(
    ValueInspector.view(
      {
        label: "Eligibility",
        value: eligible(worker) ? "Eligible" : "Ineligible",
        origin: "Derived",
        freshness: "Current",
        context: `Saved revision ${model.snapshot.revision} · ${RULE_VERSION}`,
      },
      h,
    ),
    ExplanationTree.view(
      {
        label: "Eligibility explanation",
        nodes: [
          {
            label: "Employment is active",
            outcome: worker.active ? "passed" : "failed",
            detail: `Current value: ${worker.active ? "active" : "inactive"}`,
          },
          {
            label: "I-9 is complete",
            outcome: worker.i9Complete ? "passed" : "failed",
            detail: `Current value: ${worker.i9Complete ? "complete" : "missing"}`,
          },
          {
            label: "No blocking violations",
            outcome: worker.blockingViolations === 0 ? "passed" : "failed",
            detail: `${worker.blockingViolations} blocking violations in this snapshot`,
          },
        ],
      },
      h,
    ),
    h.pre
      .pipe(applySx(s.rule))
      .children(
        "eligible(worker) :=\n  employment = active\n  and i9 = complete\n  and blockingViolations = 0",
      ),
    h.details.children(
      h.summary.pipe(applySx(s.link)).children("Evidence · 3 evaluated inputs"),
      h.ul
        .pipe(applySx(s.evidence))
        .children(
          h.li.children(`${worker.id} / active = ${worker.active}`),
          h.li.children(`${worker.id} / i9Complete = ${worker.i9Complete}`),
          h.li.children(`${worker.id} / blockingViolations = ${worker.blockingViolations}`),
        ),
    ),
    Button.view(
      {
        label: "Propose state change",
        trailingIcon: ArrowRight,
        onClick: Message.OpenedPanel({ panel: "Edit" }),
        isDisabled: !!model.storageError,
      },
      h,
    ),
  );

const edit = (model: Model, worker: Worker, h: Html.H<Message>): View.Content<Message> =>
  h.div.pipe(applySx(s.stack)).children(
    h.h3.pipe(applySx(s.cardTitle)).children("Propose a state change"),
    text("Explore the consequences before changing this record.", h),
    h.div
      .pipe(applySx(s.property))
      .children(
        h.span.pipe(applySx(s.label)).children("Saved state"),
        h.strong.children(worker.state),
      ),
    Select.control(
      {
        value: Option.getOrUndefined(model.proposal)?.after ?? worker.state,
        options: [
          { value: "NY", label: "New York (NY)" },
          { value: "CA", label: "California (CA)" },
          { value: "TX", label: "Texas (TX)" },
        ],
        ariaLabel: "Proposed state",
        onChange: (value) => Message.ChangedState({ value }),
        isDisabled: !!model.storageError,
      },
      h,
    ),
    h.div
      .pipe(applySx(s.hint))
      .children(
        "This is a draft. The table continues to show saved values until you apply the change.",
      ),
    h.div.pipe(applySx(s.row)).children(
      Button.view(
        {
          label: "Preview consequences",
          onClick: Message.Previewed(),
          isDisabled: Option.isNone(model.proposal) || !!model.storageError,
        },
        h,
      ),
      action("Cancel", Message.Discarded(), h),
    ),
  );

const preview = (model: Model, worker: Worker, h: Html.H<Message>): View.Input<Message> => {
  const proposal = Option.getOrUndefined(model.proposal);
  if (!proposal) return null;
  const diff = consequences(worker, proposal.after);
  return ChangeSetPreview.view(
    {
      label: "Proposed change",
      basis: `Preview against saved revision ${proposal.basis} · ${RULE_VERSION}`,
      changes: [{ label: "State", before: proposal.before, after: proposal.after }],
      consequences: [
        ...diff.added.map((label) => ({
          kind: "added" as const,
          label,
          detail: "An open task will be created.",
        })),
        ...diff.removed.map((label) => ({
          kind: "removed" as const,
          label,
          detail: "This open task will no longer be required.",
        })),
        {
          kind: "changed",
          label: `Open tasks: ${requirements(worker).length} → ${diff.taskCount}`,
        },
      ],
      notices: [
        `${diff.added.length} ${diff.added.length === 1 ? "task" : "tasks"} would be created · ${diff.removed.length} ${diff.removed.length === 1 ? "task" : "tasks"} would be removed.`,
        eligible(worker)
          ? "Eligibility remains eligible."
          : `Eligibility remains ineligible. ${!worker.i9Complete ? "The missing I-9 still needs attention." : "The eligibility conditions still need attention."}`,
        "Nothing has been applied. Apply saves the state change and its history together.",
      ],
      actions: [
        Button.view(
          {
            label: model.applying ? "Applying…" : "Apply change",
            onClick: Message.Applied(),
            isDisabled: model.applying || !!model.error,
          },
          h,
        ),
        action("Discard change", Message.Discarded(), h, model.applying),
      ],
    },
    h,
  );
};

const history = (model: Model, worker: Worker, h: Html.H<Message>): View.Content<Message> =>
  TransactionTimeline.view(
    {
      label: "Change history",
      entries: model.snapshot.transactions
        .filter((tx) => tx.workerId === worker.id)
        .map((tx) => ({
          id: tx.id,
          title: "State change applied",
          actor: tx.actor,
          timestamp:
            new Intl.DateTimeFormat("en-US", {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: "UTC",
            }).format(new Date(tx.timestamp)) + " UTC",
          context: `${tx.ruleVersion} · Revision ${tx.basis} → ${tx.basis + 1} · ${tx.added.length} tasks created, ${tx.removed.length} removed.`,
          changes: [
            { label: "State", before: tx.before, after: tx.after },
            ...tx.added.map((label) => ({ label, before: "Not required", after: "Open task" })),
            ...tx.removed.map((label) => ({
              label,
              before: "Open task",
              after: "No longer required",
            })),
          ],
        })),
    },
    h,
  );
const record = (model: Model, worker: Worker, h: Html.H<Message>): View.Content<Message> =>
  h.div.pipe(applySx(s.stack)).children(
    h.h3.pipe(applySx(s.cardTitle)).children("Source record"),
    text(
      `${worker.name} as stored in the system of record at saved revision ${model.snapshot.revision}. Open a field to load it.`,
      h,
    ),
    h.div.pipe(applySx(s.tree)).children(
      ValueTree.view(
        {
          model: model.record,
          nodes: recordNodes(model),
          label: `${worker.name} record`,
          toParentMessage: (message) => Message.GotRecordMessage({ message }),
        },
        h,
      ),
    ),
  );

const inspector = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const worker = model.snapshot.workers.find((item) => item.id === model.selectedId);
  if (!worker) {
    return h.div.pipe(applySx(s.empty)).children(
      Badge.view({ label: "Object inspector" }, h),
      h.h2.pipe(applySx(s.recordTitle)).children("Every value has a story."),
      text(
        "Select a worker to inspect their record, understand a derived value, or explore a change.",
        h,
      ),
      Button.view(
        {
          label: "Inspect Bob Williams",
          icon: Users,
          variant: "outline",
          onClick: Message.SelectedWorker({ id: "worker:bob", panel: "Overview" }),
        },
        h,
      ),
    );
  }
  return h.div.pipe(applySx(s.inspector)).children(
    h.div.pipe(applySx(s.record)).children(
      h.span
        .pipe(applySx(s.avatar))
        .attr("aria-hidden", "true")
        .children(
          worker.name
            .split(" ")
            .map((part) => part[0])
            .join(""),
        ),
      h.div.children(
        h.h2
          .pipe(applySx(s.recordTitle))
          .attr("id", "worker-inspector-heading")
          .attr("tabindex", "-1")
          .children(worker.name),
        text(`${worker.employer} · Worker`, h),
      ),
    ),
    h.div
      .pipe(applySx(s.tabs))
      .attr("role", "group")
      .attr("aria-label", "Inspector views")
      .children(
        ...(["Overview", "Explain", "History", "Record"] as const).map((panel) =>
          Button.view(
            {
              label: panel,
              ...(panel === "History"
                ? { icon: History }
                : panel === "Explain"
                  ? { icon: CircleHelp }
                  : panel === "Record"
                    ? { icon: Braces }
                    : {}),
              size: "sm",
              variant: model.panel === panel ? "secondary" : "ghost",
              attrs: { "aria-pressed": String(model.panel === panel) },
              onClick: Message.OpenedPanel({ panel }),
              isDisabled: model.applying || Option.isSome(model.proposal),
            },
            h,
          ),
        ),
      ),
    ...(model.error
      ? [Alert.view({ title: "Change not applied", description: model.error, tone: "danger" }, h)]
      : []),
    model.panel === "Explain"
      ? explain(model, worker, h)
      : model.panel === "Edit"
        ? edit(model, worker, h)
        : model.panel === "Preview"
          ? preview(model, worker, h)
          : model.panel === "History"
            ? history(model, worker, h)
            : model.panel === "Record"
              ? record(model, worker, h)
              : overview(model, worker, h),
  );
};

export const view = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const eligibleCount = model.snapshot.workers.filter(eligible).length;
  return h.div
    .pipe(applySx(s.root))
    .attr("data-workbench", "workers")
    .children(
      h.div.pipe(applySx(s.heading)).children(
        h.div.children(
          h.p.pipe(applySx(s.eyebrow)).children("Workforce / Operations"),
          h.h1.pipe(applySx(s.title)).children("Workers"),
          text("Understand your people. Explore a change. Know what happens next.", h),
        ),
        Badge.view(
          {
            label: Option.isSome(model.proposal) ? "Preview workspace" : "Saved view",
            tone: Option.isSome(model.proposal) ? "warning" : "neutral",
            dot: true,
          },
          h,
        ),
      ),
      ...(model.storageError
        ? [
            Alert.view(
              { title: "Storage unavailable", description: model.storageError, tone: "danger" },
              h,
            ),
          ]
        : []),
      h.div.pipe(applySx(s.stats)).children(
        ...(
          [
            [String(model.snapshot.workers.length), "Total workers"],
            [String(eligibleCount), "Eligible to work"],
            [String(model.snapshot.workers.length - eligibleCount), "Need attention"],
          ] as const
        ).map(([number, label]) =>
          h.div
            .pipe(applySx(s.stat))
            .children(
              h.p.pipe(applySx(s.number)).children(number),
              h.p.pipe(applySx(s.label)).children(label),
            ),
        ),
      ),
      h.div.pipe(applySx(s.workspace)).children(
        h.section
          .pipe(applySx(s.card))
          .attr("aria-label", "Worker directory")
          .children(
            h.div
              .pipe(applySx(s.cardHeader))
              .children(
                h.div
                  .pipe(applySx(s.row))
                  .children(
                    Icon.view({ icon: Table2, size: 16 }, h),
                    h.h2.pipe(applySx(s.cardTitle)).children("All workers"),
                    Badge.view({ label: `${model.snapshot.workers.length} records` }, h),
                  ),
                h.span.pipe(applySx(s.label)).children(`Saved revision ${model.snapshot.revision}`),
              ),
            DataGrid.view(
              {
                model: model.grid,
                columns: columns(model),
                rows: model.snapshot.workers,
                getRowId: (worker) => worker.id,
                toParentMessage: (message) => Message.GotGridMessage({ message }),
                label: "Workers",
                appearance: "embedded",
                rowHeight: 56,
              },
              h,
            ),
            h.footer
              .pipe(applySx(s.footer))
              .children(
                "Select a name to inspect · Select a state to edit · ƒ marks a derived value",
              ),
          ),
        h.aside
          .pipe(applySx(s.card))
          .attr("aria-label", "Worker inspector")
          .children(inspector(model, h)),
      ),
      h.p
        .pipe(applySx(s.subtitle))
        .children(
          "Reference workspace · Illustrative workforce rules · Changes saved in this browser",
        ),
      h.div
        .pipe(applySx(s.srOnly))
        .attr("role", "status")
        .attr("aria-live", "polite")
        .children(model.announcement),
    );
};
