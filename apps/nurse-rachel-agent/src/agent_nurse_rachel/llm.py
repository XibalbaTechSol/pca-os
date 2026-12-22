"""LLM provider selection for nurse-rachel.

Inference runs on AMD TokenLab (OpenAI-compatible). Credentials are resolved
from the first of these that is set, so the agent works whether its secret is
provisioned for itself or inherited from the operator's Hermes environment:

    LLM_API_KEY  ->  AMD_TOKENLAB_API_KEY  ->  TOKENLAB_API_KEY

The endpoint resolves ``LLM_BASE_URL`` -> ``TOKENLAB_BASE_URL`` -> the public
TokenLab URL, and the model is ``LLM_MODEL`` (default ``DeepSeek-V4.1-Flash``).
Secrets live in ``.env`` locally / as workspace secrets when deployed, never in
source.
"""

from __future__ import annotations

import os

from langchain_openai import ChatOpenAI
from pydantic import SecretStr
from langchain_core.language_models import BaseChatModel

MODEL = os.environ.get("LLM_MODEL", "DeepSeek-V4.1-Flash")
BASE_URL = (
    os.environ.get("LLM_BASE_URL")
    or os.environ.get("TOKENLAB_BASE_URL")
    or "https://api.tokenlab.amd.com/v1"
).rstrip("/")

_API_KEY_VARS = ("LLM_API_KEY", "AMD_TOKENLAB_API_KEY", "TOKENLAB_API_KEY")


def resolve_api_key() -> str:
    """First configured token, in precedence order; empty when none is set."""
    for name in _API_KEY_VARS:
        value = (os.environ.get(name) or "").strip()
        if value:
            return value
    return ""


def build_llm(temperature: float = 0) -> BaseChatModel:
    api_key = resolve_api_key()
    if not api_key:
        raise RuntimeError(
            "No LLM credential found; set LLM_API_KEY (or AMD_TOKENLAB_API_KEY / "
            "TOKENLAB_API_KEY) in .env or project secrets"
        )
    return ChatOpenAI(
        model=MODEL,
        api_key=SecretStr(api_key),
        base_url=BASE_URL,
        temperature=temperature,
        # Bound a stalled endpoint instead of hanging the agent turn forever.
        timeout=float(os.environ.get("LLM_TIMEOUT_S", "120")),
        max_retries=int(os.environ.get("LLM_MAX_RETRIES", "1")),
    )
