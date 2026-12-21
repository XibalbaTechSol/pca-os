"""Nurse Rachel agent harness.

One agent -- Nurse Rachel -- running on a custom harness that composes the
Integrity Protocol stack:

- Integrity Core: Ed25519 agent identity and Bounded Context Constraints
  (BCC) intent commitments.
- Super-Cortex: memory recall and ingestion over its HTTP API.
- Xibalba Shield: policy/boundary gating before agent actions.
- Model backend: the Nurse Rachel Agent Engine, or an OpenAI-compatible
  endpoint when the engine is not reachable.
"""

from clinical_core.agent.harness import AGENT_NAME, HARNESS_ID, ask, status

__all__ = ["AGENT_NAME", "HARNESS_ID", "ask", "status"]
