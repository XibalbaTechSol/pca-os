import { describe, expect, it, vi } from "vitest";
import { orderedPalette } from "@/config/openui/palette";
import { PCA_COMPONENT_SPECS } from "@/config/openui/promptSpecs";
import { dispatchOpenUIAction } from "@/lib/openui-actions";
import { normalizeOpenUICode, parseOpenUISegments } from "@/lib/openui-parser";

describe("parseOpenUISegments", () => {
  it("splits prose and closed :::openui blocks cleanly", () => {
    const input =
      "Here is the Prior Auth status.\n:::openui\nroot = Stack([a])\na = NumberTicker(12, \"Clients\")\n:::\nDone.";
    const segs = parseOpenUISegments(input, false);
    expect(segs).toHaveLength(3);
    expect(segs[0].type).toBe("markdown");
    expect(segs[1].type).toBe("openui");
    expect(segs[1].isComplete).toBe(true);
    expect(segs[1].content).toContain("NumberTicker");
    expect(segs[2].type).toBe("markdown");
  });

  it("marks unclosed :::openui blocks incomplete while streaming", () => {
    const segs = parseOpenUISegments("Intro\n:::openui\nroot = Stack([a])", true);
    expect(segs[1].type).toBe("openui");
    expect(segs[1].isComplete).toBe(false);
  });
});

describe("normalizeOpenUICode", () => {
  it("converts named args into positional args using schema order", () => {
    const fakeLib = {
      components: {
        NumberTicker: {
          props: {
            shape: { value: {}, label: {}, unit: {}, prefix: {} },
          },
        },
      },
    };
    const out = normalizeOpenUICode(
      'k = NumberTicker(label="Billed", value=1200, prefix="$")',
      fakeLib,
    );
    expect(out).toBe('k = NumberTicker(1200, "Billed", null, "$")');
  });
});

describe("dispatchOpenUIAction", () => {
  it("dispatches agency:* actions to executeAgencyAction", async () => {
    const executeAgencyAction = vi.fn().mockResolvedValue(undefined);
    await dispatchOpenUIAction(
      {
        type: "agency:sign_pdf",
        humanFriendlyMessage: "Sign F-82009",
        params: { documentId: "doc-1", formNumber: "F-82009" },
      },
      {
        appendToInput: vi.fn(),
        openUrl: vi.fn(),
        executeAgencyAction,
      },
    );
    expect(executeAgencyAction).toHaveBeenCalledWith(
      "sign_pdf",
      { documentId: "doc-1", formNumber: "F-82009" },
      "Sign F-82009",
    );
  });

  it("blocks unsafe javascript: URLs on open_url", async () => {
    const openUrl = vi.fn();
    await dispatchOpenUIAction(
      {
        type: "open_url",
        humanFriendlyMessage: "Open",
        params: { url: "javascript:alert(1)" },
      },
      { appendToInput: vi.fn(), openUrl },
    );
    expect(openUrl).not.toHaveBeenCalled();
  });
});

describe("GAIA + AgencyOS OpenUI Specs & Palette", () => {
  it("includes PdfSignatureViewer and all core AgencyOS components", () => {
    const names = PCA_COMPONENT_SPECS.map((s) => s.name);
    expect(names).toContain("PdfSignatureViewer");
    expect(names).toContain("EVVShiftCard");
    expect(names).toContain("ComplianceGauge");
    expect(names).toContain("CarePlanMatrix");
    expect(names).toContain("ClaimScrubCard");
  });

  it("centers single series color at middle index in orderedPalette", () => {
    const pal = orderedPalette(["#00bbff", "#34d399"], 1);
    expect(pal[1]).toBe("#00bbff");
  });
});
