from __future__ import annotations

import json

import httpx
import pytest

from mcp_telegram_hub.client import TelegramHub
from mcp_telegram_hub.config import TelegramHubConfig
from mcp_telegram_hub.exceptions import TelegramAPIError


def make_transport(assertion):
    def handler(request: httpx.Request) -> httpx.Response:
        return assertion(request)

    return httpx.MockTransport(handler)


def test_send_message_uses_default_chat():
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        payload = json.loads(request.content.decode())
        assert payload["chat_id"] == "chat"
        assert payload["text"] == "Hello"
        return httpx.Response(200, json={"ok": True, "result": {"message_id": 1}})

    transport = make_transport(handler)
    hub = TelegramHub(TelegramHubConfig(bot_token="token", default_chat_id="chat"), transport=transport)

    result = hub.send_message("Hello")

    assert result == {"message_id": 1}
    assert len(calls) == 1
    hub.close()


def test_send_message_requires_chat_id():
    hub = TelegramHub(
        TelegramHubConfig(bot_token="token"),
        transport=make_transport(lambda request: httpx.Response(200, json={"ok": True, "result": {}})),
    )

    with pytest.raises(ValueError):
        hub.send_message("Hello")

    hub.close()


def test_http_timeout_is_wrapped():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.TimeoutException("boom")

    hub = TelegramHub(TelegramHubConfig(bot_token="token", default_chat_id="chat"), transport=make_transport(handler))

    with pytest.raises(TelegramAPIError) as exc:
        hub.send_message("Hello")

    assert "timed out" in str(exc.value).lower()
    hub.close()


def test_get_updates_payload_and_response():
    def handler(request: httpx.Request) -> httpx.Response:
        payload = json.loads(request.content.decode())
        assert payload == {"offset": 5, "limit": 10, "allowed_updates": ["message"]}
        return httpx.Response(200, json={"ok": True, "result": [1, 2]})

    hub = TelegramHub(
        TelegramHubConfig(bot_token="token"),
        transport=make_transport(handler),
    )

    assert list(hub.get_updates(offset=5, limit=10, allowed_updates=["message"])) == [1, 2]
    hub.close()


def test_error_payload_raises_api_error():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            400,
            json={
                "ok": False,
                "description": "Bad Request",
                "parameters": {"retry_after": 10},
            },
        )

    hub = TelegramHub(TelegramHubConfig(bot_token="token", default_chat_id="chat"), transport=make_transport(handler))

    with pytest.raises(TelegramAPIError) as exc:
        hub.send_message("Hello")

    assert exc.value.parameters == {"retry_after": 10}
    assert exc.value.status_code == 400
    hub.close()
