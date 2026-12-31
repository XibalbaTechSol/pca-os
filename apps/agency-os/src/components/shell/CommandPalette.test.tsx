import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CommandPalette from "./CommandPalette";
import { useAgencyStore } from "@/store/agencyStore";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("CommandPalette", () => {
  it("filters modules and navigates on selection", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
    const onClose = vi.fn();
    useAgencyStore.setState({
      activeView: "dashboard",
      theme: "clinical-light",
    });

    render(<CommandPalette open={true} onClose={onClose} />);

    const input = screen.getByPlaceholderText(/Search modules, clients, referrals/i);
    fireEvent.change(input, { target: { value: "Assessments" } });

    const btn = screen.getByRole("button", { name: /Clinical Assessments & Goal Banks/i });
    fireEvent.click(btn);

    expect(useAgencyStore.getState().activeView).toBe("assessments");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
