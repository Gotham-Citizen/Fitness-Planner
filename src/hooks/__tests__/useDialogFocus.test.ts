import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useDialogFocus } from "../useDialogFocus";







describe("useDialogFocus part 1", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

  describe("simple hooks", () => {
it("traps focus inside a dialog and restores it on close", () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    const wrapper = document.createElement("div");
    const dialog = document.createElement("div");
    const first = document.createElement("button");
    const last = document.createElement("button");
    dialog.appendChild(first);
    dialog.appendChild(last);
    wrapper.appendChild(dialog);
    document.body.appendChild(wrapper);
    const dialogRef = { current: dialog };
    const { unmount } = renderHook(() => useDialogFocus(dialogRef));
    expect(document.activeElement).toBe(first);
    act(() => {
      last.focus();
      dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    });
    expect(document.activeElement).toBe(first);
    act(() => {
      first.focus();
      dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true }));
    });
    expect(document.activeElement).toBe(last);
    unmount();
    expect(document.activeElement).toBe(opener);
  });
  });
});

describe("useDialogFocus part 2", () => {
  afterEach(() => {
  document.body.innerHTML = "";
});

  describe("useDialogFocus branch edges", () => {
  it("handles Tab with no items, a focused dialog, and a middle tab stop", () => {
    const emptyDialog = document.createElement("div");
    document.body.appendChild(emptyDialog);
    const emptyRef = { current: emptyDialog };
    const emptyHook = renderHook(() => useDialogFocus(emptyRef));
    const emptyTab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    act(() => { emptyDialog.dispatchEvent(emptyTab); });
    expect(emptyTab.defaultPrevented).toBe(true);
    emptyHook.unmount();

    const dialog = document.createElement("div");
    const first = document.createElement("button");
    const last = document.createElement("button");
    dialog.appendChild(first);
    dialog.appendChild(last);
    dialog.setAttribute("tabindex", "-1");
    document.body.appendChild(dialog);
    const dialogRef = { current: dialog };
    renderHook(() => useDialogFocus(dialogRef));

    act(() => {
      dialog.focus();
      dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true }));
    });
    expect(document.activeElement).toBe(last);

    const middleTab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    act(() => {
      first.focus();
      dialog.dispatchEvent(middleTab);
    });
    expect(middleTab.defaultPrevented).toBe(false);
  });
});
});

describe("useDialogFocus part 3", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
  window.history.replaceState(null, "", "/");
});

  describe("useDialogFocus remaining paths", () => {
it("focuses the dialog with no focusables and handles tab edge positions", () => {
    const dialog = document.createElement("div");
    document.body.appendChild(dialog);
    const ref = { current: dialog };
    const { unmount } = renderHook(() => useDialogFocus(ref));

    act(() => {
      dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
    });
    expect(document.activeElement).toBe(dialog);

    const button = document.createElement("button");
    dialog.appendChild(button);
    dialog.focus();
    act(() => {
      dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
    });
    expect(document.activeElement).toBe(dialog);

    act(() => {
      dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true }));
    });
    expect(document.activeElement).toBe(button);
    unmount();
  });
  });
});
