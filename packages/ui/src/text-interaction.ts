import { Effect, Stream } from "effect";
import { Mount } from "effect/ui";

/** Keep Enter/Escape used by an IME away from editing and ancestor shortcut handlers. */
export const GuardComposition = Mount.makeStream(
  "GuardTextComposition",
  {},
  (element: HTMLElement) =>
    Stream.callback<never>(() =>
      Effect.acquireRelease(
        Effect.sync(() => {
          let composing = false;
          const start = () => {
            composing = true;
          };
          const end = () => {
            composing = false;
          };
          const key = (event: Event) => {
            const keyboard = event as KeyboardEvent;
            if (composing || keyboard.isComposing || keyboard.keyCode === 229)
              keyboard.stopImmediatePropagation();
          };
          element.addEventListener("compositionstart", start);
          element.addEventListener("compositionend", end);
          element.addEventListener("keydown", key, true);
          return () => {
            element.removeEventListener("compositionstart", start);
            element.removeEventListener("compositionend", end);
            element.removeEventListener("keydown", key, true);
          };
        }),
        (dispose) => Effect.sync(dispose),
      ),
    ),
);
