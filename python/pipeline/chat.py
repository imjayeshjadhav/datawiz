"""
Thin chat engine wrapper used by the /api/chat endpoint.

This module does NOT call an external LLM directly — it only assembles
the system prompt and returns it along with the user's message, so the
Next.js side can forward the payload to whichever provider is configured
(Anthropic, OpenAI, local Ollama, etc).

If you want the Python service to own the LLM call too, plug your client
into `ChatEngine.reply()` — the rest of the pipeline stays the same.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Optional

from .system_prompt import build_system_prompt


@dataclass
class ChatMessage:
    role: str
    content: str


class ChatEngine:
    def __init__(self) -> None:
        self.history: List[ChatMessage] = []

    def assemble(
        self,
        user_message: str,
        user_name: str,
        user_role: str,
        current_page: str,
        dataset: Optional[Dict],
        analysis: Optional[Dict],
        recent_charts: Optional[List[Dict]] = None,
    ) -> Dict:
        system = build_system_prompt(
            user_name=user_name,
            user_role=user_role,
            current_page=current_page,
            dataset=dataset,
            analysis=analysis,
            recent_charts=recent_charts,
        )
        self.history.append(ChatMessage(role="user", content=user_message))
        return {
            "system": system,
            "messages": [{"role": m.role, "content": m.content} for m in self.history],
        }

    def record_assistant(self, content: str) -> None:
        self.history.append(ChatMessage(role="assistant", content=content))

    def reset(self) -> None:
        self.history.clear()
