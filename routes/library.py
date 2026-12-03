import os
import io
import csv
import time
import sqlite3
import traceback
import xml.etree.ElementTree as ET
from typing import Optional, Any

from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from fastapi.responses import Response
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel

from config import (
    ANIME_DATA_DB_PATH,
    USER_LIBRARY_DB_PATH,
    COVERS_DIR,
    get_db_connection,
)
import recommender
from backend_state import API_PORT

router = APIRouter()


class UserLibraryUpdate(BaseModel):
    mal_id: int
    anime_title: Optional[str] = None
    status: Optional[str] = None
    episodes_watched: Optional[int] = None
    score: Optional[float] = None
    notes: Optional[str] = None
    is_favorite: Optional[int] = None
    rewatch_count: Optional[int] = None
    started_at: Optional[str] = None
    completed_at: Optional[str] = None


class BatchLibraryUpdate(BaseModel):
    mal_ids: list[int]
    action: str  # "status" | "delete" | "favorite"
    value: Optional[Any] = None


@router.get("/api/user_library")
async def get_user_library():
    try:
        anime_db = recommender._load_anime_db()
        with get_db_connection(USER_LIBRARY_DB_PATH) as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            cursor.execute("""
                SELECT 
                    mal_id, status, episodes_watched, score, updated_at, notes,
                    anime_title, is_favorite, rewatch_count, started_at, completed_at
                FROM user_library
                ORDER BY updated_at DESC
            """)
            rows = cursor.fetchall()

        insights = recommender.get_user_library_insights()
        taste_matches = insights.get("taste_matches", {})

        library = []
        for row in rows:
            item = dict(row)
            mid = item["mal_id"]
            meta = anime_db.get(mid, {})

            item["title"] = meta.get("title") or item.get("anime_title") or f"Anime {mid}"
            item["title_english"] = meta.get("title_english") or ""
            item["title_japanese"] = meta.get("title_japanese") or ""
            item["genres"] = meta.get("genres") or ""
            total_eps = meta.get("episodes") or 0
            item["total_episodes"] = total_eps
            item["season"] = meta.get("season") or ""
            item["year"] = meta.get("year")
            item["global_score"] = meta.get("global_score") or meta.get("score") or 0.0
            item["synopsis"] = meta.get("synopsis") or ""
            item["airing_status"] = meta.get("airing_status") or meta.get("status") or ""
            item["studio"] = meta.get("studio") or ""

            eps_watched = item.get("episodes_watched") or 0
            if total_eps > 0:
                item["unwatched_aired_episodes"] = max(0, total_eps - eps_watched)
            else:
                item["unwatched_aired_episodes"] = 0

            item["taste_match_pct"] = taste_matches.get(mid)

            local_img = meta.get("local_image_path")
            has_local = False
            if local_img:
                if os.path.exists(local_img) or os.path.exists(os.path.join(COVERS_DIR, os.path.basename(local_img))):
                    has_local = True
            elif os.path.exists(os.path.join(COVERS_DIR, f"{mid}.jpg")):
                local_img = f"{mid}.jpg"
                has_local = True

            if has_local:
                item["cover_url"] = f"http://localhost:{API_PORT}/covers/{os.path.basename(local_img)}"
            else:
                item["cover_url"] = meta.get("image_url") or ""

            library.append(item)
        return {"status": "success", "library": library}
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/user_library/insights")
async def get_user_library_insights_endpoint():
    try:
        insights = await run_in_threadpool(recommender.get_user_library_insights)
        taste_dna = insights.get("taste_dna", {})
        return {"status": "success", **taste_dna, **insights}
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/user_library/batch")
async def batch_update_user_library(req: BatchLibraryUpdate):
    if not req.mal_ids:
        return {"status": "success", "modified": 0}

    try:
        anime_db = recommender._load_anime_db()
        now_iso = time.strftime("%Y-%m-%d %H:%M:%S")

        with get_db_connection(USER_LIBRARY_DB_PATH) as conn:
            c = conn.cursor()

            if req.action == "delete":
                placeholders = ",".join("?" for _ in req.mal_ids)
                c.execute(f"DELETE FROM user_library WHERE mal_id IN ({placeholders})", req.mal_ids)
                modified = c.rowcount

            elif req.action == "favorite":
                fav_val = 1 if req.value in (1, True, "1", "true") else 0
                placeholders = ",".join("?" for _ in req.mal_ids)
                c.execute(
                    f"UPDATE user_library SET is_favorite = ?, updated_at = CURRENT_TIMESTAMP WHERE mal_id IN ({placeholders})",
                    [fav_val] + req.mal_ids,
                )
                modified = c.rowcount

            elif req.action == "status":
                new_status = str(req.value)
                modified = 0
                for mid in req.mal_ids:
                    meta = anime_db.get(mid, {})
                    total_eps = meta.get("episodes") or 0

                    cur = c.execute(
                        "SELECT episodes_watched, started_at, completed_at FROM user_library WHERE mal_id = ?", (mid,)
                    ).fetchone()
                    if cur:
                        curr_eps, started_at, completed_at = cur
                        new_eps = curr_eps
                        new_started = started_at
                        new_completed = completed_at

                        if new_status == "Completed":
                            if total_eps > 0:
                                new_eps = total_eps
                            new_completed = now_iso
                        elif new_status == "Watching":
                            if not new_started:
                                new_started = now_iso

                        c.execute(
                            """
                            UPDATE user_library
                            SET status = ?, episodes_watched = ?, started_at = ?, completed_at = ?, updated_at = CURRENT_TIMESTAMP
                            WHERE mal_id = ?
                        """,
                            (new_status, new_eps, new_started, new_completed, mid),
                        )
                        modified += 1
            else:
                raise HTTPException(status_code=400, detail=f"Unsupported action: {req.action}")

            conn.commit()
            return {"status": "success", "affected": modified, "modified": modified}
    except HTTPException:
        raise
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/user_library")
async def update_user_library(update: UserLibraryUpdate):
    try:
        anime_db = recommender._load_anime_db()
        info = anime_db.get(update.mal_id, {})
        total_eps = info.get("episodes") or 0
        now_iso = time.strftime("%Y-%m-%d %H:%M:%S")

        with get_db_connection(USER_LIBRARY_DB_PATH) as conn:
            cursor = conn.cursor()

            title = update.anime_title
            if not title:
                title = info.get("title_english") or info.get("title") or ""

            cursor.execute(
                """
                SELECT status, episodes_watched, score, notes, anime_title,
                       is_favorite, rewatch_count, started_at, completed_at
                FROM user_library WHERE mal_id = ?
            """,
                (update.mal_id,),
            )
            row = cursor.fetchone()

            if row:
                (
                    curr_status,
                    curr_eps,
                    curr_score,
                    curr_notes,
                    curr_title,
                    curr_fav,
                    curr_rewatch,
                    curr_started,
                    curr_completed,
                ) = row
                new_status = update.status if update.status is not None else curr_status
                new_episodes = update.episodes_watched if update.episodes_watched is not None else curr_eps
                new_score = update.score if update.score is not None else curr_score
                new_notes = update.notes if update.notes is not None else curr_notes
                new_title = title if title is not None else curr_title
                new_fav = update.is_favorite if update.is_favorite is not None else (curr_fav or 0)
                new_rewatch = update.rewatch_count if update.rewatch_count is not None else (curr_rewatch or 0)
                new_started = update.started_at if update.started_at is not None else curr_started
                new_completed = update.completed_at if update.completed_at is not None else curr_completed

                if total_eps > 0 and new_episodes >= total_eps:
                    new_episodes = total_eps
                    new_status = "Completed"
                    if not new_completed:
                        new_completed = now_iso
                elif new_episodes > 0 and new_status == "Plan to Watch":
                    new_status = "Watching"
                    if not new_started:
                        new_started = now_iso

                if new_status == "Completed" and not new_completed:
                    new_completed = now_iso
                if new_status == "Watching" and not new_started:
                    new_started = now_iso

                cursor.execute(
                    """
                    UPDATE user_library 
                    SET status = ?, episodes_watched = ?, score = ?, notes = ?, anime_title = ?,
                        is_favorite = ?, rewatch_count = ?, started_at = ?, completed_at = ?,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE mal_id = ?
                """,
                    (
                        new_status,
                        new_episodes,
                        new_score,
                        new_notes,
                        new_title,
                        new_fav,
                        new_rewatch,
                        new_started,
                        new_completed,
                        update.mal_id,
                    ),
                )
            else:
                new_status = update.status if update.status is not None else "Watching"
                new_episodes = update.episodes_watched if update.episodes_watched is not None else 0
                new_score = update.score if update.score is not None else 0
                new_notes = update.notes if update.notes is not None else ""
                new_title = title if title is not None else ""
                new_fav = update.is_favorite if update.is_favorite is not None else 0
                new_rewatch = update.rewatch_count if update.rewatch_count is not None else 0
                new_started = update.started_at
                new_completed = update.completed_at

                if total_eps > 0 and new_episodes >= total_eps:
                    new_episodes = total_eps
                    new_status = "Completed"
                    if not new_completed:
                        new_completed = now_iso
                elif new_episodes > 0 and new_status == "Plan to Watch":
                    new_status = "Watching"
                    if not new_started:
                        new_started = now_iso

                if new_status == "Completed" and not new_completed:
                    new_completed = now_iso
                if new_status == "Watching" and not new_started:
                    new_started = now_iso

                cursor.execute(
                    """
                    INSERT INTO user_library (
                        mal_id, status, episodes_watched, score, notes, anime_title,
                        is_favorite, rewatch_count, started_at, completed_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                    (
                        update.mal_id,
                        new_status,
                        new_episodes,
                        new_score,
                        new_notes,
                        new_title,
                        new_fav,
                        new_rewatch,
                        new_started,
                        new_completed,
                    ),
                )

            conn.commit()
            return {
                "status": "success",
                "episodes_watched": new_episodes,
                "status_value": new_status,
                "item": {
                    "mal_id": update.mal_id,
                    "status": new_status,
                    "episodes_watched": new_episodes,
                    "score": new_score,
                    "is_favorite": new_fav,
                    "started_at": new_started,
                    "completed_at": new_completed,
                },
            }
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/api/user_library/{mal_id}")
async def delete_user_library_item(mal_id: int):
    try:
        with get_db_connection(USER_LIBRARY_DB_PATH) as conn:
            cursor = conn.cursor()
            cursor.execute("DELETE FROM user_library WHERE mal_id = ?", (mal_id,))
            if cursor.rowcount == 0:
                raise HTTPException(status_code=404, detail="Item not found")
            conn.commit()
        return {"status": "success"}
    except HTTPException:
        raise
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/library/export")
async def export_user_library(format: str = "xml"):
    try:
        with get_db_connection(USER_LIBRARY_DB_PATH, row_factory=sqlite3.Row) as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT u.mal_id, u.status, u.episodes_watched, u.score
                FROM user_library u
            """)
            rows = cursor.fetchall()

        with get_db_connection(ANIME_DATA_DB_PATH, row_factory=sqlite3.Row) as conn2:
            cursor2 = conn2.cursor()
            anime_info = {}
            if rows:
                mal_ids = [str(r["mal_id"]) for r in rows]
                cursor2.execute(
                    f"SELECT mal_id, title_english, title, episodes FROM anime WHERE mal_id IN ({','.join(mal_ids)})"
                )
                for r in cursor2.fetchall():
                    anime_info[r["mal_id"]] = dict(r)

        status_map = {
            "Completed": "Completed",
            "Watching": "Watching",
            "On-Hold": "On-Hold",
            "Dropped": "Dropped",
            "Plan to Watch": "Planned",
        }

        if format == "csv":
            output = io.StringIO()
            writer = csv.writer(output)
            writer.writerow(["ID", "title", "status", "score", "episodes_watched", "total_episodes"])
            for r in rows:
                mal_id = r["mal_id"]
                info = anime_info.get(mal_id, {})
                title = info.get("title_english") or info.get("title") or f"Unknown {mal_id}"
                total_episodes = info.get("episodes") or 0
                writer.writerow(
                    [
                        mal_id,
                        title,
                        status_map.get(r["status"], r["status"]),
                        r["score"],
                        r["episodes_watched"],
                        total_episodes,
                    ]
                )
            return Response(
                content=output.getvalue(),
                media_type="text/csv",
                headers={"Content-Disposition": "attachment; filename=library_export.csv"},
            )

        else:
            import xml.dom.minidom

            root = ET.Element("myanimelist")
            myinfo = ET.SubElement(root, "myinfo")
            ET.SubElement(myinfo, "user_name").text = "AnikotoUser"
            ET.SubElement(myinfo, "user_export_type").text = "1"

            for r in rows:
                anime = ET.SubElement(root, "anime")
                mal_id = r["mal_id"]
                info = anime_info.get(mal_id, {})

                ET.SubElement(anime, "series_animedb_id").text = str(mal_id)
                ET.SubElement(anime, "series_title").text = (
                    "___CDATA___" + str(info.get("title_english") or info.get("title") or f"Unknown {mal_id}") + "___ENDCDATA___"
                )
                ET.SubElement(anime, "series_type").text = "TV"
                ET.SubElement(anime, "series_episodes").text = str(info.get("episodes") or 0)

                ET.SubElement(anime, "my_watched_episodes").text = str(r["episodes_watched"])
                ET.SubElement(anime, "my_score").text = str(r["score"])
                ET.SubElement(anime, "my_status").text = status_map.get(r["status"], r["status"])
                ET.SubElement(anime, "update_on_import").text = "1"

            xml_str = ET.tostring(root, encoding="unicode", xml_declaration=False)
            xml_str = xml.dom.minidom.parseString(xml_str).toprettyxml(indent="\t")
            xml_str = xml_str.replace(
                '<?xml version="1.0" ?>',
                '<?xml version="1.0" encoding="UTF-8" ?>\n\t\t<!--\n\t\t Created by XML Export feature at MyAnimeList.net\n\t\t-->\n',
            )
            xml_str = xml_str.replace("___CDATA___", "<![CDATA[").replace("___ENDCDATA___", "]]>")
            return Response(
                content=xml_str,
                media_type="application/xml",
                headers={"Content-Disposition": "attachment; filename=library_export.xml"},
            )

    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/library/import")
async def import_user_library(file: UploadFile = File(...), overwrite: bool = Form(False)):
    try:
        content = await file.read()

        status_map = {
            "Completed": "Completed",
            "Watching": "Watching",
            "On-Hold": "On-Hold",
            "Dropped": "Dropped",
            "Plan to Watch": "Planned",
        }

        imported_entries = []

        if file.filename.endswith(".csv"):
            text = content.decode("utf-8")
            reader = csv.DictReader(io.StringIO(text))

            with get_db_connection(ANIME_DATA_DB_PATH) as adb:
                adb_cursor = adb.cursor()
                for row in reader:
                    mal_id = 0
                    try:
                        mal_id = int(row.get("anime_id", 0) or row.get("mal_id", 0) or 0)
                    except ValueError:
                        pass

                    if mal_id <= 0:
                        title = row.get("Anime", "") or row.get("title", "") or row.get("Anime Movie", "")
                        if not title:
                            continue
                        adb_cursor.execute(
                            "SELECT mal_id FROM anime WHERE title_english LIKE ? OR title LIKE ? COLLATE NOCASE",
                            (f"%{title}%", f"%{title}%"),
                        )
                        res = adb_cursor.fetchone()
                        if res:
                            mal_id = res[0]
                        else:
                            continue

                    status = status_map.get(row.get("status", ""), "Completed")
                    score = float(row.get("score", 0) or 0)
                    ep_str = row.get("my_watched_episodes", "") or row.get("episodes_watched", "") or row.get("Ep. No.", "")
                    try:
                        episodes_watched = int(ep_str) if ep_str else 0
                    except ValueError:
                        episodes_watched = 0

                    adb_cursor.execute("SELECT title_english, title, episodes FROM anime WHERE mal_id = ?", (mal_id,))
                    base_res = adb_cursor.fetchone()
                    if not base_res:
                        imported_entries.append((mal_id, status, episodes_watched, score))
                        continue

                    base_total_eps = base_res[2] or 0
                    base_title = base_res[0] or base_res[1] or ""

                    if base_total_eps > 0 and episodes_watched > base_total_eps:
                        imported_entries.append((mal_id, "Completed", base_total_eps, score))
                        remaining = episodes_watched - base_total_eps

                        search_term = base_title.split(":")[0]
                        if " Season" in search_term:
                            search_term = search_term.split(" Season")[0]
                        if len(search_term) < 4:
                            search_term = base_title

                        adb_cursor.execute(
                            """
                            SELECT mal_id, episodes, title, title_english 
                            FROM anime 
                            WHERE (title_english LIKE ? OR title LIKE ? COLLATE NOCASE) 
                            AND mal_id != ? 
                            ORDER BY year ASC, aired_from ASC
                        """,
                            (f"{search_term}%", f"{search_term}%", mal_id),
                        )

                        for rel in adb_cursor.fetchall():
                            if remaining <= 0:
                                break
                            rel_id, rel_eps = rel[0], rel[1] or 0
                            rel_title = str(rel[2] or "").lower() + " " + str(rel[3] or "").lower()

                            if rel_eps == 0:
                                continue

                            skip_keywords = [
                                "ova",
                                "ona",
                                "oad",
                                "movie",
                                "picture drama",
                                "recap",
                                "special",
                                "junior high",
                                "chibi",
                                "bow and arrow",
                                "wings of freedom",
                                "roar of awakening",
                                "chronicle",
                                "music",
                                "digest",
                                "preview",
                                "summary",
                                "no regrets",
                                "lost girls",
                            ]
                            if any(kw in rel_title for kw in skip_keywords):
                                continue

                            if rel_eps < 5 and base_total_eps > 8:
                                continue

                            if remaining >= rel_eps:
                                imported_entries.append((rel_id, "Completed", rel_eps, score))
                                remaining -= rel_eps
                            else:
                                imported_entries.append((rel_id, "Watching", remaining, score))
                                remaining = 0
                    else:
                        imported_entries.append((mal_id, status, episodes_watched, score))

        elif file.filename.endswith(".xml"):
            root = ET.fromstring(content)
            for anime in root.findall("anime"):
                mal_id_el = anime.find("series_animedb_id")
                if mal_id_el is None or not mal_id_el.text:
                    continue
                mal_id = int(mal_id_el.text)

                status_el = anime.find("my_status")
                status = status_map.get(status_el.text if status_el is not None else "", "Watching")

                score_el = anime.find("my_score")
                score = float(score_el.text) if score_el is not None and score_el.text else 0

                eps_el = anime.find("my_watched_episodes")
                episodes_watched = int(eps_el.text) if eps_el is not None and eps_el.text else 0

                imported_entries.append((mal_id, status, episodes_watched, score))
        else:
            raise HTTPException(status_code=400, detail="Unsupported file format")

        with get_db_connection(USER_LIBRARY_DB_PATH) as conn:
            cursor = conn.cursor()
            if overwrite:
                cursor.execute("DELETE FROM user_library")

            for mal_id, status, episodes_watched, score in imported_entries:
                cursor.execute("SELECT mal_id FROM user_library WHERE mal_id = ?", (mal_id,))
                if cursor.fetchone():
                    cursor.execute(
                        """
                        UPDATE user_library 
                        SET status = ?, episodes_watched = ?, score = ?, updated_at = CURRENT_TIMESTAMP
                        WHERE mal_id = ?
                    """,
                        (status, episodes_watched, score, mal_id),
                    )
                else:
                    cursor.execute(
                        """
                        INSERT INTO user_library (mal_id, status, episodes_watched, score)
                        VALUES (?, ?, ?, ?)
                    """,
                        (mal_id, status, episodes_watched, score),
                    )
            conn.commit()

        return {"status": "success", "imported": len(imported_entries)}
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

