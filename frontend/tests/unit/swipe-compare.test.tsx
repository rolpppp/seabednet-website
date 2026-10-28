import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SwipeCompare } from "@/components/media/swipe-compare";

afterEach(cleanup);

describe("SwipeCompare", () => {
  it("renders a range input with an accessible name", () => {
    render(<SwipeCompare before={<span>before</span>} after={<span>after</span>} label="Compare image and model output" />);
    const input = screen.getByRole("slider", { name: "Compare image and model output" }) as HTMLInputElement;
    expect(input.type).toBe("range");
    expect(input.value).toBe("50");
  });

  it("ArrowRight changes the value and the --pos variable", () => {
    const { container } = render(
      <SwipeCompare before={<span>before</span>} after={<span>after</span>} label="Compare" defaultValue={40} />,
    );
    const root = container.querySelector("[data-swipe-compare]") as HTMLElement;
    const input = screen.getByRole("slider", { name: "Compare" }) as HTMLInputElement;
    expect(root.style.getPropertyValue("--pos")).toBe("40%");
    fireEvent.keyDown(input, { key: "ArrowRight" });
    expect(input.value).toBe("41");
    expect(root.style.getPropertyValue("--pos")).toBe("41%");
    fireEvent.keyDown(input, { key: "ArrowLeft" });
    fireEvent.keyDown(input, { key: "ArrowLeft" });
    expect(input.value).toBe("39");
  });

  it("shows the default captions", () => {
    render(<SwipeCompare before={<span>b</span>} after={<span>a</span>} label="Compare" />);
    expect(screen.getByText("Image")).toBeTruthy();
    expect(screen.getByText("Model output")).toBeTruthy();
  });
});
