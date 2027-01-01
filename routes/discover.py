import os
import re
import time
import json
import random
import asyncio
import sqlite3
import traceback
import urllib.parse
from typing import Optional, List, Dict, Any

import httpx
from bs4 import BeautifulSoup
from fastapi import APIRouter, HTTPException, BackgroundTasks
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from rapidfuzz import fuzz, process, utils

from config import (
    ANIME_DATA_DB_PATH,
    USER_LIBRARY_DB_PATH,
    LIBRARY_CACHE_PATH,
    COVERS_DIR,
    get_db_connection,
)
from input_parser import auto_parse, get_all_raw_titles, _resolve_by_ids, AnimeEntry
from preference_encoder import EncodedPreference
import recommender
from recommender import recommend as core_recommend
from backend_state import (
    API_PORT,
    CACHED_ROWIDS,
    SEARCH_CHOICES,
    SEARCH_STRINGS,
    SEARCH_ENTRIES,
    _memory_cache_lock,
    init_memory_caches,
    refresh_memory_caches,
)

router = APIRouter()


class RecommendRequest(BaseModel):
    anime_input: Optional[str] = ""
    preference: Optional[str] = ""
    plot_preference: Optional[str] = ""
    audio_preference: Optional[str] = ""
    top_n: int = 6
    preferred_year: Optional[int] = None
    use_library: Optional[bool] = False
    visual_weight: Optional[float] = 0.50
    plot_weight: Optional[float] = 0.35
    audio_weight: Optional[float] = 0.15
    diversity_lambda: Optional[float] = 0.68
    negative_anime_input: Optional[str] = ""
    exclude_completed: Optional[bool] = True
    exclude_statuses: Optional[list[str]] = ["Completed", "Watching", "Dropped"]
    year_min: Optional[int] = None
    year_max: Optional[int] = None
    min_score: Optional[float] = None
    formats: Optional[list[str]] = None
    genres_include: Optional[list[str]] = None
    genres_exclude: Optional[list[str]] = None
    nsfw: Optional[bool] = False


def _compute_recommendations_sync(req: RecommendRequest):
    try:
        statuses_to_exclude = req.exclude_statuses
        if statuses_to_exclude is None and req.exclude_completed:
            statuses_to_exclude = ["Completed", "Watching", "Dropped"]
        elif req.exclude_completed is False:
            statuses_to_exclude = []

        user_excluded_ids = set()
        user_excluded_titles = []
        user_franchise_prefixes = []

        if statuses_to_exclude and os.path.exists(USER_LIBRARY_DB_PATH):
            try:
                with get_db_connection(USER_LIBRARY_DB_PATH) as udb:
                    udb_cursor = udb.cursor()
                    upper_statuses = [s.upper() for s in statuses_to_exclude]
                    if "ALL" in upper_statuses or "ALL IN-LIBRARY" in upper_statuses:
                        rows = udb_cursor.execute(
                            "SELECT mal_id, anime_title, episodes_watched FROM user_library"
                        ).fetchall()
                    else:
                        placeholders = ",".join("?" for _ in statuses_to_exclude)
                        rows = udb_cursor.execute(
                            f"SELECT mal_id, anime_title, episodes_watched FROM user_library WHERE status IN ({placeholders})",
                            statuses_to_exclude,
                        ).fetchall()

                    for mid, mtitle, _ep_watched in rows:
                        user_excluded_ids.add(mid)
                        if mtitle:
                            clean_t = mtitle.strip().lower()
                            user_excluded_titles.append(clean_t)
                            base_prefix = re.split(r"[:\-\–\—\(\]]", clean_t)[0].strip()
                            if len(base_prefix) >= 4:
                                user_franchise_prefixes.append(base_prefix)

                    if any("COMPLET" in s for s in upper_statuses):
                        more_rows = udb_cursor.execute(
                            "SELECT mal_id, anime_title, episodes_watched FROM user_library WHERE status NOT IN ('Completed') AND episodes_watched > 0"
                        ).fetchall()
                        if more_rows:
                            mids_to_check = [r[0] for r in more_rows]
                            with get_db_connection(ANIME_DATA_DB_PATH) as adb:
                                adb_cursor = adb.cursor()
                                total_eps = dict(
                                    adb_cursor.execute(
                                        f"SELECT mal_id, episodes FROM anime WHERE mal_id IN ({','.join(map(str, mids_to_check))})"
                                    ).fetchall()
                                )
                            for mid, mtitle, ep_watched in more_rows:
                                ep_limit = total_eps.get(mid)
                                if ep_limit and ep_limit > 0 and (ep_watched or 0) >= ep_limit:
                                    user_excluded_ids.add(mid)
                                    if mtitle:
                                        user_excluded_titles.append(mtitle.strip().lower())
            except Exception as e:
                print(f"[api.py] Error reading library anime for exclusion: {e}")

        liked_anime = []
        if req.use_library:
            with get_db_connection(USER_LIBRARY_DB_PATH) as udb:
                udb_cursor = udb.cursor()
                udb_cursor.execute("SELECT mal_id, score FROM user_library WHERE status IN ('Completed', 'Watching')")
                library_items = udb_cursor.fetchall()

            if library_items:
                mal_ids = [item[0] for item in library_items]
                library_scores = {item[0]: float(item[1] or 0) for item in library_items}

                with get_db_connection(ANIME_DATA_DB_PATH, row_factory=sqlite3.Row) as adb:
                    adb_cursor = adb.cursor()
                    adb_cursor.execute(
                        f"SELECT mal_id, title_english, title, genres, score, local_image_path FROM anime WHERE mal_id IN ({','.join(map(str, mal_ids))})"
                    )
                    for row in adb_cursor.fetchall():
                        mal_id = row["mal_id"]
                        user_score = library_scores.get(mal_id, 0)

                        weight = 1.0
                        if user_score == 0:
                            weight = 1.0
                        elif user_score >= 9.5:
                            weight = 2.0
                        elif user_score >= 8.5:
                            weight = 1.6
                        elif user_score >= 7.5:
                            weight = 1.2
                        elif user_score >= 6.5:
                            weight = 1.0
                        elif user_score >= 5.5:
                            weight = 0.8
                        elif user_score >= 4.0:
                            weight = 0.5
                        elif user_score >= 2.0:
                            weight = 0.3
                        else:
                            weight = 0.1

                        liked_anime.append(
                            AnimeEntry(
                                mal_id=mal_id,
                                title=row["title_english"] or row["title"],
                                title_english=row["title_english"],
                                title_japanese=row["title"],
                                genres=row["genres"],
                                score=row["score"],
                                local_image_path=row["local_image_path"],
                                weight=weight,
                            )
                        )

        if req.anime_input and req.anime_input.strip():
            manual_entries = auto_parse(req.anime_input.strip())
            liked_anime.extend(manual_entries)

        negative_anime = []
        if req.negative_anime_input and req.negative_anime_input.strip():
            negative_anime = auto_parse(req.negative_anime_input.strip())

        pref_text = req.preference.strip() if req.preference else ""
        text_embedding = None
        genre_filter = None
        era_year = req.preferred_year

        if pref_text:
            enc = EncodedPreference(pref_text)
            text_embedding = enc.text_embedding
            genre_filter = enc.genres if enc.genres else None
            if not era_year:
                era_year = enc.era_year

        plot_pref_text = req.plot_preference.strip() if req.plot_preference else None
        audio_pref_text = req.audio_preference.strip() if req.audio_preference else None

        if not liked_anime and not pref_text and not plot_pref_text and not audio_pref_text:
            raise HTTPException(
                status_code=400,
                detail="Please provide at least one input: an anime seed, personal library, or a prompt.",
            )

        n_candidates = max(req.top_n * 5, 150) + ((len(genre_filter) * 50) if genre_filter else 0)
        fetch_n = (
            req.top_n
            + len(liked_anime)
            + (len(negative_anime) if negative_anime else 0)
            + len(user_excluded_ids)
            + 50
        )

        effective_genres_exclude = list(req.genres_exclude) if req.genres_exclude else []
        if not req.nsfw:
            for adult_genre in ["Hentai", "Erotica"]:
                if adult_genre not in effective_genres_exclude:
                    effective_genres_exclude.append(adult_genre)

        results = core_recommend(
            liked_anime=liked_anime if liked_anime else None,
            preference_text_embed=text_embedding,
            plot_preference_text=plot_pref_text,
            audio_preference_text=audio_pref_text,
            genre_filter=genre_filter,
            era_year=era_year,
            top_n=fetch_n,
            n_candidates=n_candidates,
            visual_weight=float(req.visual_weight if req.visual_weight is not None else 0.50),
            plot_weight=float(req.plot_weight if req.plot_weight is not None else 0.35),
            audio_weight=float(req.audio_weight if req.audio_weight is not None else 0.15),
            diversity_lambda=float(req.diversity_lambda if req.diversity_lambda is not None else 0.68),
            negative_anime=negative_anime if negative_anime else None,
            exclude_mal_ids=user_excluded_ids if user_excluded_ids else None,
            year_min=req.year_min,
            year_max=req.year_max,
            min_score=req.min_score,
            formats=req.formats,
            genres_include=req.genres_include,
            genres_exclude=effective_genres_exclude if effective_genres_exclude else None,
        )

        if not results:
            return {"status": "error", "message": "No recommendations found matching your criteria.", "results": []}

        EXCLUSION_THRESHOLD = 78
        raw_input_titles = get_all_raw_titles(req.anime_input.strip()) if req.anime_input else []
        if req.negative_anime_input:
            raw_input_titles.extend(get_all_raw_titles(req.negative_anime_input.strip()))

        def _is_watched(rec) -> bool:
            if rec.mal_id in user_excluded_ids:
                return True
            candidates = [
                rec.title.lower() if rec.title else "",
                rec.title_english.lower() if rec.title_english else "",
            ]
            if user_excluded_titles:
                for comp_title in user_excluded_titles:
                    for cand in candidates:
                        if cand and (cand == comp_title or fuzz.WRatio(comp_title, cand) >= 90):
                            return True
            for raw_title in raw_input_titles:
                if not raw_title or raw_title.isdigit() or len(raw_title) <= 2:
                    continue
                for cand in candidates:
                    if cand and fuzz.WRatio(raw_title, cand) >= EXCLUSION_THRESHOLD:
                        return True
            return False

        filtered = [r for r in results if not _is_watched(r)]
        results = filtered[: req.top_n]

        output = []
        with get_db_connection(ANIME_DATA_DB_PATH) as conn:
            for i, r in enumerate(results):
                cover_url = (
                    f"http://localhost:{API_PORT}/covers/{os.path.basename(r.local_image_path)}"
                    if r.local_image_path
                    else None
                )

                c = conn.cursor()
                c.execute("SELECT aired_from, episodes, studio, synopsis FROM anime WHERE mal_id = ?", (r.mal_id,))
                row = c.fetchone()
                year = None
                episodes = None
                studio = None
                synopsis = None
                if row:
                    aired_from, eps, studio, synopsis = row
                    if aired_from:
                        year = aired_from[:4]
                    episodes = eps

                output.append(
                    {
                        "mal_id": r.mal_id,
                        "rank": i + 1,
                        "title": r.title,
                        "title_english": r.title_english,
                        "score": r.score,
                        "members": r.members,
                        "genres": r.genres,
                        "studio": studio,
                        "synopsis": synopsis,
                        "similarity": r.similarity,
                        "visual_similarity": getattr(r, "visual_similarity", r.similarity),
                        "plot_similarity": r.plot_similarity,
                        "audio_similarity": r.audio_similarity,
                        "match_reason": getattr(r, "match_reason", None),
                        "cover_url": cover_url,
                        "year": year,
                        "episodes": episodes,
                    }
                )

        return {"status": "success", "results": output, "recommendations": output}

    except Exception as e:
        traceback.print_exc()
        raise e


@router.post("/api/recommend")
async def get_recommendations(req: RecommendRequest):
    try:
        res = await run_in_threadpool(_compute_recommendations_sync, req)
        if res.get("status") == "error" and not res.get("results"):
            if "Could not resolve" in res.get("message", ""):
                raise HTTPException(status_code=400, detail=res["message"])
        return res
    except HTTPException:
        raise
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


def get_library_sqlite(nsfw: bool = False):
    conn = get_db_connection(ANIME_DATA_DB_PATH, row_factory=sqlite3.Row)
    c = conn.cursor()

    categories = ["Action", "Romance", "Comedy", "Sci-Fi", "Drama", "Fantasy", "Thriller", "Slice of Life"]
    if nsfw:
        categories.append("Hentai")
    library_data = []
    adult_filter = " AND (genres NOT LIKE '%Hentai%' AND genres NOT LIKE '%Erotica%')" if not nsfw else ""

    for cat in categories:
        c.execute(
            f"""
            SELECT title, title_english, score, genres, local_image_path, theme_local_path, synopsis, year, episodes
            FROM anime 
            WHERE genres LIKE ? AND local_image_path IS NOT NULL {adult_filter}
            ORDER BY members DESC 
            LIMIT 15
        """,
            (f"%{cat}%",),
        )

        rows = c.fetchall()
        anime_list = []
        for r in rows:
            cover_url = (
                f"http://localhost:{API_PORT}/covers/{os.path.basename(r['local_image_path'])}"
                if r["local_image_path"]
                else None
            )
            theme_url = (
                f"http://localhost:{API_PORT}/themes/{os.path.basename(r['theme_local_path'])}"
                if r["theme_local_path"]
                else None
            )

            anime_list.append(
                {
                    "title": r["title_english"] or r["title"],
                    "title_original": r["title"],
                    "score": r["score"],
                    "genres": r["genres"],
                    "synopsis": r["synopsis"],
                    "year": r["year"],
                    "episodes": r["episodes"],
                    "cover_url": cover_url,
                    "theme_url": theme_url,
                }
            )

        if anime_list:
            library_data.append({"category": cat, "anime": anime_list})

    conn.close()

    hero_animes = library_data[0]["anime"][:5] if library_data and library_data[0]["anime"] else []
    if hero_animes:
        library_data[0]["anime"] = library_data[0]["anime"][5:]

    return {"status": "success", "heroAnimes": hero_animes, "categories": library_data}


_LIBRARY_CACHE: Dict[bool, Any] = {}
_LIBRARY_CACHE_TIME: Dict[bool, float] = {}


def get_library_cache_path(nsfw: bool) -> str:
    base, ext = os.path.splitext(LIBRARY_CACHE_PATH)
    return f"{base}.{'nsfw' if nsfw else 'safe'}{ext}"


def upsert_anime_to_db(item: dict, cover_url: str, synopsis: str):
    """Dynamically inserts missing anime from AniList into the local SQLite database and refreshes memory caches."""
    mal_id = item.get("idMal")
    if not mal_id:
        return

    title = item.get("title", {}).get("english") or item.get("title", {}).get("romaji")
    title_english = item.get("title", {}).get("english") or ""
    score = (item.get("averageScore") or 0) / 10.0
    episodes = item.get("episodes")
    members = item.get("popularity")
    year = item.get("seasonYear")
    genres = ", ".join(item.get("genres", []))
    status = item.get("status")

    try:
        conn = get_db_connection(ANIME_DATA_DB_PATH)
        c = conn.cursor()
        c.execute(
            """
            INSERT INTO anime (
                mal_id, title, title_english, score, episodes, 
                members, synopsis, year, genres, image_url, status, data_source
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(mal_id) DO UPDATE SET
                title_english = CASE WHEN (anime.title_english IS NULL OR anime.title_english = '') THEN excluded.title_english ELSE anime.title_english END,
                synopsis = CASE WHEN (anime.synopsis IS NULL OR anime.synopsis = '') THEN excluded.synopsis ELSE anime.synopsis END,
                image_url = CASE WHEN (anime.image_url IS NULL OR anime.image_url = '') THEN excluded.image_url ELSE anime.image_url END,
                genres = CASE WHEN (anime.genres IS NULL OR anime.genres = '') THEN excluded.genres ELSE anime.genres END
        """,
            (
                mal_id,
                title,
                title_english,
                score,
                episodes,
                members,
                synopsis,
                year,
                genres,
                cover_url,
                status,
                "anilist_dynamic",
            ),
        )
        conn.commit()
        conn.close()

        refresh_memory_caches(
            [
                {
                    "mal_id": mal_id,
                    "title": title,
                    "title_english": title_english,
                    "score": score,
                    "episodes": episodes,
                    "members": members,
                    "genres": genres,
                    "year": year,
                }
            ]
        )
    except Exception as e:
        print(f"Failed to dynamic upsert {title}: {e}")


def get_local_data_for_mal_id(mal_id: int):
    conn = get_db_connection(ANIME_DATA_DB_PATH)
    c = conn.cursor()
    c.execute("SELECT local_image_path, theme_local_path, episodes, members FROM anime WHERE mal_id = ?", (mal_id,))
    row = c.fetchone()
    conn.close()
    if row:
        return row[0], row[1], row[2], row[3]
    return None, None, None, None


async def download_and_save_cover(mal_id: int, url: str):
    if not url:
        return
    local_path = os.path.join(COVERS_DIR, f"{mal_id}.jpg")
    if os.path.exists(local_path):
        return
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get(url, timeout=10.0)
            if resp.status_code == 200:
                with open(local_path, "wb") as f:
                    f.write(resp.content)
                conn = get_db_connection(ANIME_DATA_DB_PATH)
                conn.execute("UPDATE anime SET local_image_path = ? WHERE mal_id = ?", (local_path, mal_id))
                conn.commit()
                conn.close()
    except Exception as e:
        print(f"Failed to download cover for {mal_id}: {e}")


async def sync_adult_anime_background():
    """Background task: Fetches popular & recent adult anime (Hentai & Erotica) from AniList."""
    try:
        adult_query = """
        query {
          Page(page: 1, perPage: 40) {
            media(type: ANIME, isAdult: true, sort: [POPULARITY_DESC, UPDATED_AT_DESC]) {
              id
              idMal
              title { romaji english }
              coverImage { extraLarge large }
              bannerImage
              genres
              episodes
              seasonYear
              description
              averageScore
              format
              status
              popularity
              isAdult
            }
          }
        }
        """
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post("https://graphql.anilist.co", json={"query": adult_query})
            if resp.status_code == 200:
                data = resp.json().get("data", {}).get("Page", {}).get("media", [])
                for item in data:
                    mal_id = item.get("idMal")
                    if not mal_id:
                        continue
                    cover_img = item.get("coverImage", {}).get("extraLarge") or item.get("coverImage", {}).get("large")
                    synopsis = (
                        (item.get("description") or "")
                        .replace("<br>", " ")
                        .replace("<i>", "")
                        .replace("</i>", "")
                        .replace("\n", " ")
                        .strip()
                    )
                    upsert_anime_to_db(item, cover_img, synopsis)
                    if cover_img:
                        local_path = os.path.join(COVERS_DIR, f"{mal_id}.jpg")
                        if not os.path.exists(local_path):
                            await download_and_save_cover(mal_id, cover_img)
    except Exception as e:
        print(f"[api] Adult background sync error: {e}")


@router.get("/api/library")
async def get_library(background_tasks: BackgroundTasks, nsfw: bool = False):
    try:
        background_tasks.add_task(sync_adult_anime_background)

        cache_file = get_library_cache_path(nsfw)
        if nsfw in _LIBRARY_CACHE and time.time() - _LIBRARY_CACHE_TIME.get(nsfw, 0) < 3600:
            return _LIBRARY_CACHE[nsfw]

        if os.path.exists(cache_file) and (time.time() - os.path.getmtime(cache_file) < 3600):
            try:
                with open(cache_file, "r", encoding="utf-8") as f:
                    cached_data = json.load(f)
                    _LIBRARY_CACHE[nsfw] = cached_data
                    _LIBRARY_CACHE_TIME[nsfw] = time.time()
                    return cached_data
            except Exception:
                pass

        try:
            hero_animes = []
            categories = [
                {"id": "recent", "name": "Recently Updated", "sort": "UPDATED_AT_DESC", "status": "RELEASING", "isAdult": False},
                {"id": "upcoming", "name": "Upcoming Anime", "sort": "POPULARITY_DESC", "status": "NOT_YET_RELEASED", "isAdult": False},
                {"id": "new", "name": "New Release", "sort": "START_DATE_DESC", "status": "RELEASING", "isAdult": False},
                {"id": "completed", "name": "Just Completed", "sort": "END_DATE_DESC", "status": "FINISHED", "isAdult": False},
            ]
            if nsfw:
                categories.append(
                    {"id": "adult", "name": "Adult & Erotica (18+)", "sort": "POPULARITY_DESC", "status": None, "isAdult": True}
                )

            library_data = []

            async with httpx.AsyncClient(timeout=15.0) as client:
                hero_query = """
                query {
                  Page(page: 1, perPage: 25) {
                    media(sort: TRENDING_DESC, type: ANIME, status: RELEASING) {
                      idMal
                      title { romaji english }
                      coverImage { extraLarge }
                      bannerImage
                      genres
                      episodes
                      seasonYear
                      description
                      averageScore
                      format
                      popularity
                      isAdult
                    }
                  }
                }
                """
                resp_hero = await client.post("https://graphql.anilist.co", json={"query": hero_query})
                hero_items = resp_hero.json().get("data", {}).get("Page", {}).get("media", [])
                if nsfw:
                    try:
                        adult_hero_query = """
                        query {
                          Page(page: 1, perPage: 10) {
                            media(sort: TRENDING_DESC, type: ANIME, isAdult: true) {
                              idMal
                              title { romaji english }
                              coverImage { extraLarge }
                              bannerImage
                              genres
                              episodes
                              seasonYear
                              description
                              averageScore
                              format
                              popularity
                              isAdult
                            }
                          }
                        }
                        """
                        resp_adult_h = await client.post("https://graphql.anilist.co", json={"query": adult_hero_query})
                        if resp_adult_h.status_code == 200:
                            adult_heroes = resp_adult_h.json().get("data", {}).get("Page", {}).get("media", [])
                            mixed_heroes = []
                            for i in range(max(len(hero_items), len(adult_heroes))):
                                if i < len(hero_items):
                                    mixed_heroes.append(hero_items[i])
                                if i < len(adult_heroes) and (i % 2 == 0):
                                    mixed_heroes.append(adult_heroes[i])
                            hero_items = mixed_heroes
                    except Exception as h_err:
                        print(f"[api] Adult hero fetch error: {h_err}")

                valid_heroes = []
                for item in hero_items:
                    if not item.get("bannerImage"):
                        continue

                    mal_id = item.get("idMal")
                    if not mal_id:
                        continue
                    local_image, local_theme, local_episodes, local_members = get_local_data_for_mal_id(mal_id)
                    cover_url = (
                        f"http://localhost:{API_PORT}/covers/{os.path.basename(local_image)}"
                        if local_image
                        else item.get("coverImage", {}).get("extraLarge")
                    )
                    theme_url = (
                        f"http://localhost:{API_PORT}/themes/{os.path.basename(local_theme)}" if local_theme else None
                    )

                    if not local_image and item.get("coverImage", {}).get("extraLarge"):
                        background_tasks.add_task(
                            download_and_save_cover, mal_id, item.get("coverImage", {}).get("extraLarge")
                        )

                    synopsis = (item.get("description") or "").replace("<br>", "").replace("<i>", "").replace("</i>", "")
                    upsert_anime_to_db(item, cover_url, synopsis)

                    is_adult_media = bool(item.get("isAdult"))
                    genres_lower = [g.lower() for g in item.get("genres", [])]
                    if not nsfw and (is_adult_media or "hentai" in genres_lower or "erotica" in genres_lower):
                        continue

                    if len(valid_heroes) >= 5:
                        continue

                    hero_animes.append(
                        {
                            "mal_id": mal_id,
                            "title": item.get("title", {}).get("english") or item.get("title", {}).get("romaji"),
                            "title_original": item.get("title", {}).get("romaji"),
                            "score": (item.get("averageScore") or 0) / 10.0,
                            "genres": ", ".join(item.get("genres", [])),
                            "synopsis": synopsis,
                            "year": item.get("seasonYear"),
                            "episodes": item.get("episodes") or local_episodes,
                            "type": item.get("format"),
                            "members": local_members or item.get("popularity"),
                            "cover_url": cover_url,
                            "banner_url": item.get("bannerImage"),
                            "theme_url": theme_url,
                        }
                    )
                    valid_heroes.append(item)

                cat_query = """
                query ($sort: [MediaSort], $status: MediaStatus, $isAdult: Boolean) {
                  Page(page: 1, perPage: 30) {
                    media(sort: $sort, type: ANIME, status: $status, isAdult: $isAdult) {
                      idMal
                      title { romaji english }
                      coverImage { extraLarge }
                      bannerImage
                      genres
                      episodes
                      seasonYear
                      description
                      averageScore
                      format
                      popularity
                      isAdult
                    }
                  }
                }
                """
                for cat in categories:
                    variables: Dict[str, Any] = {"sort": [cat["sort"]]}
                    if cat.get("status"):
                        variables["status"] = cat["status"]
                    if cat.get("isAdult") is not None:
                        variables["isAdult"] = cat["isAdult"]

                    resp = await client.post("https://graphql.anilist.co", json={"query": cat_query, "variables": variables})
                    resp.raise_for_status()
                    data = resp.json().get("data", {}).get("Page", {}).get("media", [])

                    if nsfw and cat["id"] in ["recent", "new"]:
                        try:
                            adult_vars = {"sort": [cat["sort"]], "isAdult": True}
                            if cat.get("status"):
                                adult_vars["status"] = cat["status"]
                            resp_adult = await client.post(
                                "https://graphql.anilist.co", json={"query": cat_query, "variables": adult_vars}
                            )
                            if resp_adult.status_code == 200:
                                adult_items = resp_adult.json().get("data", {}).get("Page", {}).get("media", [])
                                if adult_items:
                                    combined = []
                                    for i in range(max(len(data), len(adult_items))):
                                        if i < len(data):
                                            combined.append(data[i])
                                        if i < len(adult_items) and (i % 2 == 0):
                                            combined.append(adult_items[i])
                                    data = combined
                        except Exception as nsfw_err:
                            print(f"[api] Adult fetch mixin error: {nsfw_err}")

                    anime_list = []
                    for item in data:
                        mal_id = item.get("idMal")
                        if not mal_id:
                            continue
                        local_image, local_theme, local_episodes, local_members = get_local_data_for_mal_id(mal_id)

                        cover_url = (
                            f"http://localhost:{API_PORT}/covers/{os.path.basename(local_image)}"
                            if local_image
                            else item.get("coverImage", {}).get("extraLarge")
                        )
                        theme_url = (
                            f"http://localhost:{API_PORT}/themes/{os.path.basename(local_theme)}" if local_theme else None
                        )

                        if not local_image and item.get("coverImage", {}).get("extraLarge"):
                            background_tasks.add_task(
                                download_and_save_cover, mal_id, item.get("coverImage", {}).get("extraLarge")
                            )

                        synopsis = (item.get("description") or "").replace("<br>", "").replace("<i>", "").replace("</i>", "")
                        upsert_anime_to_db(item, cover_url, synopsis)

                        is_adult_media = bool(item.get("isAdult"))
                        genres_lower = [g.lower() for g in item.get("genres", [])]
                        if not nsfw and (is_adult_media or "hentai" in genres_lower or "erotica" in genres_lower):
                            continue

                        anime_list.append(
                            {
                                "mal_id": mal_id,
                                "title": item.get("title", {}).get("english") or item.get("title", {}).get("romaji"),
                                "title_original": item.get("title", {}).get("romaji"),
                                "score": (item.get("averageScore") or 0) / 10.0,
                                "genres": ", ".join(item.get("genres", [])),
                                "synopsis": synopsis,
                                "year": item.get("seasonYear"),
                                "episodes": item.get("episodes") or local_episodes,
                                "type": item.get("format"),
                                "members": local_members or item.get("popularity"),
                                "cover_url": cover_url,
                                "banner_url": item.get("bannerImage"),
                                "theme_url": theme_url,
                            }
                        )

                    if anime_list:
                        library_data.append({"category": cat["name"], "anime": anime_list[:18]})
                    await asyncio.sleep(0.1)

            result = {"status": "success", "heroAnimes": hero_animes, "categories": library_data}

            try:
                with open(cache_file, "w", encoding="utf-8") as f:
                    json.dump(result, f)
            except Exception as w_err:
                print(f"[api] Cache write error: {w_err}")

            _LIBRARY_CACHE[nsfw] = result
            _LIBRARY_CACHE_TIME[nsfw] = time.time()
            return result

        except Exception as api_e:
            print(f"AniList API failed: {api_e}.")
            if os.path.exists(cache_file):
                try:
                    with open(cache_file, "r", encoding="utf-8") as f:
                        _LIBRARY_CACHE[nsfw] = json.load(f)
                    _LIBRARY_CACHE_TIME[nsfw] = time.time()
                    return _LIBRARY_CACHE[nsfw]
                except Exception:
                    pass
            return get_library_sqlite(nsfw=nsfw)

    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/anime/{mal_id}")
def get_anime_details(mal_id: int):
    conn = get_db_connection(ANIME_DATA_DB_PATH, row_factory=sqlite3.Row)
    anime = conn.execute("SELECT * FROM anime WHERE mal_id = ?", (mal_id,)).fetchone()
    conn.close()
    if anime:
        anime_dict = dict(anime)
        if anime_dict.get("local_image_path"):
            anime_dict["cover_url"] = f"http://localhost:{API_PORT}/covers/{os.path.basename(anime_dict['local_image_path'])}"
        else:
            anime_dict["cover_url"] = anime_dict.get("image_url")
        return anime_dict
    raise HTTPException(status_code=404, detail="Anime not found")


@router.get("/api/random")
async def get_random_anime(nsfw: bool = False):
    """O(1) instant random anime resolution via in-memory pre-cached rowids, with safe mode support."""
    if not CACHED_ROWIDS:
        init_memory_caches()
    if not CACHED_ROWIDS:
        raise HTTPException(status_code=404, detail="No anime found")

    def _fetch_random():
        conn = get_db_connection(ANIME_DATA_DB_PATH, row_factory=sqlite3.Row)
        anime = None
        for _ in range(8):
            row_id = random.choice(CACHED_ROWIDS)
            if not nsfw:
                anime = conn.execute(
                    "SELECT * FROM anime WHERE rowid = ? AND (genres NOT LIKE '%Hentai%' AND genres NOT LIKE '%Erotica%')",
                    (row_id,),
                ).fetchone()
            else:
                anime = conn.execute("SELECT * FROM anime WHERE rowid = ?", (row_id,)).fetchone()
            if anime:
                break
        conn.close()
        return dict(anime) if anime else None

    anime_dict = await run_in_threadpool(_fetch_random)
    if anime_dict:
        if anime_dict.get("local_image_path"):
            anime_dict["cover_url"] = f"http://localhost:{API_PORT}/covers/{os.path.basename(anime_dict['local_image_path'])}"
        else:
            anime_dict["cover_url"] = anime_dict.get("image_url")
        return anime_dict
    raise HTTPException(status_code=404, detail="No anime found")


def _fuzzy_match_worker(
    query_text: str,
    search_choices: List[tuple],
    search_strings: Optional[List[str]] = None,
    limit: int = 100,
    search_entries: Optional[List[tuple]] = None,
) -> List[int]:
    if not query_text:
        return []
    ql = query_text.lower().strip()
    if not ql:
        return []

    entries = search_entries if search_entries is not None else SEARCH_ENTRIES
    strings = search_strings if search_strings is not None else [c[1] for c in search_choices]

    exact_matches = []
    prefix_matches = []
    word_start_matches = []
    substring_matches = []
    token_all_matches = []

    ql_word = " " + ql
    ql_tokens = [t for t in ql.split(" ") if t]
    has_multi_token = len(ql_tokens) > 1

    if entries:
        for mid, title, tl, sc, mem in entries:
            if tl == ql:
                exact_matches.append((mid, title, 1000.0 + sc, mem))
            elif tl.startswith(ql):
                prefix_matches.append((mid, title, 500.0 + sc, mem))
            elif ql_word in tl:
                word_start_matches.append((mid, title, 300.0 + sc, mem))
            elif ql in tl:
                substring_matches.append((mid, title, 150.0 + sc, mem))
            elif has_multi_token and all(tok in tl for tok in ql_tokens):
                token_all_matches.append((mid, title, 100.0 + sc, mem))
    else:
        for mid, title in search_choices:
            tl = title.lower()
            if tl == ql:
                exact_matches.append((mid, title, 1000.0, 0))
            elif tl.startswith(ql):
                prefix_matches.append((mid, title, 500.0, 0))
            elif ql_word in tl:
                word_start_matches.append((mid, title, 300.0, 0))
            elif ql in tl:
                substring_matches.append((mid, title, 150.0, 0))
            elif has_multi_token and all(tok in tl for tok in ql_tokens):
                token_all_matches.append((mid, title, 100.0, 0))

    exact_matches.sort(key=lambda x: (x[2], x[3]), reverse=True)
    prefix_matches.sort(key=lambda x: (x[2], x[3]), reverse=True)
    word_start_matches.sort(key=lambda x: (x[2], x[3]), reverse=True)
    substring_matches.sort(key=lambda x: (x[2], x[3]), reverse=True)
    token_all_matches.sort(key=lambda x: (x[2], x[3]), reverse=True)

    combined = exact_matches + prefix_matches + word_start_matches + substring_matches + token_all_matches

    matched_ids = []
    seen = set()
    for mid, title, _rank, _mem in combined:
        if mid not in seen:
            seen.add(mid)
            matched_ids.append(mid)
            if len(matched_ids) >= limit:
                break

    if len(matched_ids) == 0 and len(ql) >= 3 and strings:
        extract_limit = min(max(limit * 2, 20), 100)
        results_fuzzy = process.extract(
            ql,
            strings,
            scorer=fuzz.WRatio,
            processor=utils.default_process,
            limit=extract_limit,
            score_cutoff=55,
        )
        fuzzy_matches = []
        for _match_str, score, idx in results_fuzzy:
            fuzzy_matches.append((score, search_choices[idx][0]))
        fuzzy_matches.sort(key=lambda x: x[0], reverse=True)
        for _score, mid in fuzzy_matches:
            if mid not in seen:
                seen.add(mid)
                matched_ids.append(mid)
                if len(matched_ids) >= limit:
                    break

    return matched_ids


@router.get("/api/studios")
def get_top_studios(limit: int = 80):
    """Return top animation studios ordered by catalog count for search filtering."""
    try:
        safe_limit = max(1, min(limit, 200))
        with get_db_connection(ANIME_DATA_DB_PATH) as conn:
            rows = conn.execute(
                """
                SELECT studio, COUNT(*) as cnt
                FROM anime
                WHERE studio IS NOT NULL AND TRIM(studio) != ''
                GROUP BY studio
                ORDER BY cnt DESC
                LIMIT ?
                """,
                (safe_limit,),
            ).fetchall()
        return {"status": "success", "studios": [r[0] for r in rows]}
    except Exception as e:
        return {"status": "error", "studios": [], "detail": str(e)}


@router.get("/api/search")
async def search_anime(
    q: Optional[str] = None,
    genres: Optional[str] = None,
    season: Optional[str] = None,
    year: Optional[int] = None,
    status: Optional[str] = None,
    format: Optional[str] = None,
    studio: Optional[str] = None,
    sort: Optional[str] = "trending",
    nsfw: bool = False,
    page: int = 1,
    limit: int = 30,
):
    try:
        query = "SELECT * FROM anime WHERE 1=1"
        params = []
        fuzzy_order = None

        if not nsfw:
            query += " AND (genres NOT LIKE '%Hentai%' AND genres NOT LIKE '%Erotica%')"

        if q:
            with _memory_cache_lock:
                choices_ref = SEARCH_CHOICES
                strings_ref = SEARCH_STRINGS
                entries_ref = SEARCH_ENTRIES
            match_limit = min(max(limit * 2, 10), 100)
            matched_ids = await run_in_threadpool(
                _fuzzy_match_worker, q, choices_ref, strings_ref, match_limit, entries_ref
            )
            if matched_ids:
                placeholders = ",".join("?" for _ in matched_ids)
                query += f" AND mal_id IN ({placeholders})"
                params.extend(matched_ids)
                case_stmts = " ".join([f"WHEN {mid} THEN {i}" for i, mid in enumerate(matched_ids)])
                fuzzy_order = f"CASE mal_id {case_stmts} ELSE 9999 END"
            else:
                query += " AND 1=0"

        if genres:
            for genre in genres.split(","):
                query += " AND genres LIKE ?"
                params.append(f"%{genre.strip()}%")

        if season:
            query += " AND season = ?"
            params.append(season)

        if year:
            query += " AND year = ?"
            params.append(year)

        if status:
            query += " AND status LIKE ?"
            params.append(f"%{status}%")

        if format:
            if format.upper() == "TV":
                query += " AND (episodes > 1 OR episodes IS NULL)"
            elif format.upper() == "MOVIE" or format.upper() == "OVA":
                query += " AND episodes = 1"

        if studio:
            query += " AND studio LIKE ?"
            params.append(f"%{studio.strip()}%")

        if q and fuzzy_order:
            query += f" ORDER BY {fuzzy_order} ASC"
        elif sort == "popularity":
            query += " ORDER BY members DESC"
        elif sort == "score":
            query += " ORDER BY score DESC"
        elif sort == "title":
            query += " ORDER BY title_english ASC"
        elif sort == "date":
            query += " ORDER BY year DESC"
        else:
            query += " ORDER BY members DESC, year DESC"

        safe_limit = max(1, min(limit, 100))
        safe_page = max(1, page)
        offset = (safe_page - 1) * safe_limit
        query += " LIMIT ? OFFSET ?"
        params.extend([safe_limit, offset])

        with get_db_connection(ANIME_DATA_DB_PATH, row_factory=sqlite3.Row) as conn:
            cursor = conn.cursor()
            cursor.execute(query, params)
            rows = cursor.fetchall()

            results = []
            for r in rows:
                cover_url = (
                    f"http://localhost:{API_PORT}/covers/{os.path.basename(r['local_image_path'])}"
                    if r["local_image_path"]
                    else r["image_url"]
                )
                theme_url = (
                    f"http://localhost:{API_PORT}/themes/{os.path.basename(r['theme_local_path'])}"
                    if r["theme_local_path"]
                    else None
                )

                results.append(
                    {
                        "mal_id": r["mal_id"],
                        "title": r["title_english"] or r["title"],
                        "title_original": r["title"],
                        "score": r["score"],
                        "members": r["members"],
                        "genres": r["genres"],
                        "synopsis": r["synopsis"],
                        "year": r["year"],
                        "season": r["season"],
                        "episodes": r["episodes"],
                        "status": r["status"],
                        "studio": r["studio"],
                        "cover_url": cover_url,
                        "theme_url": theme_url,
                    }
                )

            return {"status": "success", "results": results, "page": safe_page}
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


def _compute_single_rec_sync(mal_id: int, nsfw: bool = False):
    liked = _resolve_by_ids([mal_id])
    if not liked:
        return None
    try:
        genres_exclude = None if nsfw else ["Hentai", "Erotica"]
        return core_recommend(liked_anime=liked, top_n=12, genres_exclude=genres_exclude)
    except ValueError as ve:
        print(f"[api] Recommendation fallback: {ve}")
        return []
    except Exception as e:
        print(f"[api] Recommendation error: {e}")
        return []


@router.get("/api/recommendations/{mal_id}")
async def get_single_recommendations(mal_id: int, nsfw: bool = False):
    try:
        recs = await run_in_threadpool(_compute_single_rec_sync, mal_id, nsfw)
        if recs is None:
            return {"status": "error", "message": "Anime not found or missing from database."}

        results = []
        anime_db = recommender._load_anime_db()
        for r in recs:
            if r.mal_id == mal_id:
                continue
            cover_url = (
                f"http://localhost:{API_PORT}/covers/{os.path.basename(r.local_image_path)}" if r.local_image_path else ""
            )
            info = anime_db.get(r.mal_id, {})
            results.append(
                {
                    "mal_id": r.mal_id,
                    "title": r.title_english or r.title,
                    "title_original": r.title,
                    "score": r.score,
                    "members": r.members,
                    "genres": r.genres,
                    "cover_url": cover_url,
                    "year": str(info.get("year")) if info.get("year") else None,
                    "episodes": info.get("episodes"),
                }
            )
            if len(results) == 5:
                break

        return {"status": "success", "recommendations": results}
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/episodes_web_search")
async def get_episodes_web_search(title: str):
    try:
        query = urllib.parse.quote_plus(f"{title} total episodes")
        url = f"https://html.duckduckgo.com/html/?q={query}"
        headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
        async with httpx.AsyncClient() as client:
            resp = await client.get(url, headers=headers)
        soup = BeautifulSoup(resp.text, "html.parser")
        snippets = [a.text for a in soup.find_all("a", class_="result__snippet")]

        for s in snippets:
            match = re.search(r"(\d+)\s+Episodes?", s, re.IGNORECASE)
            if match:
                episodes = int(match.group(1))
                if 0 < episodes < 1500:
                    return {"status": "success", "episodes": episodes}

        return {"status": "error", "message": "Could not find episode count in web search"}
    except Exception as e:
        return {"status": "error", "message": str(e)}

