"""HTTP client wrapper for interacting with the Telegram Bot API."""

from __future__ import annotations

from typing import Any, Dict, Iterable, Mapping, Optional

import httpx

from .config import TelegramHubConfig
from .exceptions import TelegramAPIError

__all__ = ["TelegramHub"]


class TelegramHub:
    """High level helper around the Telegram Bot API.

    The class provides convenience methods for the API endpoints most commonly
    used by MCP-based tools: sending messages, retrieving updates during polling
    and managing webhooks. All interactions are routed through a single
    :class:`httpx.Client` instance which can either be provided externally or
    created automatically.
    """

    def __init__(
        self,
        config: TelegramHubConfig,
        *,
        client: Optional[httpx.Client] = None,
        transport: Optional[httpx.BaseTransport] = None,
    ) -> None:
        self._config = config
        self._owns_client = client is None

        if client is not None and transport is not None:
            raise ValueError("client and transport arguments are mutually exclusive")

        if client is None:
            base_url = f"{config.api_base}/bot{config.bot_token}"
            client_kwargs = {
                "base_url": base_url,
                "timeout": config.timeout,
                "transport": transport,
            }
            if config.proxy is not None:
                client_kwargs["proxy"] = config.proxy
            self._client = httpx.Client(**client_kwargs)
        else:
            self._client = client

    @property
    def config(self) -> TelegramHubConfig:
        """Return the configuration associated with the hub."""

        return self._config

    def close(self) -> None:
        """Close the underlying HTTP client if owned by the hub."""

        if self._owns_client:
            self._client.close()

    def __enter__(self) -> "TelegramHub":
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        self.close()

    def send_message(
        self,
        text: str,
        *,
        chat_id: Optional[str] = None,
        parse_mode: Optional[str] = None,
        disable_web_page_preview: Optional[bool] = None,
        disable_notification: Optional[bool] = None,
        reply_to_message_id: Optional[int] = None,
        reply_markup: Optional[Mapping[str, Any]] = None,
    ) -> Mapping[str, Any]:
        """Send a text message to the specified chat."""

        payload: Dict[str, Any] = {"text": text}
        payload.update(
            self._filter_none(
                chat_id=chat_id or self._config.default_chat_id,
                parse_mode=parse_mode,
                disable_web_page_preview=disable_web_page_preview,
                disable_notification=disable_notification,
                reply_to_message_id=reply_to_message_id,
                reply_markup=reply_markup,
            )
        )

        if "chat_id" not in payload or payload["chat_id"] is None:
            raise ValueError("chat_id must be provided either explicitly or via default_chat_id")

        return self._call("sendMessage", payload)

    def get_updates(
        self,
        *,
        offset: Optional[int] = None,
        limit: Optional[int] = None,
        timeout: Optional[int] = None,
        allowed_updates: Optional[Iterable[str]] = None,
    ) -> Iterable[Mapping[str, Any]]:
        """Retrieve incoming updates using long polling."""

        payload = self._filter_none(
            offset=offset,
            limit=limit,
            timeout=timeout,
            allowed_updates=list(allowed_updates) if allowed_updates is not None else None,
        )
        result = self._call("getUpdates", payload)
        if not isinstance(result, list):  # pragma: no cover - defensive branch
            raise TelegramAPIError(
                "Telegram returned an unexpected payload", method="getUpdates", response=result
            )
        return result

    def set_webhook(
        self,
        url: str,
        *,
        secret_token: Optional[str] = None,
        drop_pending_updates: Optional[bool] = None,
        allowed_updates: Optional[Iterable[str]] = None,
    ) -> Mapping[str, Any]:
        """Register a webhook endpoint for the bot."""

        payload = self._filter_none(
            url=url,
            secret_token=secret_token,
            drop_pending_updates=drop_pending_updates,
            allowed_updates=list(allowed_updates) if allowed_updates is not None else None,
        )
        return self._call("setWebhook", payload)

    def delete_webhook(self, *, drop_pending_updates: Optional[bool] = None) -> Mapping[str, Any]:
        """Remove the configured webhook."""

        payload = self._filter_none(drop_pending_updates=drop_pending_updates)
        return self._call("deleteWebhook", payload)

    def call_method(self, method: str, payload: Mapping[str, Any]) -> Any:
        """Call an arbitrary Telegram method.

        This lower level helper exists so callers can interact with endpoints that
        are not explicitly wrapped by the hub. ``payload`` must already be
        serialisable as JSON.
        """

        return self._call(method, dict(payload))

    def _call(self, method: str, payload: Mapping[str, Any]) -> Any:
        try:
            response = self._client.post(method, json=payload)
        except httpx.TimeoutException as exc:
            raise TelegramAPIError(
                "Telegram request timed out", method=method
            ) from exc
        except httpx.HTTPError as exc:
            raise TelegramAPIError(
                "Telegram request failed", method=method
            ) from exc

        return self._decode_response(method, response)

    def _decode_response(self, method: str, response: httpx.Response) -> Any:
        status_code = response.status_code
        try:
            payload = response.json()
        except ValueError as exc:
            raise TelegramAPIError(
                "Failed to decode Telegram response as JSON",
                method=method,
                status_code=status_code,
            ) from exc

        if not isinstance(payload, Mapping):
            raise TelegramAPIError(
                "Unexpected Telegram response type",
                method=method,
                status_code=status_code,
                response=payload,
            )

        if not payload.get("ok", False):
            description = payload.get("description") or "Telegram API returned ok=False"
            parameters = payload.get("parameters") if isinstance(payload.get("parameters"), Mapping) else None
            raise TelegramAPIError(
                description,
                method=method,
                status_code=status_code,
                response=payload,
                parameters=parameters,
            )

        return payload.get("result")

    @staticmethod
    def _filter_none(**values: Any) -> Dict[str, Any]:
        return {key: value for key, value in values.items() if value is not None}
