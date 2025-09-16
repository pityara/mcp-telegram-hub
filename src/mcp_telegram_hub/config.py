"""Configuration helpers for the Telegram hub."""

from __future__ import annotations

from dataclasses import dataclass
import json
import os
from typing import Any, Dict, Mapping, Optional

__all__ = ["TelegramHubConfig"]


@dataclass(slots=True)
class TelegramHubConfig:
    """Configuration options for :class:`~mcp_telegram_hub.client.TelegramHub`.

    Parameters
    ----------
    bot_token:
        Telegram bot token obtained from BotFather. The token is stripped of
        whitespace during validation and must not be empty.
    default_chat_id:
        Optional chat identifier that is used when ``send_message`` is invoked
        without explicitly providing ``chat_id``.
    api_base:
        Base URL of the Telegram Bot API. Defaults to the public Telegram API.
    timeout:
        Request timeout in seconds. Must be strictly positive.
    proxy:
        Optional proxy URL understood by :class:`httpx.Client`.
    """

    bot_token: str
    default_chat_id: Optional[str] = None
    api_base: str = "https://api.telegram.org"
    timeout: float = 10.0
    proxy: Optional[str] = None

    def __post_init__(self) -> None:
        token = self.bot_token.strip()
        if not token:
            raise ValueError("bot_token must not be empty")
        self.bot_token = token

        self.api_base = self.api_base.rstrip("/") or "https://api.telegram.org"

        if self.timeout <= 0:
            raise ValueError("timeout must be positive")

        if self.proxy is not None:
            proxy = self.proxy.strip()
            if not proxy:
                self.proxy = None
            else:
                self.proxy = proxy

        if self.default_chat_id is not None and str(self.default_chat_id).strip() == "":
            self.default_chat_id = None

    @classmethod
    def from_env(
        cls,
        env: Optional[Mapping[str, str]] = None,
        *,
        prefix: str = "TELEGRAM_",
    ) -> "TelegramHubConfig":
        """Create configuration from environment variables.

        Parameters
        ----------
        env:
            Optional mapping to read values from. Defaults to :data:`os.environ`.
        prefix:
            Prefix used for variable names. ``TELEGRAM_`` by default.

        Recognised keys are:

        ``{prefix}BOT_TOKEN`` (required)
            Telegram bot token.
        ``{prefix}DEFAULT_CHAT_ID`` (optional)
            Default chat identifier used when one is not supplied explicitly.
        ``{prefix}API_BASE`` (optional)
            Alternative API endpoint. Trailing slashes are ignored.
        ``{prefix}TIMEOUT`` (optional)
            Request timeout in seconds. Must be a positive float.
        ``{prefix}PROXY`` (optional)
            Proxy URL used for all requests. ``{prefix}PROXIES`` is still
            recognised for backwards compatibility and behaves the same way.
        """

        if env is None:
            env = os.environ

        token_key = f"{prefix}BOT_TOKEN"
        token = env.get(token_key, "").strip()
        if not token:
            raise KeyError(f"Missing required environment variable: {token_key}")

        default_chat_id = env.get(f"{prefix}DEFAULT_CHAT_ID")
        api_base = env.get(f"{prefix}API_BASE", "https://api.telegram.org")

        timeout = cls._read_timeout(env.get(f"{prefix}TIMEOUT"))
        proxy = cls._read_proxy(env.get(f"{prefix}PROXY") or env.get(f"{prefix}PROXIES"))

        return cls(
            bot_token=token,
            default_chat_id=default_chat_id,
            api_base=api_base,
            timeout=timeout,
            proxy=proxy,
        )

    @staticmethod
    def _read_timeout(raw: Optional[str]) -> float:
        if raw is None or raw.strip() == "":
            return 10.0
        try:
            value = float(raw)
        except ValueError as exc:  # pragma: no cover - defensive branch
            raise ValueError("timeout must be a float") from exc
        if value <= 0:
            raise ValueError("timeout must be positive")
        return value

    @classmethod
    def _read_proxy(cls, raw: Optional[str]) -> Optional[str]:
        if raw is None:
            return None
        raw = raw.strip()
        if not raw:
            return None
        if raw.startswith("{"):
            return cls._parse_proxy_json(raw)
        return raw

    @staticmethod
    def _parse_proxy_json(raw: str) -> str:
        try:
            data = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise ValueError("proxy configuration JSON could not be decoded") from exc
        if not isinstance(data, Mapping):
            raise ValueError("proxy configuration JSON must describe an object")
        for key in ("url", "proxy"):
            if key in data:
                value = str(data[key]).strip()
                if not value:
                    raise ValueError("proxy URL must not be empty")
                return value
        raise ValueError("proxy configuration JSON must contain a 'url' field")

    def to_dict(self) -> Dict[str, Any]:
        """Serialize the configuration to a dictionary for introspection."""

        return {
            "bot_token": self.bot_token,
            "default_chat_id": self.default_chat_id,
            "api_base": self.api_base,
            "timeout": self.timeout,
            "proxy": self.proxy,
        }
