"""
Minimal async Groq client.

Groq exposes an OpenAI-compatible chat/completions endpoint, so we just
post a JSON body and pull `choices[0].message.content` out. We stay off
the `openai` SDK to keep the dependency surface small.

Every endpoint in the DataWiz backend uses `chat_json()` — it enables
Groq's JSON mode so the model must return a parseable JSON object that
the FastAPI handler can pass straight through to the frontend. No free-
form prose, no regex cleanup, no prompt injection of "return JSON only".
"""
from __future__ import annotations

import asyncio
import json
import os
from typing import Any, Dict, List, Optional

import httpx


GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
DEFAULT_MODEL = os.environ.get("GROQ_MODEL", "llama-3.3-70b-versatile")


class GroqError(RuntimeError):
    pass


class GroqClient:
    def __init__(
        self,
        api_key: Optional[str] = None,
        model: str = DEFAULT_MODEL,
        timeout: float = 60.0,
    ):
        self.api_key = api_key or os.environ.get("GROQ_API_KEY")
        self.model = model
        self._client = httpx.AsyncClient(timeout=timeout)

    @property
    def ready(self) -> bool:
        return bool(self.api_key)

    async def close(self) -> None:
        await self._client.aclose()

    async def chat(
        self,
        messages: List[Dict[str, Any]],
        *,
        temperature: float = 0.3,
        max_tokens: int = 1024,
        response_format: Optional[Dict[str, Any]] = None,
        model: Optional[str] = None,
    ) -> Dict[str, Any]:
        if not self.api_key:
            raise GroqError("GROQ_API_KEY not set")
        body: Dict[str, Any] = {
            "model": model or self.model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if response_format is not None:
            body["response_format"] = response_format
        headers = {
            "authorization": f"Bearer {self.api_key}",
            "content-type": "application/json",
        }
        last_exc: Exception | None = None
        for attempt in range(3):
            try:
                r = await self._client.post(GROQ_URL, headers=headers, json=body)
                if r.status_code >= 400:
                    raise GroqError(f"groq {r.status_code}: {r.text[:400]}")
                return r.json()
            except httpx.ReadError as exc:
                last_exc = exc
                if attempt < 2:
                    await asyncio.sleep(1 * (attempt + 1))
        raise GroqError(f"groq request failed after 3 attempts: {last_exc}")

    async def chat_json(
        self,
        system: str,
        user: str,
        *,
        history: Optional[List[Dict[str, str]]] = None,
        temperature: float = 0.2,
        max_tokens: int = 1024,
        model: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Call Groq with JSON mode and return the parsed object."""
        messages: List[Dict[str, Any]] = [{"role": "system", "content": system}]
        if history:
            for m in history[-10:]:
                role = m.get("role")
                content = m.get("content")
                if role in ("user", "assistant") and content:
                    messages.append({"role": role, "content": str(content)})
        messages.append({"role": "user", "content": user})

        resp = await self.chat(
            messages,
            temperature=temperature,
            max_tokens=max_tokens,
            response_format={"type": "json_object"},
            model=model,
        )
        content = (resp.get("choices") or [{}])[0].get("message", {}).get("content", "")
        if not content:
            raise GroqError("empty response from groq")
        try:
            return json.loads(content)
        except json.JSONDecodeError as e:
            raise GroqError(f"groq returned invalid json: {e}\n{content[:400]}")
