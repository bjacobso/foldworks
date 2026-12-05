import { type Command, UiStruct } from "effect/ui";

import { QueryBuilder, validate } from "@foldworks/query-builder";

import { attributes, validateValue } from "./configuration";
import { Message } from "./message";
import type { Model } from "./model";

export type UpdateReturn = Readonly<{
  model: Model;
  commands?: ReadonlyArray<Command.Issued<Message, never, any, any>>;
}>;

const foldQueryBuilder = (model: Model, childMessage: QueryBuilder.Message): UpdateReturn => {
  const { model: builder } = QueryBuilder.update(model.builder, childMessage);
  const validation = validate(builder.query, { attributes, validateValue });
  return {
    model: UiStruct.evolve(model, {
      builder,
      announcement: validation.isValid
        ? "Query updated and valid."
        : `Query updated with ${validation.issues.length} validation ${validation.issues.length === 1 ? "issue" : "issues"}.`,
    }),
  };
};

export const update = (model: Model, message: Message): UpdateReturn =>
  Message.match(message, {
    GotQueryBuilderMessage: ({ message: childMessage }) => foldQueryBuilder(model, childMessage),
  });
