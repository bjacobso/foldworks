import {
  Bot,
  Check,
  CheckCircle2,
  CircleStop,
  CircleX,
  Copy,
  LockKeyhole,
  RefreshCcw,
  RotateCcw,
  Send,
  Sparkles,
  User,
  Wrench,
} from "@lucide/icons";
import { Alert, Badge, Button, Icon, Spinner, Stateful, Textarea, applySx } from "@foldworks/ui";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Message } from "./message";
import {
  isActive,
  transcriptId,
  turnElementId,
  type ConversationPart,
  type Model,
  type ModelOption,
  type ReasoningPart,
  type TextPart,
  type ToolPart,
  type Turn,
} from "./model";
import { styles as s } from "./styles";

export const ModelSelect = Stateful.Select;

export type TextRenderer<ParentMessage> = (
  part: TextPart,
  h: Html.H<ParentMessage>,
) => View.Content<ParentMessage>;

export type PermissionPresentation<ParentMessage> = Readonly<{
  renderDetails?: (
    part: ToolPart,
    h: Html.H<ParentMessage>,
  ) => ReadonlyArray<View.Content<ParentMessage>>;
  note?: string;
  resolutionText?: (part: ToolPart) => string;
  /** Names the decision, such as “Accept” for a proposed change. Defaults to “Allow once”. */
  allowLabel?: string;
  /** Defaults to “Deny”; “Discard” suits a proposed change. */
  denyLabel?: string;
}>;

export type TextResponseConfig<ParentMessage> = Readonly<{
  part: TextPart;
  renderComplete?: TextRenderer<ParentMessage>;
}>;

export type ReasoningPanelConfig = Readonly<{
  part: ReasoningPart;
  label?: string;
}>;

export type MessageActionsConfig<ParentMessage> = Readonly<{
  turn: Turn;
  isCopied?: boolean;
  canRegenerate?: boolean;
  onCopy: ParentMessage;
  onRegenerate?: ParentMessage;
}>;

export type PermissionRequestConfig<ParentMessage> = Readonly<{
  part: ToolPart;
  onDecision: (decision: "Allow" | "Deny") => ParentMessage;
  presentation?: PermissionPresentation<ParentMessage>;
}>;

export type ToolCallConfig<ParentMessage> = Readonly<{
  part: ToolPart;
  onPermissionDecision: (decision: "Allow" | "Deny") => ParentMessage;
  permission?: PermissionPresentation<ParentMessage>;
}>;

export type ConversationTurnConfig<ParentMessage> = Readonly<{
  turn: Turn;
  htmlId?: string;
  scrollAnchor?: boolean;
  models?: ReadonlyArray<ModelOption>;
  assistantName?: string;
  renderText?: TextRenderer<ParentMessage>;
  onPermissionDecision: (decision: "Allow" | "Deny") => ParentMessage;
  permission?: PermissionPresentation<ParentMessage>;
  actions?: Omit<MessageActionsConfig<ParentMessage>, "turn">;
}>;

export type EmptyStateConfig<ParentMessage> = Readonly<{
  title?: string;
  description?: string;
  suggestion?: Readonly<{
    label: string;
    onSelect: ParentMessage;
  }>;
}>;

export type SessionBarConfig<ParentMessage> = Readonly<{
  model: Model;
  models: ReadonlyArray<ModelOption>;
  toParentMessage: (message: Message) => ParentMessage;
  modelAriaLabel?: string;
  resetLabel?: string;
}>;

export type TranscriptConfig<ParentMessage> = Readonly<{
  model: Model;
  models?: ReadonlyArray<ModelOption>;
  toParentMessage: (message: Message) => ParentMessage;
  assistantName?: string;
  ariaLabel?: string;
  renderText?: TextRenderer<ParentMessage>;
  permission?: PermissionPresentation<ParentMessage>;
  empty?: EmptyStateConfig<ParentMessage>;
  failureTitle?: string;
  retryLabel?: string;
  showMessageActions?: boolean;
}>;

export type ComposerConfig<ParentMessage> = Readonly<{
  model: Model;
  toParentMessage: (message: Message) => ParentMessage;
  ariaLabel?: string;
  placeholder?: string;
  activePlaceholder?: string;
  helpText?: string;
  sendLabel?: string;
  stopLabel?: string;
}>;

export type ChatConfig<ParentMessage> = Readonly<{
  model: Model;
  models: ReadonlyArray<ModelOption>;
  toParentMessage: (message: Message) => ParentMessage;
  assistantName?: string;
  transcriptAriaLabel?: string;
  renderText?: TextRenderer<ParentMessage>;
  permission?: PermissionPresentation<ParentMessage>;
  empty?: Readonly<{
    title?: string;
    description?: string;
    suggestion?: Readonly<{ label: string; prompt: string }>;
  }>;
  composer?: Omit<ComposerConfig<ParentMessage>, "model" | "toParentMessage">;
  failureTitle?: string;
  retryLabel?: string;
  jumpLabel?: string;
  showMessageActions?: boolean;
}>;

export const statusLabel = (model: Model): string => {
  if (model.runState._tag === "AwaitingPermission") return "Waiting for approval";
  if (model.runState._tag === "Failed") return "Failed";
  if (model.runState._tag === "Streaming") {
    const runningTool = model.transcript.some((turn) =>
      turn.parts.some((part) => part._tag === "Tool" && part.status === "Running"),
    );
    return runningTool ? "Using tool" : "Streaming";
  }
  const latestAssistant = [...model.transcript].reverse().find((turn) => turn.role === "Assistant");
  const latestPart = latestAssistant?.parts.at(-1);
  if (
    ((latestPart?._tag === "Text" || latestPart?._tag === "Reasoning") &&
      latestPart.status === "Interrupted") ||
    (latestPart?._tag === "Tool" && latestPart.status === "Cancelled")
  )
    return "Stopped";
  return model.transcript.length === 0 ? "Ready" : "Complete";
};

const toolTone = (
  status: ToolPart["status"],
): "neutral" | "success" | "warning" | "danger" | "info" =>
  status === "Completed"
    ? "success"
    : status === "WaitingApproval"
      ? "warning"
      : status === "Denied" || status === "Cancelled" || status === "Failed"
        ? "danger"
        : "info";

const toolStatusLabel = (status: ToolPart["status"]): string =>
  status === "WaitingApproval" ? "Waiting for approval" : status;

const defaultPermissionResolution = (part: ToolPart): string =>
  part.status === "Denied"
    ? "Permission denied."
    : part.status === "Cancelled"
      ? "Request cancelled before execution."
      : "Permission allowed.";

const textResponse = <ParentMessage>(
  config: TextResponseConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> =>
  config.part.status === "Complete" && config.renderComplete !== undefined
    ? config.renderComplete(config.part, h)
    : h.p
        .pipe(applySx(s.text, config.part.status !== "Streaming" && s.interrupted))
        .children(
          config.part.text,
          ...(config.part.status === "Streaming"
            ? [h.span.pipe(applySx(s.cursor)).attr("aria-hidden", "true")]
            : config.part.status === "Complete"
              ? []
              : [
                  h.span.children(` ${config.part.status === "Failed" ? "(failed)" : "(stopped)"}`),
                ]),
        );

const reasoningPanel = <ParentMessage>(
  config: ReasoningPanelConfig,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> =>
  h.details
    .pipe(applySx(s.reasoning))
    .open(config.part.status === "Streaming")
    .attr("data-reasoning-status", config.part.status)
    .children(
      h.summary.pipe(applySx(s.reasoningSummary)).children(
        h.span
          .pipe(applySx(s.reasoningIcon))
          .attr("aria-hidden", "true")
          .children(Icon.view({ icon: Sparkles, size: 14 }, h)),
        h.span
          .pipe(applySx(s.reasoningLabel))
          .children(
            config.label ?? (config.part.status === "Streaming" ? "Reasoning…" : "Reasoning"),
          ),
        ...(config.part.status === "Streaming"
          ? [Spinner.view({ label: "Reasoning in progress" }, h)]
          : []),
      ),
      h.p
        .pipe(applySx(s.reasoningText))
        .children(
          config.part.text,
          ...(config.part.status === "Interrupted"
            ? [h.span.pipe(applySx(s.interrupted)).children(" (stopped)")]
            : config.part.status === "Failed"
              ? [h.span.pipe(applySx(s.interrupted)).children(" (failed)")]
              : []),
        ),
    );

const messageActions = <ParentMessage>(
  config: MessageActionsConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> =>
  h.div
    .pipe(applySx(s.messageActions))
    .attrs({ role: "group", "aria-label": "Message actions" })
    .children(
      Button.view(
        {
          label: config.isCopied === true ? "Copied" : "Copy",
          icon: config.isCopied === true ? Check : Copy,
          variant: "ghost",
          size: "sm",
          onClick: config.onCopy,
          isDisabled: !config.turn.parts.some((part) => part._tag === "Text" && part.text),
        },
        h,
      ),
      ...(config.onRegenerate === undefined
        ? []
        : [
            Button.view(
              {
                label: "Regenerate",
                icon: RefreshCcw,
                variant: "ghost",
                size: "sm",
                onClick: config.onRegenerate,
                isDisabled: config.canRegenerate === false,
              },
              h,
            ),
          ]),
    );

const permissionRequest = <ParentMessage>(
  config: PermissionRequestConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> =>
  config.part.status === "WaitingApproval"
    ? h.section
        .pipe(applySx(s.permission))
        .attrs({
          role: "group",
          "aria-label": `Permission request for ${config.part.name}`,
        })
        .children(
          h.h3
            .pipe(applySx(s.permissionHeading))
            .children(Icon.view({ icon: LockKeyhole, size: 16 }, h), "Permission required"),
          ...(config.part.permissionReason
            ? [h.p.pipe(applySx(s.permissionCopy)).children(config.part.permissionReason)]
            : []),
          ...(config.presentation?.renderDetails?.(config.part, h) ?? []),
          h.div.pipe(applySx(s.permissionActions)).children(
            Button.view(
              {
                label: config.presentation?.allowLabel ?? "Allow once",
                icon: CheckCircle2,
                onClick: config.onDecision("Allow"),
              },
              h,
            ),
            Button.view(
              {
                label: config.presentation?.denyLabel ?? "Deny",
                icon: CircleX,
                variant: "outline",
                onClick: config.onDecision("Deny"),
              },
              h,
            ),
            ...(config.presentation?.note === undefined
              ? []
              : [h.span.pipe(applySx(s.simulationNote)).children(config.presentation.note)]),
          ),
        )
    : h.div
        .pipe(applySx(s.permissionCopy))
        .children(
          config.presentation?.resolutionText?.(config.part) ??
            defaultPermissionResolution(config.part),
        );

const toolCall = <ParentMessage>(
  config: ToolCallConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> =>
  h.details
    .pipe(applySx(s.tool))
    .open(config.part.status === "WaitingApproval")
    .attrs({
      "data-tool-call": config.part.name,
      "data-tool-status": config.part.status,
    })
    .children(
      h.summary.pipe(applySx(s.toolSummary)).children(
        h.span
          .pipe(applySx(s.toolIcon))
          .attr("aria-hidden", "true")
          .children(Icon.view({ icon: Wrench, size: 14 }, h)),
        h.span.pipe(applySx(s.toolName)).children(config.part.name),
        ...(config.part.status === "Running" ? [Spinner.view({ label: "Tool running" }, h)] : []),
        Badge.view(
          {
            label: toolStatusLabel(config.part.status),
            tone: toolTone(config.part.status),
            dot: true,
          },
          h,
        ),
      ),
      h.div.pipe(applySx(s.toolDetails)).children(
        h.span.pipe(applySx(s.codeLabel)).children("Input"),
        h.pre.pipe(applySx(s.code)).children(config.part.input || "Waiting for input…"),
        ...(config.part.permissionReason || config.part.status === "WaitingApproval"
          ? [
              permissionRequest(
                {
                  part: config.part,
                  onDecision: config.onPermissionDecision,
                  ...(config.permission === undefined ? {} : { presentation: config.permission }),
                },
                h,
              ),
            ]
          : []),
        ...(config.part.output
          ? [
              h.span.pipe(applySx(s.codeLabel)).children("Result"),
              h.pre.pipe(applySx(s.code)).children(config.part.output),
            ]
          : []),
      ),
    );

const conversationPart = <ParentMessage>(
  part: ConversationPart,
  config: ConversationTurnConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> =>
  part._tag === "Text"
    ? textResponse(
        {
          part,
          ...(config.renderText === undefined ? {} : { renderComplete: config.renderText }),
        },
        h,
      )
    : part._tag === "Reasoning"
      ? reasoningPanel({ part }, h)
      : toolCall(
          {
            part,
            onPermissionDecision: config.onPermissionDecision,
            ...(config.permission === undefined ? {} : { permission: config.permission }),
          },
          h,
        );

const conversationTurn = <ParentMessage>(
  config: ConversationTurnConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const own = config.turn.role === "User";
  const model = config.models?.find((option) => option.id === config.turn.modelId);
  const assistantName = config.assistantName ?? model?.label ?? "Assistant";
  return h.article
    .pipe(applySx(s.turn, own && s.userTurn))
    .attrs({
      ...(config.htmlId === undefined ? {} : { id: config.htmlId }),
      "aria-label": `${own ? "You" : assistantName} message`,
      "data-agent-turn": config.turn.role.toLowerCase(),
      "data-agent-turn-id": config.turn.id,
      "data-agent-scroll-anchor": config.scrollAnchor === true ? "true" : "false",
    })
    .children(
      h.span
        .pipe(applySx(s.avatar, own && s.userAvatar))
        .attr("aria-hidden", "true")
        .children(Icon.view({ icon: own ? User : Bot, size: 15 }, h)),
      h.div
        .pipe(applySx(s.turnBody, own && s.userBody))
        .children(
          h.span.pipe(applySx(s.author)).children(own ? "You" : assistantName),
          ...(own
            ? [
                h.div
                  .pipe(applySx(s.userBubble))
                  .children(config.turn.parts[0]?._tag === "Text" ? config.turn.parts[0].text : ""),
              ]
            : [
                h.div
                  .pipe(applySx(s.assistantContent))
                  .children(
                    ...(config.turn.parts.length
                      ? config.turn.parts.map((part) => conversationPart(part, config, h))
                      : [h.div.children(Spinner.view({ label: "Assistant is starting" }, h))]),
                  ),
                ...(config.actions === undefined
                  ? []
                  : [messageActions({ turn: config.turn, ...config.actions }, h)]),
              ]),
        ),
    );
};

const emptyState = <ParentMessage>(
  config: EmptyStateConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> =>
  h.div.pipe(applySx(s.empty)).children(
    h.span
      .pipe(applySx(s.emptyIcon))
      .attr("aria-hidden", "true")
      .children(Icon.view({ icon: Sparkles, size: 25 }, h)),
    h.h2.pipe(applySx(s.emptyTitle)).children(config.title ?? "Start a conversation"),
    h.p
      .pipe(applySx(s.emptyCopy))
      .children(config.description ?? "Send a message to begin working with the agent."),
    ...(config.suggestion === undefined
      ? []
      : [
          Button.view(
            {
              label: config.suggestion.label,
              icon: Sparkles,
              size: "lg",
              sx: s.suggestion,
              onClick: config.suggestion.onSelect,
            },
            h,
          ),
        ]),
  );

const sessionBar = <ParentMessage>(
  config: SessionBarConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const selected = config.models.find((option) => option.id === config.model.selectedModel);
  const active = isActive(config.model);
  const status = statusLabel(config.model);
  return h.header.pipe(applySx(s.sessionBar)).children(
    h.div.pipe(applySx(s.sessionControls)).children(
      Stateful.Select.view(
        {
          key: `${config.model.id}-model-picker`,
          id: `${config.model.id}-model-picker`,
          open: config.model.isModelPickerOpen,
          value: config.model.selectedModel,
          ariaLabel: config.modelAriaLabel ?? "Agent model",
          isDisabled: active,
          options: config.models.map((option) => ({ value: option.id, label: option.label })),
          onOpen: () => config.toParentMessage(Message.OpenedModelPicker()),
          onClose: () => config.toParentMessage(Message.ClosedModelPicker()),
          onSelect: (value) =>
            value === null
              ? config.toParentMessage(Message.ClosedModelPicker())
              : config.toParentMessage(Message.SelectedModel({ value })),
        },
        h,
      ),
      ...(selected === undefined
        ? []
        : [
            h.div
              .pipe(applySx(s.modelMeta))
              .children(
                h.span.pipe(applySx(s.modelProvider)).children(selected.provider),
                h.span.pipe(applySx(s.modelDescription)).children(selected.description),
              ),
          ]),
    ),
    h.div.pipe(applySx(s.sessionControls)).children(
      Badge.view(
        {
          label: status,
          tone:
            status === "Failed"
              ? "danger"
              : status === "Waiting for approval"
                ? "warning"
                : status === "Complete"
                  ? "success"
                  : "info",
          dot: true,
        },
        h,
      ),
      Button.view(
        {
          label: config.resetLabel ?? "Reset",
          icon: RotateCcw,
          variant: "ghost",
          size: "sm",
          onClick: config.toParentMessage(Message.Reset()),
        },
        h,
      ),
    ),
  );
};

const transcript = <ParentMessage>(
  config: TranscriptConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> =>
  h.div
    .pipe(applySx(s.transcript))
    .attrs({
      id: transcriptId(config.model),
      role: "log",
      "aria-live": "off",
      "aria-label": config.ariaLabel ?? "Agent conversation",
      "aria-busy": config.model.runState._tag === "Streaming" ? "true" : "false",
      "data-current-turn-id": config.model.currentTurnId,
      "data-visible-turn-count": String(config.model.visibleTurnIds.length),
      tabindex: "0",
    })
    .on("scroll", ({ top }) =>
      config.toParentMessage(Message.ScrolledTranscript({ scrollTop: top })),
    )
    .children(
      ...(config.model.transcript.length === 0
        ? [emptyState(config.empty ?? {}, h)]
        : [
            h.div.pipe(applySx(s.transcriptInner)).children(
              ...config.model.transcript.map((turn) =>
                conversationTurn(
                  {
                    turn,
                    htmlId: turnElementId(config.model, turn.id),
                    scrollAnchor: turn.role === "User",
                    onPermissionDecision: (decision) =>
                      config.toParentMessage(Message.ChosePermission({ decision })),
                    ...(config.models === undefined ? {} : { models: config.models }),
                    ...(config.assistantName === undefined
                      ? {}
                      : { assistantName: config.assistantName }),
                    ...(config.renderText === undefined ? {} : { renderText: config.renderText }),
                    ...(config.permission === undefined ? {} : { permission: config.permission }),
                    ...(turn.role !== "Assistant" || config.showMessageActions === false
                      ? {}
                      : {
                          actions: {
                            isCopied: config.model.copiedTurnId === turn.id,
                            canRegenerate:
                              !isActive(config.model) &&
                              turn.id ===
                                [...config.model.transcript]
                                  .reverse()
                                  .find((candidate) => candidate.role === "Assistant")?.id,
                            onCopy: config.toParentMessage(Message.CopiedTurn({ turnId: turn.id })),
                            onRegenerate: config.toParentMessage(
                              Message.RegeneratedTurn({ turnId: turn.id }),
                            ),
                          },
                        }),
                  },
                  h,
                ),
              ),
              ...(config.model.runState._tag === "Failed"
                ? [
                    Alert.view(
                      {
                        title: config.failureTitle ?? "The agent run failed",
                        description: config.model.runState.message,
                        tone: "danger",
                        children: [
                          Button.view(
                            {
                              label: config.retryLabel ?? "Retry",
                              icon: RotateCcw,
                              variant: "outline",
                              onClick: config.toParentMessage(Message.Retried()),
                            },
                            h,
                          ),
                        ],
                      },
                      h,
                    ),
                  ]
                : []),
            ),
          ]),
    );

const composer = <ParentMessage>(
  config: ComposerConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const active = isActive(config.model);
  const inputId = `${config.model.id}-prompt`;
  const helpId = `${config.model.id}-composer-help`;
  return h.div.pipe(applySx(s.composerShell)).children(
    h.form
      .pipe(applySx(s.composer))
      .attr("aria-label", config.ariaLabel ?? "Agent prompt")
      .on("submit", config.toParentMessage(Message.Submitted()))
      .children(
        h.label.pipe(applySx(s.srOnly)).attr("for", inputId).children("Message the agent"),
        Textarea.view(
          {
            id: inputId,
            value: config.model.draft,
            rows: 2,
            placeholder: active
              ? (config.activePlaceholder ?? "Wait for the current run to finish…")
              : (config.placeholder ?? "Message the agent…"),
            ariaLabel: "Message the agent",
            isDisabled: active,
            onInput: (value) => config.toParentMessage(Message.ChangedDraft({ value })),
            sx: s.textarea,
            attrs: { "aria-describedby": helpId },
            modify: (builder) =>
              (builder as unknown as Html.H<ParentMessage>["textarea"]).on(
                "keydown",
                ({ key, shift, composing }) =>
                  key === "Enter" && !shift && !composing
                    ? config.toParentMessage(Message.Submitted())
                    : undefined,
                { preventDefault: true },
              ) as unknown as typeof builder,
          },
          h,
        ),
        h.div.pipe(applySx(s.composerFooter)).children(
          h.span
            .pipe(applySx(s.composerHelp))
            .attr("id", helpId)
            .children(config.helpText ?? "Enter to send · Shift+Enter for a new line"),
          active
            ? Button.view(
                {
                  label: config.stopLabel ?? "Stop",
                  icon: CircleStop,
                  variant: "danger",
                  onClick: config.toParentMessage(Message.Stopped()),
                },
                h,
              )
            : Button.view(
                {
                  label: config.sendLabel ?? "Send",
                  icon: Send,
                  onClick: config.toParentMessage(Message.Submitted()),
                  isDisabled: !config.model.draft.trim(),
                },
                h,
              ),
        ),
      ),
  );
};

const chat = <ParentMessage>(
  config: ChatConfig<ParentMessage>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> => {
  const empty: EmptyStateConfig<ParentMessage> = {
    ...(config.empty?.title === undefined ? {} : { title: config.empty.title }),
    ...(config.empty?.description === undefined ? {} : { description: config.empty.description }),
    ...(config.empty?.suggestion === undefined
      ? {}
      : {
          suggestion: {
            label: config.empty.suggestion.label,
            onSelect: config.toParentMessage(
              Message.SelectedSuggestion({
                prompt: config.empty.suggestion.prompt,
              }),
            ),
          },
        }),
  };
  return h.section
    .pipe(applySx(s.root))
    .attr("data-agent-chat", "true")
    .children(
      sessionBar(
        {
          model: config.model,
          models: config.models,
          toParentMessage: config.toParentMessage,
        },
        h,
      ),
      transcript(
        {
          model: config.model,
          models: config.models,
          toParentMessage: config.toParentMessage,
          empty,
          ...(config.assistantName === undefined ? {} : { assistantName: config.assistantName }),
          ...(config.transcriptAriaLabel === undefined
            ? {}
            : { ariaLabel: config.transcriptAriaLabel }),
          ...(config.renderText === undefined ? {} : { renderText: config.renderText }),
          ...(config.permission === undefined ? {} : { permission: config.permission }),
          ...(config.failureTitle === undefined ? {} : { failureTitle: config.failureTitle }),
          ...(config.retryLabel === undefined ? {} : { retryLabel: config.retryLabel }),
          ...(config.showMessageActions === undefined
            ? {}
            : { showMessageActions: config.showMessageActions }),
        },
        h,
      ),
      ...(!config.model.isFollowing && config.model.transcript.length
        ? [
            h.div.pipe(applySx(s.jump)).children(
              Button.view(
                {
                  label: config.jumpLabel ?? "Jump to latest",
                  variant: "secondary",
                  size: "sm",
                  onClick: config.toParentMessage(Message.JumpedLatest()),
                },
                h,
              ),
            ),
          ]
        : []),
      composer(
        {
          model: config.model,
          toParentMessage: config.toParentMessage,
          ...(config.composer ?? {}),
        },
        h,
      ),
      h.div
        .pipe(applySx(s.srOnly))
        .attrs({ role: "status", "aria-live": "polite", "aria-atomic": "true" })
        .children(config.model.announcement),
    );
};

export const Chat = { view: chat } as const;
export const SessionBar = { view: sessionBar } as const;
export const Transcript = { view: transcript } as const;
export const ConversationTurn = { view: conversationTurn } as const;
export const TextResponse = { view: textResponse } as const;
export const ReasoningPanel = { view: reasoningPanel } as const;
export const MessageActions = { view: messageActions } as const;
export const ToolCall = { view: toolCall } as const;
export const PermissionRequest = { view: permissionRequest } as const;
export const EmptyState = { view: emptyState } as const;
export const Composer = { view: composer } as const;
