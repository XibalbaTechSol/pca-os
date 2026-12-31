import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import LandingPage from "./LandingPage";
import { api } from "@/lib/api";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("LandingPage", () => {
  it("renders hero, switches showcase tabs, opens module preview modal, and calls auth callbacks", async () => {
    vi.spyOn(api, "health").mockResolvedValue({
      status: "HEALTHY",
      modules_active: 35,
    });
    const onSignIn = vi.fn();
    const onSignUp = vi.fn();
    const onSetTheme = vi.fn();

    render(
      <LandingPage
        theme="clinical-light"
        onSetTheme={onSetTheme}
        onSignIn={onSignIn}
        onSignUp={onSignUp}
      />,
    );

    expect(screen.getByText(/Every clinical workflow/i)).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText(/API Online · 35 modules/i)).toBeTruthy();
    });

    // Switch interactive showcase tab
    fireEvent.click(screen.getByRole("tab", { name: /EHR & Assessments/i }));
    expect(screen.getByText(/60-Day Reassessment & Goal Bank Progress/i)).toBeTruthy();

    // Open module preview window pop-up
    fireEvent.click(screen.getByText("Referral & Intake"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText(/Auto-creates linked care contacts/i)).toBeTruthy();

    // Trigger Sign In from preview modal
    fireEvent.click(screen.getByRole("button", { name: /Sign In to Open/i }));
    expect(onSignIn).toHaveBeenCalledTimes(1);

    // Toggle dark theme
    fireEvent.click(screen.getByRole("button", { name: "Dark theme" }));
    expect(onSetTheme).toHaveBeenCalledWith("clinical-dark");

    // Sign Up CTA
    fireEvent.click(screen.getByRole("button", { name: /Create Operator Account/i }));
    expect(onSignUp).toHaveBeenCalledTimes(1);
  });

  it("maintains claims discipline without asserting certification as achieved", async () => {
    vi.spyOn(api, "health").mockRejectedValue(new Error("offline"));
    render(<LandingPage onSignIn={vi.fn()} onSignUp={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText(/Status unavailable/i)).toBeTruthy();
    });
    expect(screen.getByText(/not claimed as achieved/i)).toBeTruthy();
  });
});
