import { describe, expect, it } from "vitest";

import { Message } from "./message";
import { initialModel } from "./model";
import { update } from "./update";

describe("UI foundation demos", () => {
  it("keeps the stepper and removable multi-select tags interactive", () => {
    const stepped = update(initialModel, Message.SelectedFoundationStep({ value: "Ship" })).model;
    const removed = update(stepped, Message.RemovedTool({ value: "Toast" })).model;

    expect(stepped.foundationStep).toBe("Ship");
    expect(removed.selectedTools).toEqual(["Combobox"]);
    expect(removed.announcement).toContain("Toast removed");
  });

  it("tracks requested and dismissed toasts in application state", () => {
    const shown = update(initialModel, Message.RequestedToast({ variant: "success" })).model;

    expect(shown.toastCount).toBe(1);
    expect(shown.announcement).toBe("success toast shown.");

    const dismissed = update(shown, Message.DismissedToast({ id: "toast-1" })).model;
    expect(dismissed.announcement).toBe("Toast toast-1 dismissed.");
  });

  it("folds typed menu and combobox selections into application state", () => {
    const menu = update(initialModel, Message.SelectedActionMenu({ value: "Edit" })).model;
    const combobox = update(
      initialModel,
      Message.SelectedDepartmentCombobox({ value: "Engineering" }),
    ).model;

    expect(menu.announcement).toContain("Edit selected");
    expect(combobox.department).toBe("Engineering");
  });
});
