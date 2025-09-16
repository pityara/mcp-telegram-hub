from __future__ import annotations

import pytest

from mcp_telegram_hub.config import TelegramHubConfig


def test_from_env_success():
    config = TelegramHubConfig.from_env(
        {
            "TELEGRAM_BOT_TOKEN": "123:ABC",
            "TELEGRAM_DEFAULT_CHAT_ID": "-100",
            "TELEGRAM_API_BASE": "https://example.com/",
            "TELEGRAM_TIMEOUT": "5.5",
            "TELEGRAM_PROXY": "http://proxy",
        }
    )

    assert config.bot_token == "123:ABC"
    assert config.default_chat_id == "-100"
    assert config.api_base == "https://example.com"
    assert config.timeout == 5.5
    assert config.proxy == "http://proxy"


def test_from_env_missing_token():
    with pytest.raises(KeyError):
        TelegramHubConfig.from_env({})


def test_from_env_invalid_timeout():
    with pytest.raises(ValueError):
        TelegramHubConfig.from_env({"TELEGRAM_BOT_TOKEN": "token", "TELEGRAM_TIMEOUT": "-1"})


def test_from_env_proxy_json_parsing():
    config = TelegramHubConfig.from_env(
        {
            "TELEGRAM_BOT_TOKEN": "123:ABC",
            "TELEGRAM_PROXIES": '{"url": "socks5://localhost:9000"}',
        }
    )

    assert config.proxy == "socks5://localhost:9000"


def test_to_dict_roundtrip():
    config = TelegramHubConfig(
        bot_token="token",
        default_chat_id="chat",
        api_base="https://example.com",
        timeout=3.0,
        proxy="http://proxy",
    )

    assert config.to_dict() == {
        "bot_token": "token",
        "default_chat_id": "chat",
        "api_base": "https://example.com",
        "timeout": 3.0,
        "proxy": "http://proxy",
    }
