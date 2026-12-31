import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CustomExerciseForm } from "../molecules/CustomExerciseForm/CustomExerciseForm";

import "../../utils/i18n";

const mocks = vi.hoisted(() => ({
  uploadExerciseGif: vi.fn(),
}));

vi.mock("../../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api")>();
  return {
    ...actual,
    uploadExerciseGif: (...args: unknown[]) => mocks.uploadExerciseGif(...args),
  };
});

const hierarchy = [{ name: "chest", targets: [{ name: "pectorals" }] }] as never;
const equipments = ["body weight", "cable", "dumbbell"];

const field = (label: string) => document.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;
const pickFirst = () => {
  const item = document.querySelector(".menu-list .menu-item") as HTMLButtonElement;
  fireEvent.click(item);
};
const fileInput = () => document.querySelector(".gif-file-input") as HTMLInputElement;

const pasteText = (text: string) => {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", {
    value: { items: [], getData: (type: string) => (type === "text" ? text : "") },
  });
  fireEvent(document, event);
};

const fillBase = () => {
  fireEvent.change(document.querySelector('input[aria-label="Custom exercise name"]') as HTMLInputElement, {
    target: { value: " My Move " },
  });
  fireEvent.click(field("Body part"));
  pickFirst();
  fireEvent.click(field("Muscle"));
  pickFirst();
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    media: "",
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })));
  vi.stubGlobal("URL", Object.assign(URL, {
    createObjectURL: vi.fn(() => "blob:gif"),
    revokeObjectURL: vi.fn(),
  }));
  mocks.uploadExerciseGif.mockReset().mockResolvedValue({ url: "https://cdn.test/a.gif" });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("CustomExerciseForm flows", () => {
  it("creates an exercise with steps, equipment and an uploaded GIF", async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    render(<CustomExerciseForm hierarchy={hierarchy} equipments={equipments} onCreate={onCreate} onClose={vi.fn()} />);
    expect(field("Muscle").disabled).toBe(true);

    fillBase();
    expect(field("Muscle").disabled).toBe(false);
    expect(field("Body part").textContent).not.toContain("Choose a body part");

    fireEvent.click(field("Equipment"));
    fireEvent.click(document.querySelectorAll(".menu-list .menu-item")[1] as HTMLButtonElement);

    fireEvent.click(document.querySelector('button[aria-label="Add instruction step"]') as HTMLButtonElement);
    const steps = [...document.querySelectorAll(".custom-exercise-step-input")] as HTMLInputElement[];
    expect(steps.length).toBe(2);
    fireEvent.change(steps[0], { target: { value: " First " } });
    fireEvent.change(steps[1], { target: { value: "Second" } });
    fireEvent.click(document.querySelector('button[aria-label="Remove step 2"]') as HTMLButtonElement);
    expect(document.querySelectorAll(".custom-exercise-step-input").length).toBe(1);

    const gif = new File([new Uint8Array(4)], "a.gif", { type: "image/gif" });
    fireEvent.change(fileInput(), { target: { files: [gif] } });
    expect(mocks.uploadExerciseGif).not.toHaveBeenCalled();

    fireEvent.click(document.querySelector('button[type="submit"]') as HTMLButtonElement);
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect(mocks.uploadExerciseGif).toHaveBeenCalledWith(gif);
    expect(onCreate.mock.calls[0][0]).toMatchObject({
      name: "My Move",
      category: "chest",
      target: "pectorals",
      equipment: "cable",
      gifUrl: "https://cdn.test/a.gif",
      instructionSteps: ["First"],
      instructions: "First",
    });
  });

  it("sends a pasted link and rejects an invalid one", async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    render(<CustomExerciseForm hierarchy={hierarchy} onCreate={onCreate} onClose={vi.fn()} />);
    fillBase();

    fireEvent.click(field("Equipment"));
    fireEvent.click(document.querySelector(".menu-list .menu-item") as HTMLButtonElement);

    act(() => pasteText("http://bad url"));
    fireEvent.click(document.querySelector('button[type="submit"]') as HTMLButtonElement);
    expect(onCreate).not.toHaveBeenCalled();
    expect(document.querySelector("#custom-exercise-error")?.textContent).toBe("Invalid GIF file.");

    act(() => pasteText("https://cdn.test/ok.gif"));
    fireEvent.click(document.querySelector('button[type="submit"]') as HTMLButtonElement);
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect(onCreate.mock.calls[0][0]).toMatchObject({ gifUrl: "https://cdn.test/ok.gif", equipment: "body weight" });
  });

  it("reports GIF upload failures", async () => {
    const onCreate = vi.fn();
    render(<CustomExerciseForm hierarchy={hierarchy} onCreate={onCreate} onClose={vi.fn()} />);
    fillBase();
    const gif = new File([new Uint8Array(4)], "a.gif", { type: "image/gif" });

    mocks.uploadExerciseGif.mockRejectedValueOnce(new Error("upload boom"));
    fireEvent.change(fileInput(), { target: { files: [gif] } });
    fireEvent.click(document.querySelector('button[type="submit"]') as HTMLButtonElement);
    await waitFor(() => expect(document.querySelector("#custom-exercise-error")?.textContent).toBe("upload boom"));

    mocks.uploadExerciseGif.mockRejectedValueOnce("string fail");
    fireEvent.click(document.querySelector('button[type="submit"]') as HTMLButtonElement);
    await waitFor(() => expect(document.querySelector("#custom-exercise-error")?.textContent).toBe("Failed to upload GIF."));
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("reports create failures and guards a double submit", async () => {
    let resolveCreate: ((value: unknown) => void) | null = null;
    const onCreate = vi.fn()
      .mockRejectedValueOnce(new Error("create boom"))
      .mockRejectedValueOnce("plain fail")
      .mockImplementationOnce(() => new Promise((resolve) => { resolveCreate = resolve; }));
    render(<CustomExerciseForm hierarchy={hierarchy} equipments={equipments} onCreate={onCreate} onClose={vi.fn()} />);
    fillBase();

    const submit = () => document.querySelector('button[type="submit"]') as HTMLButtonElement;
    fireEvent.click(submit());
    await waitFor(() => expect(document.querySelector("#custom-exercise-error")?.textContent).toBe("create boom"));

    fireEvent.click(submit());
    await waitFor(() => expect(document.querySelector("#custom-exercise-error")?.textContent).toBe("Failed to create exercise."));

    const form = document.querySelector(".custom-exercise-form") as HTMLFormElement;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(onCreate).toHaveBeenCalledTimes(3);
    expect(submit().disabled).toBe(true);
    await act(async () => {
      resolveCreate?.(undefined);
      await Promise.resolve();
    });
    await waitFor(() => expect(submit().disabled).toBe(false));
  });

  it("closes each picker sheet without changing the value", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true, media: "", onchange: null, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(() => false) })));
    render(<CustomExerciseForm hierarchy={hierarchy} equipments={equipments} onCreate={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(field("Body part"));
    expect(document.querySelector(".sheet-overlay")).toBeTruthy();
    fireEvent.click(document.querySelector(".sheet-overlay") as HTMLElement);
    expect(document.querySelector(".sheet-overlay")).toBeNull();
    fireEvent.click(field("Body part"));
    pickFirst();
    for (const label of ["Muscle", "Equipment"]) {
      fireEvent.click(field(label));
      expect(document.querySelector(".sheet-overlay")).toBeTruthy();
      fireEvent.click(document.querySelector(".sheet-overlay") as HTMLElement);
      expect(document.querySelector(".sheet-overlay")).toBeNull();
    }
  });

  it("ignores submit when the form is not valid and keeps one step", () => {
    const onCreate = vi.fn();
    render(<CustomExerciseForm hierarchy={hierarchy} equipments={equipments} onCreate={onCreate} onClose={vi.fn()} />);
    fireEvent.submit(document.querySelector(".custom-exercise-form") as HTMLFormElement);
    expect(onCreate).not.toHaveBeenCalled();
    expect((document.querySelector('button[aria-label="Remove step 1"]') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(field("Body part"));
    pickFirst();
    fireEvent.click(field("Muscle"));
    pickFirst();
    expect(field("Equipment").textContent).toContain("Body weight");
  });
});
