import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BrandLogo, Card, EffortLogIcon, ScrollArea, SignupProgress, Snackbar, StatCard, Toast } from "../atoms"

import "../../utils/i18n";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("atoms", () => {
it("renders simple presentational atoms", () => {
    const { container } = render(<BrandLogo />);
    expect(container.querySelector(".brand-logo")).toBeInTheDocument();
    render(<Card className="extra">Body</Card>);
    expect(screen.getByText("Body").closest(".card-shell.extra")).toBeInTheDocument();
    render(<EffortLogIcon />);
    render(<StatCard icon="i" value={5} label="Days" className="extra" />);
    expect(screen.getByText("5")).toBeInTheDocument();
    render(<SignupProgress step={2} total={4} />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "2");
    render(<Snackbar message="Deleted" actionLabel="Undo" onAction={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument();
    render(<Toast toast={{ id: 1, message: "Saved", leaving: false }} />);
    expect(screen.getByText("Saved")).toBeInTheDocument();
    const { container: emptyToast } = render(<Toast toast={null} />);
    expect(emptyToast).toBeEmptyDOMElement();
    render(<ScrollArea id="main-content">Content</ScrollArea>);
    expect(document.getElementById("main-content")).toBeInTheDocument();
  });
  });
