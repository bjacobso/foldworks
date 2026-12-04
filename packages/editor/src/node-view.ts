import { Effect, Exit, Scope } from "effect";
import { BrowserHost, Html } from "effect/ui/html";
import { Block, type BlockDefinition } from "./document";
import { Message } from "./model";

let mountId = 0;

/** A custom block's chrome is a real, lifecycle-scoped Effect UI element. */
export const mountBlockView = (
  container: HTMLElement,
  node: Block,
  definition: BlockDefinition,
  send: (message: Message) => void,
) => {
  const mount = document.createElement("div");
  mount.id = `foldworks-block-view-${++mountId}`;
  container.append(mount);

  const BlockChrome = Html.component({
    name: "EditorBlockView",
    props: Block,
    model: Block,
    message: Message,
    events: Message,
  }).make({
    init: ({ props }) => props,
    update: ($, message) => $.emit(message),
    view: (h) => definition.view?.(h.props, h) ?? h.text(""),
  });

  const scope = Scope.makeUnsafe();
  const root = Effect.runSync(
    BrowserHost.mountEffect(BlockChrome, node, mount, {
      head: false,
      key: mount.id,
      onEmit: send,
    }).pipe(Scope.provide(scope)),
  );

  return {
    sync: (nextNode: Block) => {
      root.setProps(nextNode);
    },
    destroy: () => {
      Effect.runFork(Scope.close(scope, Exit.void));
    },
  };
};
