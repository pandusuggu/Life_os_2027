from __future__ import annotations

import json
import re
from typing import Any

import httpx

from app.config import settings


def _extract_json_array(raw_text: str) -> list[dict[str, Any]]:
    text = raw_text.strip()
    # Strip markdown code fences if present
    text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s*```$", "", text)
    text = text.strip()

    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\[.*\]", text, flags=re.DOTALL)
        if not match:
            raise ValueError("AI response did not contain valid JSON flashcards.")
        parsed = json.loads(match.group(0))

    if not isinstance(parsed, list):
        raise ValueError("AI response format error: expected a JSON array.")

    cleaned: list[dict[str, Any]] = []
    for item in parsed:
        if not isinstance(item, dict):
            continue
        q = str(item.get("question", "")).strip()
        a = str(item.get("answer", "")).strip()
        if not q or not a:
            continue
        diff = str(item.get("difficulty", "Medium")).strip().capitalize()
        if diff not in ("Easy", "Medium", "Hard"):
            diff = "Medium"
        cleaned.append(
            {
                "question": q,
                "answer": a,
                "difficulty": diff,
                "mastered": False,
            }
        )
    if not cleaned:
        raise ValueError("AI did not return any valid flashcards.")
    return cleaned


async def generate_flashcards_with_ai(
    subject: str,
    topic: str,
    context: str,
    count: int = 8,
    difficulty: str = "Mixed",
) -> list[dict[str, Any]]:
    api_key = (settings.GEMINI_API_KEY or "").strip()
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY is not configured. Add your Gemini API key to backend/.env and restart the backend."
        )

    model = (settings.GEMINI_MODEL or "gemini-2.5-flash").strip()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

    prompt = (
        f"You are an expert technical study coach creating active-recall flashcards.\n"
        f"Subject: {subject}\n"
        f"Topic: {topic}\n"
        f"Difficulty: {difficulty}\n"
        f"Number of flashcards to generate: {count}\n"
    )
    if context.strip():
        prompt += f"Completed study notes / context:\n{context.strip()}\n"

    prompt += (
        "\nReturn ONLY a valid JSON array (no markdown, no explanation) where each element is an object with:\n"
        '- "question": concise, clear active-recall question\n'
        '- "answer": accurate, concise, interview/exam-ready answer\n'
        '- "difficulty": "Easy", "Medium", or "Hard"\n'
    )

    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.4,
            "responseMimeType": "application/json",
        },
    }

    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.post(url, params={"key": api_key}, json=payload)

    if resp.status_code != 200:
        detail = f"Gemini API error ({resp.status_code})"
        try:
            err_json = resp.json()
            detail = err_json.get("error", {}).get("message", detail)
        except Exception:
            pass
        raise RuntimeError(detail)

    data = resp.json()
    try:
        raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError, TypeError):
        raise ValueError("Gemini API returned an unexpected response structure.")

    return _extract_json_array(raw_text)[:count]
