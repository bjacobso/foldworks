import type { LucideIconData, LucideIconNode } from "@lucide/icons";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { applyRoot, type StyledConfig, type WithSlotProps } from "./catalog.shared";

export type { LucideIconData as IconData } from "@lucide/icons";

export type ViewConfig<Message> = StyledConfig<Message> &
  WithSlotProps<Message, "root"> &
  Readonly<{
    icon: LucideIconData;
    size?: number;
    strokeWidth?: number;
    absoluteStrokeWidth?: boolean;
    label?: string;
  }>;

const nodeView = <Message>(
  h: Html.H<Message>,
  iconName: string,
  node: LucideIconNode,
  path: string,
  absoluteStrokeWidth: boolean,
): View.Content<Message> => {
  const [tag, properties, children = []] = node;
  const key = properties.key ?? path;
  let el = h.el(tag).key(`${iconName}-${key}`);
  for (const [name, value] of Object.entries(properties)) {
    if (name === "key" || value === undefined) continue;
    el = el.attr(name, String(value));
  }
  if (absoluteStrokeWidth) {
    el = el.attr("vector-effect", "non-scaling-stroke");
  }
  return el.children(
    ...children.map((child, index) =>
      nodeView(h, iconName, child, `${path}-${index}`, absoluteStrokeWidth),
    ),
  );
};

export const view = <Message>(
  h: Html.H<Message>,
  config: ViewConfig<Message>,
): View.Content<Message> => {
  const sourceWidth = "size" in config.icon ? config.icon.size : config.icon.width;
  const sourceHeight = "size" in config.icon ? config.icon.size : config.icon.height;
  const size = config.size ?? 16;
  const label = config.label;

  let svg = h.svg
    .style({ display: "block", flexShrink: "0" })
    .attr("xmlns", "http://www.w3.org/2000/svg")
    .attr("viewBox", `0 0 ${sourceWidth} ${sourceHeight}`)
    .attr("width", `${size}`)
    .attr("height", `${size}`)
    .attr("fill", "none")
    .attr("stroke", "currentColor")
    .attr("stroke-width", `${config.strokeWidth ?? 2}`)
    .attr("stroke-linecap", "round")
    .attr("stroke-linejoin", "round")
    .attr("data-lucide-icon", config.icon.name);

  if (label === undefined) {
    svg = svg.attr("aria-hidden", "true");
  } else {
    svg = svg.attr("role", "img").attr("aria-label", label);
  }

  return applyRoot(config)(svg).children(
    ...config.icon.node.map((node, index) =>
      nodeView(h, config.icon.name, node, `${index}`, config.absoluteStrokeWidth ?? false),
    ),
  );
};
