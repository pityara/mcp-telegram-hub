# mcp-telegram-hub

Utilities for building Telegram bridges for Model Context Protocol (MCP) tools.

## Installation

```bash
pip install -e .
```

## Usage

```python
from mcp_telegram_hub import TelegramHub, TelegramHubConfig

config = TelegramHubConfig.from_env()  # reads TELEGRAM_* variables

with TelegramHub(config) as hub:
    hub.send_message("Hello from MCP!", chat_id="@channel")
```

The hub exposes helpers for sending messages, polling updates and managing
webhooks while taking care of request validation and error handling.
