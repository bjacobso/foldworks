import { Check, TriangleAlert } from "@lucide/icons";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import * as Icon from "./icon";
import { applyStyled, type StyledConfig } from "./catalog.shared";
import { primitiveStyles as styles } from "./primitive.styles";
import { applySx } from "./sx";

export type Status = "complete" | "current" | "upcoming" | "error";
export type Step = Readonly<{
  id: string;
  label: string;
  description?: string;
  status?: Status;
  isDisabled?: boolean;
}>;
export type ViewConfig<Message> = StyledConfig<Message> &
  Readonly<{
    steps: ReadonlyArray<Step>;
    currentStepId: string;
    orientation?: "horizontal" | "vertical";
    ariaLabel?: string;
    onSelect?: (id: string) => Message;
  }>;

export const view = <Message>(
  config: ViewConfig<Message>,
  h: Html.H<Message>,
): View.Content<Message> => {
  const currentIndex = config.steps.findIndex((step) => step.id === config.currentStepId);
  if (currentIndex < 0 && config.steps.length > 0)
    throw new Error("Stepper currentStepId must identify a step.");
  const orientation = config.orientation ?? "horizontal";
  return h.nav
    .attr("aria-label", config.ariaLabel ?? "Progress")
    .pipe(applyStyled(config))
    .children(
      h.ol
        .pipe(
          applySx(
            styles.stepper,
            orientation === "horizontal" ? styles.stepperHorizontal : styles.stepperVertical,
          ),
        )
        .children(
          ...config.steps.map((step, index) => {
            const status =
              step.status ??
              (index < currentIndex ? "complete" : index === currentIndex ? "current" : "upcoming");
            const marker =
              status === "complete"
                ? Icon.view({ icon: Check, size: 14 }, h)
                : status === "error"
                  ? Icon.view({ icon: TriangleAlert, size: 14 }, h)
                  : String(index + 1);
            const copy = [
              h.span.pipe(applySx(styles.stepLabel)).children(step.label),
              step.description === undefined
                ? null
                : h.span.pipe(applySx(styles.stepDescription)).children(step.description),
            ];
            let item = h.li
              .pipe(applySx(styles.step, orientation === "horizontal" && styles.stepHorizontal))
              .attr("data-status", status);
            if (status === "current") {
              item = item.attr("aria-current", "step");
            }
            return item.children(
              index === config.steps.length - 1
                ? null
                : h.span
                    .pipe(
                      applySx(
                        orientation === "horizontal"
                          ? styles.stepConnectorHorizontal
                          : styles.stepConnectorVertical,
                      ),
                    )
                    .attr("aria-hidden", "true"),
              h.span
                .pipe(
                  applySx(
                    styles.stepMarker,
                    status === "current" && styles.stepCurrent,
                    status === "complete" && styles.stepComplete,
                    status === "error" && styles.stepError,
                  ),
                )
                .attr("aria-hidden", "true")
                .children(marker),
              config.onSelect === undefined
                ? h.span
                    .pipe(applySx(orientation === "horizontal" && styles.stepCopyHorizontal))
                    .children(...copy)
                : h.button
                    .pipe(
                      applySx(
                        styles.stepButton,
                        orientation === "horizontal" && styles.stepCopyHorizontal,
                      ),
                    )
                    .attr("type", "button")
                    .disabled(step.isDisabled === true)
                    .on("click", config.onSelect(step.id))
                    .children(...copy),
            );
          }),
        ),
    );
};

export const Stepper = { view } as const;
