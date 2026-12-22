import {
  type ActionEvent,
  type ParseResult,
  Renderer,
} from "@openuidev/react-lang";
import { Bookmark, Check, Code2 } from "lucide-react";
import React, { useState } from "react";
import { genericLibrary } from "@/config/openui/genericLibrary";
import {
  OpenUIErrorBoundary,
  OpenUIErrorCard,
} from "@/config/openui/OpenUIErrorBoundary";
import {
  dispatchOpenUIAction,
  type OpenUIActionHandlers,
} from "@/lib/openui-actions";
import { normalizeOpenUICode } from "@/lib/openui-parser";

interface OpenUIRendererProps {
  code: string;
  isStreaming?: boolean;
  actionHandlers: OpenUIActionHandlers;
  onSaveArtifact?: (code: string) => void;
  showToolbar?: boolean;
}

function OpenUIShimmer() {
  return (
    <div className="w-full animate-pulse rounded-2xl bg-zinc-800 p-4">
      <div className="space-y-2.5">
        <div className="h-3 w-full rounded-lg bg-zinc-700/70" />
        <div className="h-3 w-5/6 rounded-lg bg-zinc-700/70" />
        <div className="h-3 w-2/3 rounded-lg bg-zinc-700/70" />
      </div>
      <div className="mt-4 h-24 w-full rounded-xl bg-zinc-700/50" />
    </div>
  );
}

function OpenUIRendererInner({
  code,
  isStreaming = false,
  actionHandlers,
  onSaveArtifact,
  showToolbar = true,
}: OpenUIRendererProps) {
  const normalizedCode = React.useMemo(
    () => normalizeOpenUICode(code ?? "", genericLibrary),
    [code],
  );

  const [failedForCode, setFailedForCode] = useState<string | null>(null);
  const [failureReason, setFailureReason] = useState<string>("");
  const [hasRendered, setHasRendered] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [saved, setSaved] = useState(false);

  const parseFailed = !isStreaming && failedForCode === normalizedCode;

  const handleAction = React.useCallback(
    (event: ActionEvent) => {
      dispatchOpenUIAction(event, actionHandlers).catch((err) => {
        console.error("[OpenUIRenderer] Action dispatch failed:", err);
      });
    },
    [actionHandlers],
  );

  const handleParseResult = React.useCallback(
    (result: ParseResult | null) => {
      if (!result) return;
      if (result.root !== null && !hasRendered) {
        setHasRendered(true);
      }
      const failed = result.root === null && !isStreaming;
      if (failed) {
        const errors = result.meta?.errors;
        const reason = errors?.length
          ? errors
              .map((e: unknown) =>
                typeof e === "string" ? e : JSON.stringify(e),
              )
              .join("; ")
          : "Parse produced no root node";
        setFailedForCode(normalizedCode);
        setFailureReason(reason);
      } else {
        setFailedForCode(null);
        setFailureReason("");
      }
    },
    [normalizedCode, isStreaming, hasRendered],
  );

  if (parseFailed) {
    return <OpenUIErrorCard code={code} error={failureReason} />;
  }

  const showShimmer = isStreaming && !hasRendered;

  return (
    <div className="group relative w-full">
      {showShimmer && <OpenUIShimmer />}
      <div className={showShimmer ? "hidden" : "w-full"}>
        <Renderer
          response={normalizedCode}
          library={genericLibrary}
          isStreaming={isStreaming}
          onAction={handleAction}
          onParseResult={handleParseResult}
          onError={(errors) => {
            if (errors.length > 0) {
              console.error("[OpenUIRenderer] validation errors:", errors);
            }
          }}
        />
      </div>

      {showToolbar && !isStreaming && (
        <details className="mt-2 text-right">
          <summary className="cursor-pointer select-none text-[11px] text-zinc-500 hover:text-zinc-300">Details</summary>
        <div className="mt-1 flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => setShowSource((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2 py-1 text-[11px] text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200"
          >
            <Code2 className="h-3 w-3" />
            {showSource ? "Hide DSL" : "OpenUI DSL"}
          </button>
          {onSaveArtifact && (
            <button
              type="button"
              onClick={() => {
                onSaveArtifact(code);
                setSaved(true);
                setTimeout(() => setSaved(false), 1800);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2 py-1 text-[11px] text-zinc-400 transition hover:bg-zinc-800 hover:text-[#00bbff]"
            >
              {saved ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" />
                  Pinned
                </>
              ) : (
                <>
                  <Bookmark className="h-3 w-3" />
                  Pin Artifact
                </>
              )}
            </button>
          )}
        </div>
        </details>
      )}

      {showSource && (
        <pre className="mt-2 overflow-x-auto rounded-xl bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-400">
          {code}
        </pre>
      )}
    </div>
  );
}

export default function OpenUIRenderer(props: OpenUIRendererProps) {
  return (
    <OpenUIErrorBoundary code={props.code}>
      <div className="my-2 w-full">
        <OpenUIRendererInner {...props} />
      </div>
    </OpenUIErrorBoundary>
  );
}
