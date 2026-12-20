import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { readStoredViewMode, useViewMode } from "./useViewMode";

describe("useViewMode", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("defaults to the fallback and persists changes across mounts", () => {
    const first = renderHook(() => useViewMode("referral-pipeline", "list"));
    expect(first.result.current[0]).toBe("list");

    act(() => first.result.current[1]("kanban"));
    expect(first.result.current[0]).toBe("kanban");
    first.unmount();

    const second = renderHook(() => useViewMode("referral-pipeline", "list"));
    expect(second.result.current[0]).toBe("kanban");
  });

  it("ignores a stored mode that is not allowed for the surface", () => {
    window.localStorage.setItem("pca:view-mode:contacts-directory", "kanban");
    expect(readStoredViewMode("contacts-directory", "list", ["list", "icons"])).toBe(
      "list",
    );
  });

  it("ignores unknown stored values", () => {
    window.localStorage.setItem("pca:view-mode:referral-pipeline", "timeline");
    expect(readStoredViewMode("referral-pipeline", "icons")).toBe("icons");
  });
});
