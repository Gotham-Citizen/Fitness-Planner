import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SaveCancelRow } from "../molecules";

import "../../utils/i18n";

afterEach(() => {
  vi.useRealTimers();
});

describe("SaveCancelRow", () => {
it("swaps labels while saving and disables buttons", () => {
    render(
      <SaveCancelRow
        saving
        savingLabel="Saving..."
        saveLabel="Save"
        cancelLabel="Cancel"
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });

it("retries after a rejected save", async () => {
    const onSave = vi.fn().mockRejectedValueOnce(new Error("no")).mockResolvedValueOnce(undefined);
    render(<SaveCancelRow saveLabel="Save" retryLabel="Retry" cancelLabel="Cancel" onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
  });

it("calls cancel", () => {
    const onCancel = vi.fn();
    render(<SaveCancelRow saveLabel="Save" cancelLabel="Cancel" onSave={vi.fn()} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalled();
  });
  });
