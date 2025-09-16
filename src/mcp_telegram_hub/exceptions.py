"""Custom exceptions for Telegram hub interactions."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Mapping, Optional

__all__ = ["TelegramError", "TelegramAPIError"]


class TelegramError(RuntimeError):
    """Base exception for Telegram related failures."""


@dataclass(slots=True)
class TelegramAPIError(TelegramError):
    """Raised when the Telegram Bot API responds with an error."""

    description: str
    status_code: Optional[int] = None
    method: Optional[str] = None
    response: Optional[Mapping[str, Any]] = None
    parameters: Optional[Mapping[str, Any]] = None

    def __str__(self) -> str:  # pragma: no cover - simple string repr
        parts = [self.description]
        if self.method:
            parts.append(f"(method={self.method})")
        if self.status_code is not None:
            parts.append(f"[HTTP {self.status_code}]")
        return " ".join(parts)
