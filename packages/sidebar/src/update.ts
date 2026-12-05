import { UiStruct } from "effect/ui";

import { Message } from "./message";
import type { Model } from "./model";

export type UpdateResult = Readonly<{ model: Model }>;

export const update = (model: Model, message: Message): UpdateResult =>
  Message.match(message, {
    ToggledCollapsed: () => ({
      model: UiStruct.evolve(model, {
        isCollapsed: (value) => !value,
        announcement: () => (model.isCollapsed ? "Navigation expanded." : "Navigation collapsed."),
      }),
    }),
    ToggledMobile: () => ({
      model: UiStruct.evolve(model, {
        isMobileOpen: (value) => !value,
        announcement: () => (model.isMobileOpen ? "Navigation closed." : "Navigation opened."),
      }),
    }),
    ClosedMobile: () => ({
      model: model.isMobileOpen
        ? UiStruct.evolve(model, {
            isMobileOpen: false,
            announcement: "Navigation closed.",
          })
        : model,
    }),
  });
