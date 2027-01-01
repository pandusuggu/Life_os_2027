from __future__ import annotations

import logging
from typing import Any

import httpx

logger = logging.getLogger("lifeos.posters")

USER_AGENT = "LifeOS2027/1.0 (personal productivity app)"


async def _try_itunes(client: httpx.AsyncClient, title: str, year: int | None) -> str:
    try:
        term = f"{title} {year}" if year else title
        resp = await client.get(
            "https://itunes.apple.com/search",
            params={"term": term, "media": "movie", "entity": "movie", "limit": 6},
        )
        if resp.status_code != 200:
            return ""
        results: list[dict[str, Any]] = resp.json().get("results") or []
        if not results:
            return ""

        title_low = title.lower().strip()
        best = None
        for r in results:
            r_name = str(r.get("trackName") or "").lower()
            r_date = str(r.get("releaseDate") or "")
            if title_low in r_name or r_name in title_low:
                if year and r_date.startswith(str(year)):
                    best = r
                    break
                if best is None:
                    best = r
        if best is None:
            best = results[0]

        art = str(best.get("artworkUrl100") or "")
        if not art:
            return ""
        # Upgrade thumbnail URL to crisp high-res poster
        return art.replace("100x100bb.jpg", "600x600bb.jpg").replace("100x100bb", "600x600bb")
    except Exception as exc:
        logger.debug("iTunes poster lookup failed for %s: %s", title, exc)
        return ""


async def _try_wikipedia(client: httpx.AsyncClient, title: str, year: int | None) -> str:
    queries = [f"{title} {year} film" if year else f"{title} film", title]
    for q in queries:
        try:
            resp = await client.get(
                "https://en.wikipedia.org/w/api.php",
                params={
                    "action": "query",
                    "generator": "search",
                    "gsrsearch": q,
                    "gsrlimit": 5,
                    "prop": "pageimages",
                    "piprop": "thumbnail",
                    "pithumbsize": 600,
                    "format": "json",
                },
                headers={"User-Agent": USER_AGENT},
            )
            if resp.status_code != 200:
                continue
            pages = (resp.json().get("query") or {}).get("pages") or {}
            # Sort by search index order
            ordered = sorted(pages.values(), key=lambda p: p.get("index", 999))
            for page in ordered:
                thumb = (page.get("thumbnail") or {}).get("source")
                if thumb and not thumb.lower().endswith(".svg"):
                    return str(thumb)
        except Exception as exc:
            logger.debug("Wikipedia poster lookup failed for %s: %s", q, exc)
    return ""


async def fetch_movie_poster(
    title: str,
    release_year: int | None = None,
    language: str | None = None,
) -> str:
    clean_title = (title or "").strip()
    if not clean_title:
        return ""

    async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
        # 1. Try iTunes Search API (official high-res movie artwork, zero API key needed)
        poster = await _try_itunes(client, clean_title, release_year)
        if poster:
            return poster

        # 2. Fallback to Wikipedia thumbnail (great for upcoming/new/regional films)
        poster = await _try_wikipedia(client, clean_title, release_year)
        if poster:
            return poster

    return ""
