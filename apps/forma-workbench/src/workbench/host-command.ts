import type { Effect } from "effect";
import { Command, Component, Mount, View } from "effect/ui";

export type HostCommand<Msg, R = never> = Readonly<{
  readonly _tag: "HostCommand";
  readonly name: string;
  readonly effect: Effect.Effect<Msg, never, R>;
}>;

export type AnyCommand<Msg, R = never> = Command.Command<Msg> | HostCommand<Msg, R>;

export const isHostCommand = <Msg, R>(
  command: AnyCommand<Msg, R>,
): command is HostCommand<Msg, R> => !Command.isCommand(command) && command._tag === "HostCommand";

export const defineHostCommand =
  <Args, Msg, R>(name: string, execute: (args: Args) => Effect.Effect<Msg, never, R>) =>
  (args: Args): HostCommand<Msg, R> => ({
    _tag: "HostCommand",
    name,
    effect: execute(args),
  });

const mapHandler = <A, B>(handler: View.Handler<A, any>, f: (a: A) => B): View.Handler<B, any> =>
  typeof handler === "function"
    ? (payload: unknown) => {
        const result = (handler as (payload: unknown) => A | undefined)(payload);
        return result === undefined ? undefined : f(result);
      }
    : f(handler);

export const mapViewNode = <A, B>(node: View.Node<A>, f: (a: A) => B): View.Node<B> => {
  if (node._tag === "Child") {
    return {
      ...node,
      onEmit: (event: unknown) => {
        const result = node.onEmit(event);
        return result === undefined ? undefined : f(result);
      },
    } as unknown as View.Node<B>;
  }
  if (node._tag !== "Element") return node as unknown as View.Node<B>;
  const handlers: Record<string, View.Handler<B, any>> = {};
  for (const [event, handler] of Object.entries(node.handlers)) {
    handlers[event] = mapHandler(handler, f);
  }
  const owned = node.owned?.map((layer) => {
    const layerHandlers: Record<string, View.Handler<B, any>> = {};
    for (const [event, handler] of Object.entries(layer.handlers)) {
      layerHandlers[event] = mapHandler(handler, f);
    }
    return { ...layer, handlers: layerHandlers };
  });
  return {
    ...node,
    handlers,
    mount:
      node.mount === undefined
        ? undefined
        : Mount.map(node.mount, (value): B | Component.Noop =>
            Component.isNoop(value) ? Component.noop : f(value as A),
          ),
    owned,
    children: node.children.map((child) => mapViewNode(child, f)),
  };
};

export const mapViewContent = <A, B>(
  slotId: string,
  content: View.Content<A>,
  f: (a: A) => B,
): View.Content<B> => {
  const mapped = mapViewNode(View.toNode(content), f);
  return mapped._tag === "Element" && mapped.elementKey === undefined
    ? { ...mapped, elementKey: slotId }
    : mapped;
};
