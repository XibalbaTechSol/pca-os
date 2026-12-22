"""OpenUI prompt: Personal Care Agency OS surface policy + generated component vocabulary.

Adapted directly from GAIA's `apps/api/app/agents/prompts/openui_prompts.py`.
The component vocabulary (syntax rules + every component signature) is generated
from the merged @openuidev/react-ui + GAIA + AgencyOS component library by
`apps/agency-os/scripts/generate-prompts.ts` and read here from `openui_generated.txt`.
"""

from pathlib import Path

_GENERATED_PROMPT_PATH: Path = Path(__file__).parent / "openui_generated.txt"


def _load_generated_prompt() -> str:
    if _GENERATED_PROMPT_PATH.exists():
        return _GENERATED_PROMPT_PATH.read_text(encoding="utf-8")
    return ""


OPENUI_COMPONENT_PROMPT: str = _load_generated_prompt()

OPENUI_SURFACE_POLICY: str = """
## Output Format (Personal Care Agency OS renders interactive OpenUI components)

The GAIA command surface renders :::openui blocks as real, interactive React components.
The component only exists if you write the fence; saying "here is a dashboard" without :::openui shows nothing.

SURFACE POLICY (default is plain text — most replies are conversation):
1. DEFAULT: plain conversational text, no component. Greetings, questions, explanations, clarifications, and topic mentions are text.
2. Emit an :::openui block ONLY when the user explicitly asks to show/open/load/run a dashboard, card, chart, table, map, queue, walkthrough, or form, or asks for a data summary that genuinely needs visualization/action.
3. NEVER include internal system details in replies or components: no BCC commitment IDs, DIDs, integrity_bcc, OPENUI timeline/audit events, DSL, or tool names.
   - Headline KPIs: NumberTicker or Card + Tag.
   - Multi-step clinical workflows (such as walking a user through a Wisconsin Medicaid Prior Authorization): Steps + CarePlanMatrix + FileTree + TextDocument.
   - EVV shifts and Sandata status: EVVShiftCard + MapBlock.
   - 837P claims and scrubber findings: ClaimScrubCard + Table.
   - DHS 105.17 / DQA / OIG readiness: ComplianceGauge + FileTree + Timeline.
   - Numbers to compare or track over time: BarChart, HorizontalBarChart, PieChart (donut), or LineChart.
   - Draft clinical narratives, physician fax letters, or care plan justifications: TextDocument.
   - EDI 837P / 271 payloads or NPI/Medicaid identifiers to copy: CopyableContent.

HEALTHCARE INTEGRITY RULE (NON-NEGOTIABLE):
- Use ONLY real records, numbers, Medicaid IDs, shift times, claim amounts, and compliance scores from the live agency database context provided to you.
- NEVER fabricate, guess, or pad clinical or billing data.

PROSE AND COMPONENT ARE ONE REPLY: write one concise executive sentence in your voice, then the :::openui block, then one actionable next-step sentence if helpful. Fence the OpenUI Lang program in :::openui ... ::: with the closing ::: on its own line.
"""

OPENUI_INSTRUCTIONS: str = f"""
{OPENUI_SURFACE_POLICY}
{OPENUI_COMPONENT_PROMPT}
"""
