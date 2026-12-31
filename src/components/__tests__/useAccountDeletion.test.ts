import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useAccountDeletion } from "../organisms/AccountView/useAccountDeletion";

import type {  User } from "../../types/index";

vi.mock("react-i18next", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-i18next")>();
  return {
    ...actual,
    useTranslation: () => ({ t: (key: string) => key }),
  };
});

const user = { id: "u1", email: "ada@example.com" } as User;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useAccountDeletion", () => {
  it("opens the confirmation and clears draft and error on cancel", () => {
    const { result } = renderHook(() => useAccountDeletion({ user }));
    act(() => result.current.startDelete());
    expect(result.current.confirmingDelete).toBe(true);
    expect(result.current.deleteDraft).toBe("");
    expect(result.current.deleteError).toBeNull();

    act(() => {
      result.current.setDeleteDraft("typo");
      result.current.setDeleteError("bad");
    });
    act(() => result.current.cancelDelete());
    expect(result.current.confirmingDelete).toBe(false);
    expect(result.current.deleteDraft).toBe("");
    expect(result.current.deleteError).toBeNull();
  });

  it("rejects mismatched emails, including a blank draft", async () => {
    const onDeleteAccount = vi.fn();
    const { result } = renderHook(() => useAccountDeletion({ user, onDeleteAccount }));
    act(() => result.current.startDelete());

    let outcome = true;
    await act(async () => {
      outcome = await result.current.confirmDelete();
    });
    expect(outcome).toBe(false);
    expect(result.current.deleteError).toBe("account.emailMismatch");
    expect(onDeleteAccount).not.toHaveBeenCalled();

    act(() => result.current.setDeleteDraft("other@example.com"));
    await act(async () => {
      outcome = await result.current.confirmDelete();
    });
    expect(outcome).toBe(false);
    expect(result.current.deleteError).toBe("account.emailMismatch");

    // Case and surrounding whitespace are ignored.
    const success = vi.fn();
    const okHook = renderHook(() => useAccountDeletion({ user, onDeleteAccount: success }));
    act(() => okHook.result.current.setDeleteDraft("  ADA@Example.com "));
    await act(async () => {
      expect(await okHook.result.current.confirmDelete()).toBe(true);
    });
    expect(success).toHaveBeenCalledTimes(1);
  });

  it("blocks cancel and a second confirm while a delete is in flight, then keeps deleting on success", async () => {
    let resolveDelete: () => void = () => {};
    const onDeleteAccount = vi.fn(
      () => new Promise<void>((resolve) => { resolveDelete = resolve; }),
    );
    const { result } = renderHook(() => useAccountDeletion({ user, onDeleteAccount }));
    act(() => result.current.startDelete());
    act(() => result.current.setDeleteDraft("ada@example.com"));

    let first: Promise<boolean> = Promise.resolve(false);
    let second = true;
    act(() => {
      first = result.current.confirmDelete();
    });
    expect(result.current.deleting).toBe(true);
    act(() => result.current.cancelDelete());
    expect(result.current.confirmingDelete).toBe(true);

    await act(async () => {
      second = await result.current.confirmDelete();
    });
    expect(second).toBe(false);

    await act(async () => {
      resolveDelete();
      expect(await first).toBe(true);
    });
    // Success is unmounted by logout, so the hook keeps its deleting state.
    expect(result.current.deleting).toBe(true);
  });

  it("treats a missing account email as an empty string for the confirmation match", async () => {
    const onDeleteAccount = vi.fn();
    const noEmail = renderHook(() =>
      useAccountDeletion({ user: { id: "u2" } as User, onDeleteAccount }),
    );
    await act(async () => {
      expect(await noEmail.result.current.confirmDelete()).toBe(true);
    });
    expect(onDeleteAccount).toHaveBeenCalledTimes(1);
  });

  it("works without a delete callback and reports failure messages or the fallback", async () => {
    const withoutCallback = renderHook(() => useAccountDeletion({ user }));
    act(() => withoutCallback.result.current.setDeleteDraft("ada@example.com"));
    await act(async () => {
      expect(await withoutCallback.result.current.confirmDelete()).toBe(true);
    });

    const failing = renderHook(() =>
      useAccountDeletion({
        user,
        onDeleteAccount: vi.fn(async () => {
          throw new Error("Server said no");
        }),
      }),
    );
    act(() => failing.result.current.startDelete());
    act(() => failing.result.current.setDeleteDraft("ada@example.com"));
    let outcome = true;
    await act(async () => {
      outcome = await failing.result.current.confirmDelete();
    });
    expect(outcome).toBe(false);
    expect(failing.result.current.deleteError).toBe("Server said no");
    expect(failing.result.current.deleting).toBe(false);

    const emptyError = renderHook(() =>
      useAccountDeletion({
        user,
        onDeleteAccount: vi.fn(async () => {
          throw new Error("");
        }),
      }),
    );
    act(() => emptyError.result.current.setDeleteDraft("ada@example.com"));
    await act(async () => {
      expect(await emptyError.result.current.confirmDelete()).toBe(false);
    });
    expect(emptyError.result.current.deleteError).toBe("account.failedDelete");
  });
});
