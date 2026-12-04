import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import type { ActionIntent, Element, Spec } from "./model";

export type RenderContext<Message> = Readonly<{
  id: string;
  element: Element;
  props: Readonly<Record<string, unknown>>;
  children: ReadonlyArray<View.Content<Message>>;
  emit: (event: string) => Message | undefined;
}>;

export type ComponentRenderer<Message> = (
  context: RenderContext<Message>,
  h: Html.H<Message>,
) => View.Content<Message>;

export type Registry<Message> = Readonly<Record<string, ComponentRenderer<Message>>>;

export type RenderConfig<Message> = Readonly<{
  spec: Spec;
  registry: Registry<Message>;
  toMessage: (intent: ActionIntent) => Message;
  renderError?: (message: string, h: Html.H<Message>) => View.Content<Message>;
}>;

const defaultError = <Message>(message: string, h: Html.H<Message>): View.Content<Message> =>
  h.div.attr("role", "alert").children(message);

/** Render only registered components; interaction bindings become inert host messages. */
export const render = <Message>(
  config: RenderConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const fallback = config.renderError ?? defaultError;
  const active = new Set<string>();
  const element = (id: string): View.Content<Message> => {
    if (active.has(id)) return fallback(`Generative UI cycle at ${id}.`, h);
    const node = config.spec.elements[id];
    if (node === undefined) return fallback(`Missing generative UI element: ${id}.`, h);
    const component = config.registry[node.type];
    if (component === undefined)
      return fallback(`Unsupported generative UI component: ${node.type}.`, h);
    active.add(id);
    const children = node.children.map(element);
    active.delete(id);
    return component(
      {
        id,
        element: node,
        props: node.props,
        children,
        emit: (event) => {
          const binding = node.on?.[event];
          return binding === undefined
            ? undefined
            : config.toMessage({
                action: binding.action,
                elementId: id,
                event,
                params: binding.params ?? {},
              });
        },
      },
      h,
    );
  };
  return element(config.spec.root);
};
