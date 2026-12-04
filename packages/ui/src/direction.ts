import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { applyStyled, type Children, type StyledConfig } from "./catalog.shared";

const view = <Message>(
  config: StyledConfig<Message> &
    Readonly<{ direction: "ltr" | "rtl" | "auto"; children: Children<Message> }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applyStyled(config))
    .attr("dir", config.direction)
    .children(...config.children);

export const Direction = { view } as const;
