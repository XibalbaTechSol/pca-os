"""LLM provider selection for nurse-rachel.

Inference runs on AMD TokenLab (OpenAI-compatible). The credential is the
shared ``LLM_API_KEY`` secret (the operator's AMD TokenLab key, as used by
Hermes via ``AMD_TOKENLAB_API_KEY``), set in ``.env`` locally / as a
workspace secret when deployed — never in source. Override the model with
``LLM_MODEL`` and the endpoint with ``LLM_BASE_URL`` (see env.example).
"""

from __future__ import annotations

import os

from langchain_openai import ChatOpenAI
from pydantic import SecretStr
from langchain_core.language_models import BaseChatModel

MODEL = os.environ.get("LLM_MODEL", "DeepSeek-V4.1-Flash")
BASE_URL = os.environ.get(
    "LLM_BASE_URL", "https://api.tokenlab.amd.com/v1"
).rstrip("/")


def build_llm(temperature: float = 0) -> BaseChatModel:
    api_key = os.environ.get("LLM_API_KEY", "")
    if not api_key:
        raise RuntimeError("LLM_API_KEY is missing; add it to .env or project secrets")
    return ChatOpenAI(
        model=MODEL,
        api_key=SecretStr(api_key),
        base_url=BASE_URL,
        temperature=temperature,
    )
