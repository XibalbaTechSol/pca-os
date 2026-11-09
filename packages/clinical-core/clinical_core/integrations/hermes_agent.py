"""Nurse Rachel AI -- real backend: a dedicated, forked Hermes profile
(`nurse-rachel`), created specifically for this product via
`hermes profile create nurse-rachel --no-skills`, invoked one-shot per chat
message via `hermes -p nurse-rachel -z`.

ISOLATION, what's real and what isn't:
- Identity/memory/persona: REAL. `nurse-rachel` is a genuinely separate
  Hermes profile with its own config.yaml, .env, and SOUL.md
  (~/.hermes/profiles/nurse-rachel/SOUL.md) -- it does not see the
  operator's personal memory, SOUL.md, or conversation history. It was
  created with --no-skills so it doesn't inherit the operator's personal
  skill library either.
- Tool access: REAL. Every invocation passes `-t ""` (empty toolsets) --
  confirmed live to produce coherent responses with zero tool-calling
  capability.
- Credentials: NOT YET ISOLATED. This profile currently has no API key of
  its own and falls back to the operator's pooled provider credential
  (openai-codex, confirmed via ~/.hermes/auth.json). That means Nurse
  Rachel's product traffic and the operator's personal Hermes usage
  CONTEND FOR THE SAME RATE LIMIT -- confirmed live during implementation
  (a real 429 was hit testing this exact profile). For genuine hardening,
  give this profile its own dedicated API key: `hermes -p nurse-rachel
  setup model`, pointed at a separate account/key from the operator's
  personal one. Until that happens, treat RATE_LIMITED as an expected,
  recurring outcome, not a bug.

Never add toolsets back to this invocation without a deliberate, explicit
decision -- that's the one line standing between "chat feature" and "any
end user can act through an agent with real-world capability."
"""

import os
import shutil
import subprocess
from typing import Any, Dict, Optional

HERMES_BIN_CANDIDATES = [
    os.path.expanduser("~/.local/bin/hermes"),
]

HERMES_PROFILE = "nurse-rachel"
# Matches ~/.hermes/config.yaml's model.default/model.provider at the time
# this profile was created. The new profile has no model config of its own
# yet, so this is passed explicitly rather than left to inherit silently.
HERMES_MODEL = os.environ.get("NURSE_RACHEL_HERMES_MODEL", "gpt-5.6-luna")
HERMES_PROVIDER = os.environ.get("NURSE_RACHEL_HERMES_PROVIDER", "openai-codex")


def _find_hermes_bin() -> Optional[str]:
    for candidate in HERMES_BIN_CANDIDATES:
        if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return candidate
    return shutil.which("hermes")


def ask(message: str, module_context: Optional[str] = None, timeout: float = 45.0) -> Dict[str, Any]:
    """Send one message to the dedicated nurse-rachel Hermes profile.
    Returns a status dict -- never raises, never fabricates a response.
    The profile's own SOUL.md carries the persona/boundaries; this only
    adds the live module context, which SOUL.md can't know in advance."""
    hermes_bin = _find_hermes_bin()
    if not hermes_bin:
        return {
            "status": "NOT_CONFIGURED",
            "detail": "hermes CLI not found. This feature requires a local Hermes agent "
                      "installation (~/.local/bin/hermes) on the server host.",
        }

    prompt_parts = []
    if module_context:
        prompt_parts.append(f"Current module context:\n{module_context}")
    prompt_parts.append(f"User message: {message}")
    prompt = "\n\n".join(prompt_parts)

    try:
        result = subprocess.run(
            [hermes_bin, "-p", HERMES_PROFILE, "-z", prompt,
             "-m", HERMES_MODEL, "--provider", HERMES_PROVIDER, "-t", ""],
            capture_output=True, text=True, timeout=timeout,
        )
    except subprocess.TimeoutExpired:
        return {"status": "TIMEOUT", "detail": f"No response within {timeout}s."}
    except Exception as exc:  # noqa: BLE001
        return {"status": "ERROR", "detail": f"{type(exc).__name__}: {exc}"}

    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "").strip() or f"exit code {result.returncode}"
        # Rate limiting on the shared pooled credential is an expected,
        # recurring outcome until this profile gets its own dedicated API
        # key (see module docstring) -- surfaced as its own status so the
        # product can show "try again later" instead of a generic error.
        if "rate-limited" in detail.lower() or "usage limit" in detail.lower() or "HTTP 429" in detail:
            return {"status": "RATE_LIMITED", "detail": detail}
        return {"status": "ERROR", "detail": detail}

    reply = (result.stdout or "").strip()
    if not reply:
        return {"status": "ERROR", "detail": "Empty response from hermes."}

    return {"status": "OK", "reply": reply}
