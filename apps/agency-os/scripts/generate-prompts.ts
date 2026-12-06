/**
 * Generate the OpenUI component vocabulary prompt consumed by the Python backend.
 * Adapted directly from GAIA's `scripts/openui/generate-prompts.ts`.
 *
 * Merges `@openuidev/react-ui`'s `openuiLibrary.toSpec()` with Personal Care Agency OS's
 * custom component specs (`src/config/openui/promptSpecs.ts`), strips the "generate
 * realistic/plausible data" rule (zero fabrication in healthcare), strips em/en dashes,
 * and writes `packages/clinical-core/clinical_core/openui/openui_generated.txt`.
 *
 * Usage:
 *   npm run openui:prompts        # regenerate
 *   npm run openui:check          # exit non-zero if committed prompt drifted
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createLibrary,
  defineComponent,
  generatePrompt,
  type PromptSpec,
} from "@openuidev/react-lang";
import {
  openuiAdditionalRules,
  openuiExamples,
  openuiLibrary,
} from "@openuidev/react-ui/genui-lib";
import { PCA_COMPONENT_SPECS } from "../src/config/openui/promptSpecs";

const OUT_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../packages/clinical-core/clinical_core/openui/openui_generated.txt",
);

// lang-core hardcodes this rule into every prompt; Personal Care Agency OS renders
// real clinical/Medicaid data only, so inventing numbers is strictly forbidden.
const FABRICATE_DATA_RULE =
  "- When asked about data, generate realistic/plausible data\n";

function render(spec: PromptSpec): string {
  const prompt = generatePrompt(spec);
  if (!prompt.includes(FABRICATE_DATA_RULE)) {
    throw new Error(
      "lang-core's plausible-data rule changed wording: re-check generatePrompt output",
    );
  }
  return prompt.replace(FABRICATE_DATA_RULE, "").replace(/[—–]/g, "-");
}

function buildSpec(): PromptSpec {
  const gaiaSpecs = PCA_COMPONENT_SPECS.filter((s) => s.group === "GAIA");
  const agencySpecs = PCA_COMPONENT_SPECS.filter((s) => s.group === "AgencyOS");

  const customLibSpec = createLibrary({
    components: PCA_COMPONENT_SPECS.map((spec) =>
      defineComponent({
        name: spec.name,
        description: spec.description,
        props: spec.props,
        component: () => null,
      }),
    ),
    componentGroups: [
      {
        name: "GAIA Components",
        components: gaiaSpecs.map((s) => s.name),
      },
      {
        name: "Personal Care Agency OS Components",
        components: agencySpecs.map((s) => s.name),
      },
    ],
  }).toSpec();

  const reactUiSpec = openuiLibrary.toSpec();
  return {
    ...reactUiSpec,
    components: { ...reactUiSpec.components, ...customLibSpec.components },
    componentGroups: [
      ...(reactUiSpec.componentGroups ?? []),
      ...(customLibSpec.componentGroups ?? []),
    ],
    examples: openuiExamples,
    additionalRules: [
      ...(openuiAdditionalRules ?? []),
      "NEVER invent clinical data, Medicaid IDs, EVV shift times, claim amounts, or compliance scores. Use only real records returned by the agency database.",
    ],
    preamble: "",
  };
}

const rendered = render(buildSpec());
const isCheck = process.argv.includes("--check");

if (isCheck) {
  if (!existsSync(OUT_PATH)) {
    console.error(`Missing generated prompt: ${OUT_PATH}`);
    process.exit(1);
  }
  const existing = readFileSync(OUT_PATH, "utf-8");
  if (existing !== rendered) {
    console.error(
      `OpenUI prompt drift detected in ${OUT_PATH}. Run 'npm run openui:prompts' to update.`,
    );
    process.exit(1);
  }
  console.log(`OpenUI prompt up-to-date (${rendered.length} chars).`);
} else {
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, rendered, "utf-8");
  console.log(`Wrote ${rendered.length} chars to ${OUT_PATH}`);
}
