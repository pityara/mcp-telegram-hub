"""High-level helpers for integrating Telegram with the Model Context Protocol.

This package provides a small HTTP client abstraction over the Telegram Bot API
so that MCP tools can interact with Telegram chats in a predictable way.
"""

from .config import TelegramHubConfig
from .client import TelegramHub
from .exceptions import TelegramAPIError

__all__ = [
    "TelegramHubConfig",
    "TelegramHub",
    "TelegramAPIError",
]
