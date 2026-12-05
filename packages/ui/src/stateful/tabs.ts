import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Tabs as KitTabs, type TabsActivationDirection, type TabsOrientation } from "effect/ui/kit";

import {
  applyRoot,
  applySlot,
  type Children,
  type StyledConfig,
  type WithSlotProps,
} from "../catalog.shared";
import { catalogStyles as styles } from "../catalog.styles";
import { statefulStyles } from "../stateful.styles";

export { Tabs as Headless, makeTabs } from "effect/ui/kit";
export type {
  TabsActivationDirection as ActivationDirection,
  TabsEvents as Events,
  TabsOrientation as Orientation,
  TabsProps as Props,
  TabsTab as HeadlessTab,
} from "effect/ui/kit";

export type Tab<Value extends string, Message = never, R = never> = Readonly<{
  value: Value;
  label: string;
  content: Children<Message, R>;
  isDisabled?: boolean;
  keepMounted?: boolean;
}>;

export type Slot = "root" | "list" | "trigger" | "panel";

export type ViewConfig<Message, Value extends string = string, R = never> = StyledConfig<Message> &
  WithSlotProps<Message, Slot> &
  Readonly<{
    key?: string;
    tabs: ReadonlyArray<Tab<Value, Message, R>>;
    value: Value | null;
    ariaLabel?: string;
    orientation?: TabsOrientation;
    activateOnFocus?: boolean;
    loopFocus?: boolean;
    keepMounted?: boolean;
    onSelect?: (value: Value, direction: TabsActivationDirection) => Message | undefined;
  }>;

/** Styled tabs backed by `effect/ui/kit`'s headless `Tabs`. */
export const view = <Message, Value extends string = string, R = never>(
  config: ViewConfig<Message, Value, R>,
  h: Html.H<Message>,
): View.Content<Message, R> => {
  const byValue = new Map(config.tabs.map((tab) => [tab.value, tab]));
  return KitTabs(h, {
    ...(config.key === undefined ? {} : { key: config.key }),
    props: {
      value: config.value,
      tabs: config.tabs.map((tab) => ({
        value: tab.value,
        ...(tab.isDisabled === undefined ? {} : { disabled: tab.isDisabled }),
        ...(tab.keepMounted === undefined ? {} : { keepMounted: tab.keepMounted }),
      })),
      ...(config.orientation === undefined ? {} : { orientation: config.orientation }),
      ...(config.activateOnFocus === undefined ? {} : { activateOnFocus: config.activateOnFocus }),
      ...(config.loopFocus === undefined ? {} : { loopFocus: config.loopFocus }),
      ...(config.keepMounted === undefined ? {} : { keepMounted: config.keepMounted }),
    },
    onEmit: {
      Selected: ({ value, activationDirection }) =>
        config.onSelect?.(value as Value, activationDirection),
    },
    view: (parts) => {
      let list = parts
        .list(h.div)
        .pipe(
          applySlot(
            config.slotProps?.list,
            styles.tabsList,
            config.orientation === "vertical" && statefulStyles.verticalTabs,
          ),
        );
      if (config.ariaLabel !== undefined) {
        list = list.attr("aria-label", config.ariaLabel);
      }

      return parts
        .root(h.div)
        .pipe(applyRoot(config, styles.tabs))
        .children(
          list.children(
            ...config.tabs.map((tab) => {
              const isActive = parts.value === tab.value;
              return parts
                .tab({ element: h.button, value: tab.value })
                .pipe(
                  applySlot(
                    config.slotProps?.trigger,
                    styles.tabsTrigger,
                    styles.focusable,
                    isActive && styles.tabsTriggerActive,
                    tab.isDisabled === true && statefulStyles.disabled,
                  ),
                )
                .children(tab.label);
            }),
          ),
          ...config.tabs.map((tab) =>
            parts
              .panel({ element: h.div, value: tab.value })
              ?.pipe(applySlot(config.slotProps?.panel))
              .children(...(byValue.get(tab.value)?.content ?? [])),
          ),
        );
    },
  });
};
