import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { createRegistry, type BlockDefinition, type Registry } from "./document";
import {
  Model,
  Message,
  OutMessage,
  init,
  updateWith,
  type EditorUpdateResult,
  type InitConfig,
} from "./model";
import type { TextIntelligence } from "./intelligence";
import { viewWith } from "./view";

export type { TextIntelligence } from "./intelligence";
export * from "./document";
export * from "./editing";
export * from "./markdown";
export { contentView } from "./browser";
export { toolbarView } from "./view";
export { Model, Message, OutMessage, type EditorUpdateResult } from "./model";

export type DefinedEditor = Readonly<{
  Model: typeof Model;
  Message: typeof Message;
  OutMessage: typeof OutMessage;
  registry: Registry;
  init: (config: InitConfig) => Model;
  update: (model: Model, message: Message) => EditorUpdateResult;
  view: (model: Model, h: Html.H<Message>) => View.Content<Message>;
}>;

export const define = (
  config: Readonly<{
    blocks?: ReadonlyArray<BlockDefinition>;
    textIntelligence?: TextIntelligence;
  }> = {},
): DefinedEditor => {
  const registry = createRegistry(config.blocks);
  return {
    Model,
    Message,
    OutMessage,
    registry,
    init: (config: InitConfig) => init(config, registry),
    update: updateWith(registry, config.textIntelligence),
    view: viewWith(registry, config.textIntelligence),
  };
};
export const Editor: DefinedEditor & Readonly<{ define: typeof define }> = { ...define(), define };
