import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import type { Children } from "./catalog.shared";
import * as Disclosure from "./disclosure";
import { layoutStyles } from "./styles";
import { applySx } from "./sx";

type AccordionItem<Message> = Readonly<{
  id: string;
  label: string;
  children: Children<Message>;
  isOpen: boolean;
  isDisabled?: boolean;
  onToggle: (isOpen: boolean) => Message;
}>;

const accordion = <Message>(
  config: Readonly<{ items: ReadonlyArray<AccordionItem<Message>> }>,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applySx(layoutStyles.stack))
    .children(...config.items.map((item) => Disclosure.view(item, h)));

export const Accordion = { view: accordion } as const;
export const Collapsible = { view: Disclosure.view } as const;
