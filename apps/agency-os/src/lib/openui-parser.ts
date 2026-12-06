/**
 * OpenUI streaming fence parser and positional argument normalizer.
 * Adapted directly from GAIA's `libs/shared/ts/src/utils/openui-parser.ts`.
 */

export interface OpenUILibraryLike {
  components: Record<string, { props: { shape: Record<string, unknown> } }>;
}

export interface ContentSegment {
  type: "markdown" | "openui";
  content: string;
  isComplete: boolean;
  offset: number;
}

const OPENUI_OPEN = ":::openui";
const OPENUI_CLOSE = "\n:::";

function findFenceCloseStart(text: string, from: number): number {
  let searchFrom = from;
  while (searchFrom < text.length) {
    const candidate = text.indexOf(OPENUI_CLOSE, searchFrom);
    if (candidate === -1) return -1;
    const afterClose = candidate + OPENUI_CLOSE.length;
    if (
      afterClose >= text.length ||
      !text.slice(afterClose).startsWith("openui")
    ) {
      return candidate;
    }
    searchFrom = afterClose;
  }
  return -1;
}

/**
 * Parse response text into segments of markdown and OpenUI blocks.
 * During streaming, an unclosed :::openui block is returned with isComplete=false
 * so the renderer shows a shimmer instead of flashing raw DSL.
 */
export function parseOpenUISegments(
  text: string,
  isStreaming: boolean,
): ContentSegment[] {
  if (!text?.includes(OPENUI_OPEN)) {
    return [
      { type: "markdown", content: text || "", isComplete: true, offset: 0 },
    ];
  }

  const segments: ContentSegment[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const openIdx = text.indexOf(OPENUI_OPEN, cursor);

    if (openIdx === -1) {
      const remaining = text.slice(cursor);
      if (remaining) {
        segments.push({
          type: "markdown",
          content: remaining,
          isComplete: true,
          offset: cursor,
        });
      }
      break;
    }

    if (openIdx > cursor) {
      const markdownBefore = text.slice(cursor, openIdx);
      if (markdownBefore.trim()) {
        segments.push({
          type: "markdown",
          content: markdownBefore,
          isComplete: true,
          offset: cursor,
        });
      }
    }

    const contentStart = openIdx + OPENUI_OPEN.length;
    const closeIdx = findFenceCloseStart(text, contentStart);

    if (closeIdx !== -1) {
      const openUIContent = text.slice(contentStart, closeIdx).trim();
      if (openUIContent) {
        segments.push({
          type: "openui",
          content: openUIContent,
          isComplete: true,
          offset: openIdx,
        });
      }
      cursor = closeIdx + OPENUI_CLOSE.length;
    } else {
      const openUIContent = text.slice(contentStart).trim();
      if (openUIContent) {
        segments.push({
          type: "openui",
          content: openUIContent,
          isComplete: !isStreaming,
          offset: openIdx,
        });
      }
      break;
    }
  }

  return segments.filter((s) => s.content.trim().length > 0);
}

function splitTopLevelArgs(s: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let inStr = false;
  let esc = false;
  let start = 0;

  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (esc) {
      esc = false;
      continue;
    }
    if (c === "\\" && inStr) {
      esc = true;
      continue;
    }
    if (c === '"') {
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") depth--;
    else if (c === "," && depth === 0) {
      args.push(s.slice(start, i));
      start = i + 1;
    }
  }
  args.push(s.slice(start));
  return args;
}

function parseNamedArg(arg: string): { name: string; value: string } | null {
  const trimmed = arg.trim();
  const m = trimmed.match(/^([a-z_][a-zA-Z0-9_]*)\s*=\s*([\s\S]*)$/);
  if (!m) return null;
  return { name: m[1], value: m[2].trim() };
}

/**
 * Convert OpenUI code that uses named args (`key=value`) into the positional
 * form `@openuidev/react-lang` expects, using the library's schema field order.
 */
export function normalizeOpenUICode(
  code: string,
  library: OpenUILibraryLike,
): string {
  const lines = code.split("\n");

  return lines
    .map((line) => {
      const m = line.match(/^(\s*\w+\s*=\s*)([A-Z]\w*)\(([\s\S]*)\)(\s*)$/);
      if (!m) return line;

      const [, prefix, compName, argsStr, suffix] = m;
      const compDef = library.components[compName];
      if (!compDef?.props?.shape) return line;

      const rawArgs = splitTopLevelArgs(argsStr);
      const parsedArgs = rawArgs.map(parseNamedArg);
      if (!parsedArgs.some((p) => p !== null)) return line;

      const fieldOrder = Object.keys(compDef.props.shape);
      const positional: (string | undefined)[] = [];
      let posIdx = 0;

      for (let i = 0; i < rawArgs.length; i++) {
        const named = parsedArgs[i];
        if (named) {
          const idx = fieldOrder.indexOf(named.name);
          if (idx !== -1) {
            positional[idx] = named.value;
          }
        } else {
          while (positional[posIdx] !== undefined) posIdx++;
          positional[posIdx] = rawArgs[i].trim();
          posIdx++;
        }
      }

      let lastDefined = positional.length - 1;
      while (lastDefined >= 0 && positional[lastDefined] === undefined) {
        lastDefined--;
      }

      const finalArgs: string[] = [];
      for (let i = 0; i <= lastDefined; i++) {
        finalArgs.push(positional[i] ?? "null");
      }

      return `${prefix}${compName}(${finalArgs.join(", ")})${suffix}`;
    })
    .join("\n");
}
