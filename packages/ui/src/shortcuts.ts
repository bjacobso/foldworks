import * as Keyboard from "@foldworks/keyboard";
import { Schema as S, Stream } from "effect";
import { Mount, UiSchema, type View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { desktopStyles as styles } from "./desktop.styles";
import { applySx } from "./sx";

export * from "@foldworks/keyboard";

export const Message = UiSchema.TaggedEnum({ Invoked: { id: S.String } });
export type Message = typeof Message.Type;

export const Register = Mount.makeStream(
  "RegisterKeyboardCommands",
  { args: { bindings: S.Array(Keyboard.Binding), platform: Keyboard.Platform } },
  (element: HTMLElement, { bindings, platform }) =>
    Keyboard.events(() => (element.isConnected ? bindings : []), platform).pipe(
      Stream.map((id) => Message.Invoked({ id })),
    ),
);

/** Insert a keyed marker so changing bindings replaces the stream without remounting controls. */
export const registration = <ParentMessage>(
  config: Readonly<{
    bindings: ReadonlyArray<Keyboard.Binding>;
    platform: Keyboard.Platform;
    toParentMessage: (message: Message) => ParentMessage;
  }>,
  h: Html.H<ParentMessage>,
): View.Content<ParentMessage> =>
  h.span
    .key(JSON.stringify([config.platform, config.bindings]))
    .attr("hidden", "")
    .onMount(
      Mount.map(
        Register({ bindings: config.bindings, platform: config.platform }),
        config.toParentMessage,
      ),
    );

export const reference = <Message>(
  config: Readonly<{
    bindings: ReadonlyArray<Keyboard.Binding>;
    platform: Keyboard.Platform;
    onInvoke: (id: string) => Message;
  }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.dl.pipe(applySx(styles.column)).children(
    ...config.bindings.map((binding) =>
      h.div.pipe(applySx(styles.row)).children(
        h.dt.children(
          h.button
            .attr("type", "button")
            .disabled(binding.isDisabled === true)
            .attr("aria-keyshortcuts", Keyboard.aria(binding.shortcut, config.platform))
            .on("click", config.onInvoke(binding.id))
            .pipe(applySx(styles.button))
            .children(binding.label),
        ),
        h.dd
          .pipe(applySx(styles.muted))
          .children(
            h.kbd.children(Keyboard.display(binding.shortcut, config.platform)),
            binding.scope ? ` · ${binding.scope}` : " · Global",
          ),
      ),
    ),
  );
