import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { applyStyled, type Children, type StyledConfig } from "./catalog.shared";

const view = <Message>(
  h: Html.H<Message>,
  config: StyledConfig<Message> &
    Readonly<{ direction: "ltr" | "rtl" | "auto"; children: Children<Message> }>,
): View.Content<Message> =>
  h.div
    .pipe(applyStyled(config))
    .attr("dir", config.direction)
    .children(...config.children);

export const Direction = { view } as const;
