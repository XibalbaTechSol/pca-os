import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AssessmentsView from "./AssessmentsView";
import { api } from "@/lib/api";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SAMPLE_ASSESSMENTS = [
  {
    id: "asm-001",
    client_id: "c-arthur",
    client_name: "Arthur Kowalski",
    type: "Comprehensive Clinical Reassessment (60-Day)",
    assessor_name: "Patricia Nolan, RN",
    date_conducted: "2026-11-05",
    next_due_date: "2027-01-04",
    days_remaining: 55,
    is_overdue: false,
    status: "APPROVED",
    goals: [
      {
        id: "g-101",
        domain: "Mobility & Fall Prevention",
        objective: "Sit-to-stand transfer with walker",
        baseline_pct: 20,
        current_pct: 65,
        target_pct: 80,
        status: "IN_PROGRESS",
      },
    ],
  },
];

const SAMPLE_GOALS = [
  {
    id: "gb-adl-01",
    category: "Activities of Daily Living (ADLs)",
    title: "Independent Transfer Assist",
    description: "Safe transfer from bed/chair to mobility device.",
    suggested_mastery_pct: 85,
  },
];

describe("AssessmentsView", () => {
  it("loads assessments, opens detail slide-out drawer, switches to goal bank, and opens creation modal", async () => {
    vi.spyOn(api, "listAssessments").mockResolvedValue({
      status: "SUCCESS",
      count: 1,
      assessments: SAMPLE_ASSESSMENTS,
    });
    vi.spyOn(api, "listGoalBanks").mockResolvedValue({
      status: "SUCCESS",
      count: 1,
      goal_banks: SAMPLE_GOALS,
    });

    render(<AssessmentsView />);

    await waitFor(() => {
      expect(screen.getByText("Arthur Kowalski")).toBeTruthy();
    });

    // Open slide-out drawer
    fireEvent.click(screen.getByText("Arthur Kowalski"));
    expect(screen.getByText(/Sit-to-stand transfer with walker/i)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Close Arthur Kowalski/i));

    // Switch to Goal Bank Library tab
    fireEvent.click(screen.getByRole("tab", { name: /Goal Bank Library/i }));
    expect(screen.getByText("Independent Transfer Assist")).toBeTruthy();

    // Open New Assessment modal pop-up
    fireEvent.click(screen.getByRole("button", { name: "New Assessment" }));
    expect(screen.getByText("Record Clinical Assessment")).toBeTruthy();
  });

  it("renders error banner and retries on failure", async () => {
    const spy = vi
      .spyOn(api, "listAssessments")
      .mockRejectedValueOnce(new Error("Network down"))
      .mockResolvedValueOnce({ status: "SUCCESS", count: 1, assessments: SAMPLE_ASSESSMENTS });
    vi.spyOn(api, "listGoalBanks").mockResolvedValue({
      status: "SUCCESS",
      count: 1,
      goal_banks: SAMPLE_GOALS,
    });

    render(<AssessmentsView />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    await waitFor(() => {
      expect(screen.getByText("Arthur Kowalski")).toBeTruthy();
    });
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
