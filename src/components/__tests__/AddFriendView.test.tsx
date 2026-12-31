import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {  AddFriendViewProps } from "../organisms/AddFriendView/AddFriendView";
import { AddFriendView } from "../organisms";

import "../../utils/i18n";

vi.mock("../molecules/QrScanner/QrScanner", () => ({
  QrScanner: ({ onDetect, onClose }: { onDetect: (code: string) => void; onClose: () => void }) => (
    <div data-testid="qr-scanner">
      <button type="button" onClick={() => onDetect("CODE123")}>detect</button>
      <button type="button" onClick={onClose}>close-scan</button>
    </div>
  ),
}));

vi.mock("../molecules/QrImagePicker/QrImagePicker", () => ({
  QrImagePicker: ({ onDetect, onCancel }: { onDetect: (code: string) => void; onCancel: () => void }) => (
    <div data-testid="qr-image">
      <button type="button" onClick={() => onDetect("IMGCODE")}>detect-image</button>
      <button type="button" onClick={onCancel}>cancel-image</button>
    </div>
  ),
}));

vi.mock("../molecules/ScanSourceSheet/ScanSourceSheet", () => ({
  ScanSourceSheet: ({ onCamera, onAlbum, onClose }: { onCamera: () => void; onAlbum: () => void; onClose: () => void }) => (
    <div data-testid="scan-sheet">
      <button type="button" onClick={onCamera}>camera</button>
      <button type="button" onClick={onAlbum}>album</button>
      <button type="button" onClick={onClose}>close-sheet</button>
    </div>
  ),
}));

describe("AddFriendView (part 1)", () => {
const media = (matches: boolean) => ({
  matches,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => media(false)));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AddFriendView", () => {
it("opens contact and scan modes, handles detection and profile actions", () => {
    const onSearch = vi.fn(async () => null);
    const onAdd = vi.fn();
    const onBack = vi.fn();
    const onClearProfile = vi.fn();
    const { rerender } = render(
      <AddFriendView
        user={{ id: "u1", friendCode: "my-code" } as never}
        profile={null}
        onSearch={onSearch}
        onAdd={onAdd}
        onBack={onBack}
        onClearProfile={onClearProfile}
      />,
    );
    fireEvent.click(document.querySelector(".balance-back") as HTMLElement);
    expect(onBack).toHaveBeenCalled();

    const modes = document.querySelectorAll<HTMLButtonElement>(".add-friend-modes button");
    fireEvent.click(modes[0]);
    expect(document.querySelector(".add-friend-form")).toBeInTheDocument();
    fireEvent.change(document.querySelector(".add-friend-form input") as HTMLInputElement, { target: { value: "bad" } });
    fireEvent.submit(document.querySelector(".add-friend-form") as HTMLFormElement);
    expect(document.querySelector(".add-friend-error")).toBeInTheDocument();
    fireEvent.change(document.querySelector(".add-friend-form input") as HTMLInputElement, { target: { value: "fp-abcd" } });
    fireEvent.submit(document.querySelector(".add-friend-form") as HTMLFormElement);
    expect(onSearch).toHaveBeenCalledWith({ code: "fp-abcd" });
    fireEvent.click(modes[0]);
    expect(document.querySelector(".add-friend-form")).toBeNull();

    fireEvent.click(modes[1]);
    expect(document.querySelector("[data-testid='scan-sheet']")).toBeInTheDocument();
    fireEvent.click(document.querySelector("[data-testid='scan-sheet'] button:last-child") as HTMLElement);
    expect(document.querySelector("[data-testid='scan-sheet']")).toBeNull();
    fireEvent.click(modes[1]);
    fireEvent.click(document.querySelector("[data-testid='scan-sheet'] button") as HTMLElement);
    expect(document.querySelector("[data-testid='qr-scanner']")).toBeInTheDocument();
    fireEvent.click(document.querySelector("[data-testid='qr-scanner'] button") as HTMLElement);
    expect(onSearch).toHaveBeenCalledWith({ code: "CODE123" });
    expect(document.querySelector("[data-testid='qr-scanner']")).toBeNull();

    fireEvent.click(modes[1]);
    fireEvent.click(document.querySelectorAll<HTMLElement>("[data-testid='scan-sheet'] button")[1]);
    expect(document.querySelector("[data-testid='qr-image']")).toBeInTheDocument();
    fireEvent.click(document.querySelector("[data-testid='qr-image'] button") as HTMLElement);
    expect(onSearch).toHaveBeenCalledWith({ code: "IMGCODE" });
    expect(document.querySelector("[data-testid='qr-image']")).toBeNull();

    fireEvent.click(modes[1]);
    fireEvent.click(document.querySelectorAll<HTMLElement>("[data-testid='scan-sheet'] button")[1]);
    fireEvent.click(document.querySelectorAll<HTMLElement>("[data-testid='qr-image'] button")[1]);
    expect(document.querySelector("[data-testid='qr-image']")).toBeNull();

    const profile = { name: "Bob", friendCode: "fp-bob" } as never;
    rerender(
      <AddFriendView
        user={{ id: "u1", friendCode: "my-code" } as never}
        profile={profile}
        onSearch={onSearch}
        onAdd={onAdd}
        onBack={onBack}
        onClearProfile={onClearProfile}
      />,
    );
    const profileButtons = document.querySelectorAll<HTMLButtonElement>(".friend-card-actions button");
    fireEvent.click(profileButtons[1]);
    expect(onAdd).toHaveBeenCalledWith(profile);
    fireEvent.click(profileButtons[0]);
    expect(onClearProfile).toHaveBeenCalled();
  });

it("ignores rejected profile adds and scan searches", async () => {
    const onSearch = vi.fn(() => Promise.reject(new Error("search failed")));
    const onAdd = vi.fn(() => Promise.reject(new Error("add failed")));
    const profile = { name: "Bob", friendCode: "fp-bob" } as never;
    const { rerender } = render(
      <AddFriendView user={{ id: "u1" } as never} profile={profile} onSearch={onSearch} onAdd={onAdd} onBack={vi.fn()} />,
    );
    await act(async () => {
      fireEvent.click(document.querySelectorAll<HTMLButtonElement>(".friend-card-actions button")[1]);
      await Promise.resolve();
    });
    expect(onAdd).toHaveBeenCalledWith(profile);

    rerender(<AddFriendView user={{ id: "u1" } as never} profile={null} onSearch={onSearch} onAdd={onAdd} onBack={vi.fn()} />);
    const modes = document.querySelectorAll<HTMLButtonElement>(".add-friend-modes button");
    fireEvent.click(modes[1]);
    fireEvent.click(document.querySelector("[data-testid='scan-sheet'] button") as HTMLElement);
    await act(async () => {
      fireEvent.click(document.querySelector("[data-testid='qr-scanner'] button") as HTMLElement);
      await Promise.resolve();
    });
    expect(onSearch).toHaveBeenCalledWith({ code: "CODE123" });
  });
  });
});

describe("AddFriendView (part 2)", () => {
const mediaQuery = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

beforeEach(() => {
  vi.stubGlobal("matchMedia", mediaQuery());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("remaining molecule and organism branches", () => {
it("renders AddFriendView without a user", () => {
    render(<AddFriendView {...({ user: null, profile: null, onBack: vi.fn() } as unknown as AddFriendViewProps)} />);
  });
  });
});
