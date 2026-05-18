import json
import logging
from typing import Any, Dict, List, Optional

import httpx

from backend.core.config import settings

logger = logging.getLogger(__name__)


class OllamaClient:
    """
    Client for local Ollama API.
    Used for background data enrichment tasks (no limits, free, local).
    """

    def __init__(
        self, base_url: str = "http://localhost:11434", model: Optional[str] = None
    ):
        self.base_url = base_url
        self.model = model or getattr(settings, "OLLAMA_MODEL", "llama3.1")
        self.client = httpx.AsyncClient(timeout=300.0)  # Long timeout for local models

    async def generate(
        self,
        prompt: str,
        response_format: Optional[str] = None,
        max_tokens: Optional[int] = None,
    ) -> Dict[str, Any]:
        """
        Generate text using Ollama API.
        """
        url = f"{self.base_url}/api/generate"

        # Build prompt with JSON formatting instruction if needed
        final_prompt = prompt
        if response_format == "json":
            final_prompt = f"{prompt}\n\nRespond ONLY with valid JSON. No markdown, no code blocks, just raw JSON."

        payload = {
            "model": self.model,
            "prompt": final_prompt,
            "stream": False,
            "options": {
                "temperature": 0.3,  # Low temperature for consistent outputs
                "num_predict": max_tokens or 1024,
            },
        }

        try:
            logger.info(f"Sending request to Ollama ({self.model})...")
            response = await self.client.post(url, json=payload)
            response.raise_for_status()

            data = response.json()
            content = data.get("response", "").strip()

            # Clean up JSON if wrapped in markdown code blocks
            if content.startswith("```"):
                lines = content.split("\n")
                # Remove first line (```json or just ```)
                if lines[0].startswith("```"):
                    lines = lines[1:]
                # Remove last line if it's ```
                if lines and lines[-1].startswith("```"):
                    lines = lines[:-1]
                content = "\n".join(lines).strip()

            # Try to parse as JSON if format requested
            if response_format == "json":
                try:
                    parsed = json.loads(content)
                    return {"content": content, "parsed": parsed}
                except json.JSONDecodeError as e:
                    logger.error(f"Failed to parse JSON from Ollama response: {e}")
                    logger.error(f"Raw content: {content[:500]}")
                    return {"content": content, "parsed": None, "error": str(e)}

            return {"content": content}

        except httpx.ConnectError as e:
            logger.error(
                f"Cannot connect to Ollama at {self.base_url}. Is Ollama running? {e}"
            )
            raise
        except Exception as e:
            logger.error(f"Ollama API error: {e}")
            raise

    async def chat(
        self,
        messages: list[dict],
        response_format: Optional[str] = None,
        max_tokens: Optional[int] = None,
    ) -> str:
        """
        Chat completion using Ollama API.
        """
        url = f"{self.base_url}/api/chat"

        # Convert messages to single prompt for generate endpoint (simpler)
        prompt = ""
        for msg in messages:
            role = msg.get("role", "user")
            content = msg.get("content", "")
            if role == "system":
                prompt = f"{content}\n\n"
            else:
                prompt += f"{content}\n"

        if response_format == "json_object":
            prompt += "\nRespond ONLY with valid JSON."
            result = await self.generate(
                prompt, response_format="json", max_tokens=max_tokens
            )
            return result.get("content", "")

        result = await self.generate(prompt, max_tokens=max_tokens)
        return result.get("content", "")

    async def close(self):
        await self.client.aclose()


# Global instance for scripts
ollama_client = OllamaClient()


# ─────────────────────────────────────────────────────────────────────────────
# OllamaManager — Spirit AI primary LLM backend (chat-oriented, local)
# Uses the official `ollama` Python SDK for cleaner message handling.
# ─────────────────────────────────────────────────────────────────────────────

# Use a lowercase sentinel so the linter does not treat it as a
# module-level constant that cannot be re-bound inside except blocks.
try:
    from ollama import AsyncClient as OllamaAsyncClient  # type: ignore[import]

    _ollama_sdk_available: bool = True
except ImportError:  # pragma: no cover
    OllamaAsyncClient = None  # type: ignore[assignment,misc]
    _ollama_sdk_available = False
    logger.warning(
        "ollama Python SDK not installed — OllamaManager will be unavailable"
    )


class OllamaManager:
    """
    High-level Ollama client for the Spirit AI chat endpoint.

    Unlike the lower-level ``OllamaClient`` (which calls the REST API directly
    with httpx), this class uses the official ``ollama`` Python SDK and exposes
    a simple ``generate()`` interface that accepts system / user prompts plus an
    optional context block.

    Usage::

        response = await ollama_manager.generate(
            system_prompt="You are Spirit …",
            user_prompt="Tell me about niacinamide",
            context="=== ПРОФИЛЬ === …",
        )
    """

    def __init__(self) -> None:
        if _ollama_sdk_available and OllamaAsyncClient is not None:
            self.client: Optional[Any] = OllamaAsyncClient(host=settings.OLLAMA_URL)
        else:
            self.client = None
        self.model: str = settings.OLLAMA_MODEL

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        context: Optional[str] = None,
        history: Optional[List[Dict[str, str]]] = None,
        temperature: float = 0.7,
        max_tokens: int = 500,
    ) -> str:
        """
        Generate a chat response using the local Ollama model.

        Parameters
        ----------
        system_prompt:
            The system instruction (persona, rules, etc.).
        user_prompt:
            The user's message / question.
        context:
            Optional extra context block (e.g. user profile, current analysis)
            injected as a separate ``system`` turn between the main system
            prompt and the user message.  This keeps the conversation history
            clean and avoids bloating the user turn.
        temperature:
            Sampling temperature (0 = deterministic, 1 = creative).
        max_tokens:
            Maximum number of tokens to generate.

        Returns
        -------
        str
            The model's reply text.

        Raises
        ------
        RuntimeError
            When the Ollama daemon is unreachable or the SDK is missing.
        """
        if not _ollama_sdk_available or self.client is None:
            raise RuntimeError(
                "ollama Python SDK is not installed. "
                "Install it with: pip install ollama"
            )

        messages: List[Dict[str, str]] = [
            {"role": "system", "content": system_prompt},
        ]

        # Optional context injected as a second system turn so it doesn't
        # pollute the user's conversation history.
        if context and context.strip():
            messages.append({"role": "system", "content": context.strip()})

        if history:
            for msg in history:
                messages.append(msg)

        messages.append({"role": "user", "content": user_prompt})

        try:
            logger.info(
                "OllamaManager: calling model=%s temperature=%.2f max_tokens=%d",
                self.model,
                temperature,
                max_tokens,
            )
            response = await self.client.chat(
                model=self.model,
                messages=messages,
                options={
                    "temperature": temperature,
                    "num_predict": max_tokens,
                },
            )
            # The ollama SDK returns a ChatResponse object; access via attribute.
            content: str = response.message.content or ""
            logger.debug("OllamaManager: got %d chars from model", len(content))
            return content.strip()

        except Exception as exc:
            # Distinguish connection errors from other failures for a clearer
            # error message that guides the operator.
            err_msg = str(exc).lower()
            if any(
                kw in err_msg
                for kw in ("connect", "refused", "unreachable", "timeout", "network")
            ):
                raise RuntimeError(
                    f"Ollama is not reachable at {settings.OLLAMA_URL}. "
                    "Please make sure Ollama is running (`ollama serve`) "
                    f"and the model '{self.model}' is pulled "
                    f"(`ollama pull {self.model}`). Original error: {exc}"
                ) from exc
            logger.error("OllamaManager.generate() failed: %s", exc)
            raise RuntimeError(f"Ollama generation error: {exc}") from exc

    async def generate_stream(
        self,
        system_prompt: str,
        user_prompt: str,
        context: Optional[str] = None,
        history: Optional[List[Dict[str, str]]] = None,
        temperature: float = 0.7,
        max_tokens: int = 500,
    ):
        """
        Generate a streaming chat response using the local Ollama model.
        Returns an async generator of string chunks.
        """
        if not _ollama_sdk_available or self.client is None:
            raise RuntimeError(
                "ollama Python SDK is not installed. "
                "Install it with: pip install ollama"
            )

        messages: List[Dict[str, str]] = [
            {"role": "system", "content": system_prompt},
        ]

        if context and context.strip():
            messages.append({"role": "system", "content": context.strip()})

        if history:
            for msg in history:
                messages.append(msg)

        messages.append({"role": "user", "content": user_prompt})

        try:
            logger.info(
                "OllamaManager: streaming from model=%s temperature=%.2f max_tokens=%d",
                self.model,
                temperature,
                max_tokens,
            )
            response = await self.client.chat(
                model=self.model,
                messages=messages,
                stream=True,
                options={
                    "temperature": temperature,
                    "num_predict": max_tokens,
                },
            )
            async for chunk in response:
                yield chunk.message.content

        except Exception as exc:
            err_msg = str(exc).lower()
            if any(
                kw in err_msg
                for kw in ("connect", "refused", "unreachable", "timeout", "network")
            ):
                raise RuntimeError(
                    f"Ollama is not reachable at {settings.OLLAMA_URL}. "
                    "Please make sure Ollama is running (`ollama serve`) "
                    f"and the model '{self.model}' is pulled "
                    f"(`ollama pull {self.model}`). Original error: {exc}"
                ) from exc
            logger.error("OllamaManager.generate_stream() failed: %s", exc)
            raise RuntimeError(f"Ollama generation error: {exc}") from exc

    async def is_available(self) -> bool:
        """
        Ping the Ollama daemon to check whether it is reachable.

        Returns
        -------
        bool
            ``True`` if Ollama responded successfully, ``False`` otherwise.
        """
        if not _ollama_sdk_available or self.client is None:
            return False
        try:
            # ``list()`` performs a lightweight HTTP GET to /api/tags which is
            # the most reliable liveness check for the Ollama daemon.
            await self.client.list()
            return True
        except Exception as exc:
            logger.debug("OllamaManager.is_available() → False: %s", exc)
            return False


# Module-level singleton shared across the application
ollama_manager = OllamaManager()
