import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ViewSwitcher from "./ViewSwitcher";

describe("ViewSwitcher", () => {
  it("marks the active mode and reports clicks", () => {
    const onChange = vi.fn();
    render(<ViewSwitcher value="list" onChange={onChange} />);

    expect(
      screen.getByRole("button", { name: "List view" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      screen.getByRole("button", { name: "Kanban view" }).getAttribute("aria-pressed"),
    ).toBe("false");

    fireEvent.click(screen.getByRole("button", { name: "Kanban view" }));
    expect(onChange).toHaveBeenCalledWith("kanban");
  });

  it("only renders the modes a surface allows", () => {
    render(
      <ViewSwitcher value="list" onChange={() => {}} modes={["list", "icons"]} />,
    );

    expect(screen.getByRole("button", { name: "Icon view" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Kanban view" })).toBeNull();
  });
});
