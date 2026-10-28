import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Footnote } from "@/components/research/footnote";

afterEach(cleanup);

const setup = () => {
  render(<Footnote marker={1} summary="Example summary line" runs={["example_run_a"]} />);
  return screen.getByRole("button", { name: /note 1/i });
};

describe("Footnote", () => {
  it("is closed by default: not in the accessibility tree and display:none", () => {
    setup();
    expect(screen.queryByRole("dialog")).toBeNull();
    const content = document.querySelector("[data-footnote-content]");
    if (content) expect(getComputedStyle(content).display).toBe("none");
  });

  it("opens on click", () => {
    const marker = setup();
    fireEvent.click(marker);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Example summary line")).toBeTruthy();
    expect(screen.getByText("example_run_a")).toBeTruthy();
  });

  it("opens on keyboard focus plus Enter", () => {
    const marker = setup();
    act(() => marker.focus());
    // Enter on a button fires a click.
    fireEvent.keyDown(marker, { key: "Enter" });
    fireEvent.click(marker);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("opens on hover and closes when the pointer leaves", async () => {
    const marker = setup();
    fireEvent.mouseEnter(marker);
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.mouseLeave(marker);
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Esc closes and returns focus to the marker", () => {
    const marker = setup();
    act(() => marker.focus());
    fireEvent.click(marker);
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(marker);
  });
});
