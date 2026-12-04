import type { View as EffectView } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Stateful } from "@foldworks/ui";

import type { DemoAction, Department, Tool, View } from "./model";

export const AccountTabs = {
  view: <Message>(
    config: Stateful.Tabs.ViewConfig<Message, View>,
    h: Html.H<Message>,
  ): EffectView.Content<Message> => Stateful.Tabs.view(config, h),
};

export const DepartmentSelect = {
  view: <Message>(
    config: Stateful.Select.ViewConfig<Message, Department>,
    h: Html.H<Message>,
  ): EffectView.Content<Message> => Stateful.Select.view(config, h),
};

export const ActionMenu = {
  view: <Message>(
    config: Stateful.Menu.ViewConfig<Message, DemoAction>,
    h: Html.H<Message>,
  ): EffectView.Content<Message> => Stateful.Menu.view(config, h),
};

export const DepartmentCombobox = {
  view: <Message>(
    config: Stateful.Combobox.ViewConfig<Message, Department>,
    h: Html.H<Message>,
  ): EffectView.Content<Message> => Stateful.Combobox.view(config, h),
};

export const ToolCombobox = {
  view: <Message>(
    config: Stateful.Combobox.ViewConfig<Message, Tool>,
    h: Html.H<Message>,
  ): EffectView.Content<Message> => Stateful.Combobox.view(config, h),
};
