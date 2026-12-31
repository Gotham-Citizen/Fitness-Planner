import { fireEvent, render, screen,waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {  FriendsArgs } from "../../hooks/useFriends";

import { FriendsView } from "../organisms";

import "../../utils/i18n";

import { useFriends } from "../../hooks";

const utilsMocks = vi.hoisted(() => ({
  decode: vi.fn(),
}));

const qrMocks = vi.hoisted(() => ({
  toDataURL: vi.fn(),
}));

const mediaQuery = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const fetchMock = vi.fn<typeof fetch>();

const alex = { id: "u1", name: "Alex", email: "alex@example.com" };

const sam = { id: "u2", name: "Sam", email: "sam@example.com" };

const FriendsScreen = ({ args }: { args: FriendsArgs }) => {
  const friends = useFriends(args);
  const noop = () => {};

  return (
    <FriendsView
      friends={friends.friends}
      loading={friends.loading}
      busy={friends.busy}
      onAccept={friends.acceptRequest}
      onDecline={friends.cancelRequest}
      onCancel={friends.cancelRequest}
      onRemove={friends.remove}
      onBack={noop}
      onOpenAddFriend={noop}
      onOpenPkHistory={noop}
      userId="me"
    />
  );
};

const renderScreen = () => {
  const args: FriendsArgs = {
    authenticated: true,
    view: "friends",
    inviteCode: null,
    selfCode: null,
    showError: vi.fn(),
    translate: (key: string) => key,
  };
  const result = render(<FriendsScreen args={args} />);
  return { args, ...result };
};

vi.mock("../../utils/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../utils/index")>();
  return {
    ...actual,
    decodeFriendCodeFromImage: (...args: unknown[]) => utilsMocks.decode(...args),
  };
});

vi.mock("qrcode", () => ({
  default: {
    toDataURL: (...args: unknown[]) => qrMocks.toDataURL(...args),
  },
}));

vi.mock("react-i18next", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-i18next")>();
  const messages: Record<string, string> = {
    "common.back": "← Back",
    "nav.loading": "Loading…",
    "friends.title": "Friends",
    "friends.addTitle": "Add a friend",
    "friends.requests": "Requests",
    "friends.emptyRequests": "No pending friend requests.",
    "friends.list": "Your friends",
    "friends.empty": "Your friend list is empty — go add someone!",
    "friends.accept": "Accept",
    "friends.decline": "Decline",
    "friends.cancel": "Cancel request",
    "friends.remove": "Remove friend",
    "pk.matchesTitle": "PK matches",
    "pk.matchesEmpty": "No PK matches yet. Challenge a friend from your list below.",
    "pk.history": "PK history",
    "pk.historySub": "{{count}} finished matches",
    "pk.historyEmpty": "No finished PK matches yet.",
    "pk.viewMore": "View more",
    "pk.button": "PK",
  };
  // Stable identity: a new `t` on every render would re-run the hook's load effect.
  const t = (key: string, opts?: { count?: number }) => (messages[key] ?? key).replace("{{count}}", String(opts?.count ?? ""));
  return {
    ...actual,
    useTranslation: () => ({ t }),
  };
});

describe("FriendsView part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(true)));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "clipboard");
});

  describe("FriendsView branches", () => {
const sam = { id: "u2", name: "Sam", email: "sam@example.com" };

const lee = { id: "u4", name: "Lee", email: "lee@example.com" };

const friends = {
    incoming: [{ id: "r1", status: "pending", direction: "incoming", user: sam }],
    outgoing: [{ id: "r2", status: "pending", direction: "outgoing", user: { id: "u3", name: "Kim" } }],
    friends: [{ id: "f1", status: "accepted", direction: "outgoing", user: lee }],
  };

it("handles loading and the empty fallback", () => {
    const props = {
      friends: null,
      loading: true,
      busy: false,
      onBack: vi.fn(),
      onOpenAddFriend: vi.fn(),
      onOpenPkHistory: vi.fn(),
    };
    const { container, rerender } = render(<FriendsView {...props} />);
    expect(container.querySelector(".loading")).toBeInTheDocument();
    rerender(<FriendsView {...props} loading={false} />);
    expect(container.querySelectorAll(".friends-empty")).toHaveLength(3);
  });

it("runs request, friend and history actions", async () => {
    const onAccept = vi.fn().mockRejectedValueOnce(new Error("nope")).mockResolvedValue(undefined);
    const onDecline = vi.fn();
    const onCancel = vi.fn();
    const onRemove = vi.fn();
    const onPk = vi.fn();
    const onThrow = vi.fn();
    const onBack = vi.fn();
    const onOpenAddFriend = vi.fn();
    const onOpenPkHistory = vi.fn();
    const { container } = render(
      <FriendsView
        friends={friends as never}
        loading={false}
        busy={false}
        onAccept={onAccept}
        onDecline={onDecline}
        onCancel={onCancel}
        onRemove={onRemove}
        onPk={onPk}
        onThrow={onThrow}
        matches={[{ id: "m4", status: "finished", opponent: sam }] as never}
        onBack={onBack}
        onOpenAddFriend={onOpenAddFriend}
        onOpenPkHistory={onOpenPkHistory}
      />,
    );
    const cards = container.querySelectorAll(".friends-card");
    const requestRows = cards[0].querySelectorAll(".friend-row");
    expect(requestRows).toHaveLength(2);
    fireEvent.click(requestRows[0].querySelectorAll(".friend-row-action")[0]);
    fireEvent.click(requestRows[0].querySelectorAll(".friend-row-action")[1]);
    fireEvent.click(requestRows[1].querySelectorAll(".friend-row-action")[0]);
    expect(onAccept).toHaveBeenCalledWith("r1");
    expect(onDecline).toHaveBeenCalledWith("r1");
    expect(onCancel).toHaveBeenCalledWith("r2");

    const friendRow = cards[2].querySelector(".friend-row") as HTMLElement;
    fireEvent.click(friendRow.querySelector(".friend-row-action") as HTMLElement);
    expect(onPk).toHaveBeenCalledWith(lee);

    const historyCard = container.querySelector(".friends-history-card") as HTMLElement;
    fireEvent.click(historyCard.querySelector(".friends-history-open") as HTMLElement);
    expect(onOpenPkHistory).toHaveBeenCalled();
    expect(historyCard.querySelector(".friends-history-sub")).toHaveTextContent(/1/);

    fireEvent.click(container.querySelector(".balance-back") as HTMLElement);
    fireEvent.click(container.querySelector(".friends-add-button") as HTMLElement);
    expect(onBack).toHaveBeenCalled();
    expect(onOpenAddFriend).toHaveBeenCalled();
    await waitFor(() => expect(onAccept).toHaveBeenCalledTimes(1));
  });

it("renders every PK match row kind and answers inline", () => {
    const onOpenMatch = vi.fn();
    const onCancelPk = vi.fn();
    const onAcceptPk = vi.fn();
    const onDeclinePk = vi.fn();
    const matches = [
      { id: "m1", status: "inviting", creatorId: "u2", opponent: sam },
      { id: "m2", status: "inviting", creatorId: "me", opponent: { email: "bob@example.com" } },
      { id: "m3", status: "active", creatorId: "u2", opponent: {} },
      { id: "m4", status: "finished", creatorId: "u2", opponent: sam },
      { id: "m5", status: "unknown", creatorId: "u2", opponent: sam },
    ];
    const { container } = render(
      <FriendsView
        friends={friends as never}
        loading={false}
        busy={false}
        userId="me"
        matches={matches as never}
        pkBusy={false}
        onOpenMatch={onOpenMatch}
        onCancelPk={onCancelPk}
        onAcceptPk={onAcceptPk}
        onDeclinePk={onDeclinePk}
        onBack={vi.fn()}
        onOpenAddFriend={vi.fn()}
        onOpenPkHistory={vi.fn()}
      />,
    );
    const rows = container.querySelectorAll(".pk-match-row");
    expect(rows).toHaveLength(4);
    expect(container.textContent).not.toContain("m4");
    const incoming = rows[0].querySelectorAll<HTMLButtonElement>(".friend-row-action");
    fireEvent.click(incoming[0]);
    fireEvent.click(incoming[1]);
    expect(onAcceptPk).toHaveBeenCalledWith("m1");
    expect(onDeclinePk).toHaveBeenCalledWith("m1");
    fireEvent.click(rows[1].querySelector(".friend-row-action") as HTMLElement);
    expect(onCancelPk).toHaveBeenCalledWith("m2");
    fireEvent.click(rows[2].querySelector(".friend-row-action") as HTMLElement);
    expect(onOpenMatch).toHaveBeenCalledWith("m3");
  });
  });
});

describe("FriendsView part 2", () => {
  describe("FriendsView branch edges", () => {
  it("handles a match without opponent or status", () => {
    render(
      <FriendsView
        friends={null}
        loading={false}
        busy={false}
        matches={[{ id: "m1" }] as never}
        onBack={vi.fn()}
        onOpenAddFriend={vi.fn()}
        onOpenPkHistory={vi.fn()}
      />,
    );
    expect(document.querySelector(".pk-match-row")).not.toBeNull();
  });
});
});

describe("FriendsView part 3", () => {
  beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

  afterEach(() => {
  vi.unstubAllGlobals();
});

  describe("FriendsScreen (useFriends + FriendsView)", () => {
  it("shows loading, then the friends and requests loaded from the API", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        friends: [{ id: "r2", status: "accepted", direction: "outgoing", user: sam }],
        incoming: [{ id: "r1", status: "pending", direction: "incoming", user: alex }],
        outgoing: [],
      }),
    );

    renderScreen();

    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(await screen.findByText("Alex")).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "Requests" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your friends" })).toBeInTheDocument();
    expect(screen.getByText("Sam")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accept" })).toBeInTheDocument();
  });

  it("sends Accept to the API and moves the request into the friends list", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          friends: [],
          incoming: [{ id: "r1", status: "pending", direction: "incoming", user: alex }],
          outgoing: [],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          friends: [{ id: "r1", status: "accepted", direction: "incoming", user: alex }],
          incoming: [],
          outgoing: [],
        }),
      );

    renderScreen();
    const accept = await screen.findByRole("button", { name: "Accept" });

    await userEvent.click(accept);

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Accept" })).not.toBeInTheDocument(),
    );
    expect(screen.getByText("No pending friend requests.")).toBeInTheDocument();
    expect(screen.getByText("Alex")).toBeInTheDocument();

    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe("/api/friends/requests/r1/accept");
    expect(init?.method).toBe("POST");
  });

  it("shows an empty state and reports the error when loading fails", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "Server down" }, 500));

    const { args } = renderScreen();

    expect(await screen.findByText("No pending friend requests.")).toBeInTheDocument();
    expect(screen.getByText("Your friend list is empty — go add someone!")).toBeInTheDocument();
    expect(args.showError).toHaveBeenCalledWith("Server down");
  });
});
});
