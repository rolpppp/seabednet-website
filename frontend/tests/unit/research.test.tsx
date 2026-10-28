import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Collapsible } from "@/components/ui/collapsible";
import { Pending } from "@/components/research/pending";
import { SourceLine } from "@/components/research/source-line";

afterEach(cleanup);

describe("SourceLine", () => {
  it("renders the sentence with runs in mono and the default link", () => {
    const { container } = render(<SourceLine runs={["example_run_a"]} seeds={3} split="test" />);
    expect(container.textContent).toContain("Source: example_run_a · 3 seeds · JODD test split");
    expect(screen.getByText("example_run_a").className).toMatch(/font-mono|text-code/);
    const link = screen.getByRole("link", { name: /Sources & data/ });
    expect(link.getAttribute("href")).toBe("/results#sources");
  });

  it("omits seeds when absent, uses singular, honours dataset and href", () => {
    const { container, rerender } = render(<SourceLine runs={["a_run", "b_run"]} split="val" dataset="Example set" href="/x" />);
    expect(container.textContent).toContain("Source: a_run, b_run · Example set val split");
    expect(screen.getByRole("link", { name: /Sources & data/ }).getAttribute("href")).toBe("/x");
    rerender(<SourceLine runs={["a_run"]} seeds={1} split="test" />);
    expect(container.textContent).toContain("1 seed ·");
  });
});

describe("Pending", () => {
  it("renders its children in the .ph span", () => {
    render(<Pending>Pending export</Pending>);
    const el = screen.getByText("Pending export");
    expect(el.classList.contains("ph")).toBe(true);
    expect(el.getAttribute("aria-disabled")).toBeNull();
  });

  it("sets aria-disabled when disabled", () => {
    render(<Pending disabled>Pending ablation</Pending>);
    expect(screen.getByText("Pending ablation").getAttribute("aria-disabled")).toBe("true");
  });
});

describe("Collapsible", () => {
  it("toggles open and closed", () => {
    const { container } = render(
      <Collapsible summary="Example classes" count={3}>
        body text
      </Collapsible>,
    );
    const details = container.querySelector("details") as HTMLDetailsElement;
    expect(details.open).toBe(false);
    fireEvent.click(screen.getByText("Example classes"));
    expect(details.open).toBe(true);
    fireEvent.click(screen.getByText("Example classes"));
    expect(details.open).toBe(false);
  });

  it("defaultOpen starts open and count is shown", () => {
    const { container } = render(
      <Collapsible summary="Example" count={4} defaultOpen>
        body
      </Collapsible>,
    );
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(true);
    expect(screen.getByText("4")).toBeTruthy();
  });
});
