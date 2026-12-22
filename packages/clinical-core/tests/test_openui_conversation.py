"""Conversational turns must not collapse into one canned reply.

Regression for the chat loop where "great", "ok" and "tell me more" all
returned the same help menu: the synthesizer matched topic keywords only.
"""

from __future__ import annotations

import os
import sqlite3
import tempfile

import pytest

from clinical_core.db.database import init_db
from clinical_core.openui.synthesizer import synthesize_chat_reply


@pytest.fixture()
def db():
    path = tempfile.mktemp(suffix=".db")
    init_db(path)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()
        os.unlink(path)


def test_follow_up_opens_the_briefing_instead_of_the_menu(db) -> None:
    res = synthesize_chat_reply(db, "tell me more")
    assert res["view"] == "executive"
    assert "full briefing" in res["reply"]
    assert ":::openui" in res["reply"]


def test_acknowledgement_is_contextual_not_the_help_menu(db) -> None:
    res = synthesize_chat_reply(db, "great")
    assert "I can help with clients" not in res["reply"]
    assert "Still on the board" in res["reply"]


def test_acknowledgement_variants_share_one_reply(db) -> None:
    replies = {synthesize_chat_reply(db, m)["reply"] for m in ("ok", "great", "thanks!")}
    assert len(replies) == 1


def test_greeting_is_grounded_in_live_counts(db) -> None:
    res = synthesize_chat_reply(db, "hi")
    assert "Nurse Rachel" in res["reply"]
    assert "active clients" in res["reply"]


def test_unknown_message_offers_help_grounded_in_data(db) -> None:
    res = synthesize_chat_reply(db, "blorp florp")
    assert res["view"] == "chat"
    assert "I can help with clients" in res["reply"]
    assert "active clients" in res["reply"]


def test_topic_message_still_routes_by_topic(db) -> None:
    """Exact conversational matching must not shadow a real topic."""
    res = synthesize_chat_reply(db, "great, now show me the EVV shifts")
    assert res["view"] == "evv"
