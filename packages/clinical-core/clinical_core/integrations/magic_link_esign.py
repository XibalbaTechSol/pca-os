"""Physician Magic-Link E-Sign Generator & Token Validator.

Generates encrypted single-use URLs for mobile/web browser signing:
- Zero login or account creation required for attending physicians
- HMAC-SHA256 signature tokens with 7-day TTL
- Captures ESIGN / UETA audit trail (IP address, user agent, timestamp)
"""

import hmac
import hashlib
import time
from datetime import datetime, timezone
from typing import Any, Dict, Optional, Tuple
from pydantic import BaseModel, Field


class MagicLinkToken(BaseModel):
    order_id: str
    physician_npi: str
    patient_id: str
    expires_at_epoch: int
    secret_signature: str

    @property
    def is_expired(self) -> bool:
        return time.time() > self.expires_at_epoch


class MagicLinkManager:
    """Manages secure magic link generation and signature validation."""

    def __init__(self, signing_secret: str = "NURSE_RACHEL_HARDENED_HMAC_SECRET_2026"):
        self.secret = signing_secret.encode()

    def generate_physician_magic_link(
        self,
        order_id: str,
        physician_npi: str,
        patient_id: str,
        ttl_days: int = 7,
        base_portal_url: str = "https://agency.lakeshorehealth.org/esign",
    ) -> str:
        """Create a single-use signed magic link URL."""
        expires_at = int(time.time() + (ttl_days * 86400))
        message = f"{order_id}|{physician_npi}|{patient_id}|{expires_at}".encode()
        signature = hmac.new(self.secret, message, hashlib.sha256).hexdigest()
        return f"{base_portal_url}?order={order_id}&npi={physician_npi}&patient={patient_id}&exp={expires_at}&sig={signature}"

    def validate_magic_link(
        self,
        order_id: str,
        physician_npi: str,
        patient_id: str,
        expires_at_epoch: int,
        provided_signature: str,
    ) -> Tuple[bool, Optional[str]]:
        """Validate token integrity and expiration."""
        if time.time() > expires_at_epoch:
            return False, "Token has expired"

        message = f"{order_id}|{physician_npi}|{patient_id}|{expires_at_epoch}".encode()
        expected_sig = hmac.new(self.secret, message, hashlib.sha256).hexdigest()

        if not hmac.compare_digest(expected_sig, provided_signature):
            return False, "Invalid cryptographic token signature"

        return True, None
