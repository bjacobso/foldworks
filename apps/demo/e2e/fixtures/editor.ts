import { Effect, Layer, Schema as S } from "effect";
import { Component, Mount, UiSchema, View } from "effect/ui";
import { BrowserHost, Html } from "effect/ui/html";
import { Editor, Message, block, text } from "@foldworks/editor";
import "@foldworks/ui/theme.css";
import "@foldworks/editor/styles.css";

const Model = S.Struct({ first: Editor.Model, second: Editor.Model });
type Model = typeof Model.Type;

const Event = UiSchema.TaggedEnum({
  First: { message: Message },
  Second: { message: Message },
});
type Event = typeof Event.Type;

const mapHandler = <A, B>(handler: View.Handler<A, any>, f: (a: A) => B): View.Handler<B, any> =>
  typeof handler === "function"
    ? (payload: unknown) => {
        const result = (handler as (payload: unknown) => A | undefined)(payload);
        return result === undefined ? undefined : f(result);
      }
    : f(handler);

const mapNode = <A, B>(node: View.Node<A>, f: (a: A) => B): View.Node<B> => {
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
    children: node.children.map((child) => mapNode(child, f)),
  };
};

const count = Math.max(
  1,
  Math.min(1000, Number(new URLSearchParams(location.search).get("blocks")) || 1),
);

const EditorFixture = Html.component({
  name: "EditorFixture",
  model: Model as S.Codec<Model>,
  message: Event as S.Codec<Event>,
}).make({
  init: () => ({
    first: Editor.init({
      id: "first",
      document: {
        version: 1,
        blocks: Array.from({ length: count }, (_, index) =>
          block(`block-${index}`, "paragraph", [text(`First ${index}`)]),
        ),
      },
    }),
    second: Editor.init({ id: "second", markdown: "Second" }),
  }),
  update: ($, event) => {
    const key = event._tag === "First" ? "first" : "second";
    const result = Editor.update($.model[key], event.message);
    return { ...$.model, [key]: result.model };
  },
  view: (h, model) =>
    h.div.children(
      mapNode(View.toNode(Editor.view(model.first, h as unknown as Html.H<Message>)), (message) =>
        Event.First({ message }),
      ),
      mapNode(View.toNode(Editor.view(model.second, h as unknown as Html.H<Message>)), (message) =>
        Event.Second({ message }),
      ),
    ),
});

const container = document.getElementById("fixture");
if (container !== null) {
  Effect.runFork(Layer.launch(BrowserHost.mount(EditorFixture, {}, container, { head: false })));
}
