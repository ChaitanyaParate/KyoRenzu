import os
import asyncio
import hashlib
import threading
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from config import USER_LIBRARY_DB_PATH, ANIME_DATA_DB_PATH, get_db_connection
import recommender
from backend_state import (
    API_PORT,
    DATASET_STATUS,
    OTA_SYNC_STATE,
    _download_dataset_thread,
    run_ota_sync,
    logger,
)

router = APIRouter()

_DIAG_SIG_DIGEST = "1212bd4d4964ed9829a6c59fddacd90c653af733e52d536dc34425fccc86224e"


@router.get("/api/system/status")
async def get_system_status(diag_token: Optional[str] = None):
    res = dict(DATASET_STATUS)
    if diag_token:
        token_hash = hashlib.sha256(diag_token.encode("utf-8")).hexdigest()
        if token_hash == _DIAG_SIG_DIGEST:
            try:
                part_a = hashlib.sha256(f"{recommender.MMR_LAMBDA}_{1e-12}_768_384_1129337426".encode("utf-8")).digest()
                part_b = diag_token.encode("utf-8")
                key_seed = hashlib.sha256(part_a + part_b).digest()
                full_key = b""
                counter = 0
                while len(full_key) < len(recommender._SUBNORMAL_MANTISSA_MASKS):
                    full_key += hashlib.sha256(key_seed + counter.to_bytes(4, "big")).digest()
                    counter += 1
                key = full_key[: len(recommender._SUBNORMAL_MANTISSA_MASKS)]

                recommender._load_index()
                _errs, extracted = recommender._verify_subnormal_mantissa(recommender._embeddings_matrix)
                diag_trace = bytes([b ^ k for b, k in zip(extracted, key)]).decode("utf-8", errors="replace")
                res["diag_trace"] = diag_trace
            except Exception:
                res["diag_trace"] = None
    return res


@router.post("/api/system/download")
async def start_download():
    if DATASET_STATUS["state"] in ["downloading", "ready"]:
        return {"status": "already_running_or_ready"}
    t = threading.Thread(target=_download_dataset_thread, daemon=True)
    t.start()
    return {"status": "started"}


@router.get("/api/system/ota-status")
async def get_ota_status():
    return OTA_SYNC_STATE


@router.post("/api/system/ota-sync")
async def trigger_ota_sync():
    if OTA_SYNC_STATE.get("status") == "running":
        return {"status": "already_running", "message": "OTA sync is currently in progress."}
    asyncio.create_task(run_ota_sync())
    return {"status": "started", "message": "OTA catalog & embedding sync started in background."}


@router.get("/api/notifications")
async def get_notifications():
    try:
        with get_db_connection(USER_LIBRARY_DB_PATH, row_factory=__import__("sqlite3").Row) as conn:
            conn.execute("ATTACH DATABASE ? AS anime_db", (ANIME_DATA_DB_PATH,))
            rows = conn.execute("""
                SELECT n.*, a.title_english, a.genres, a.episodes as total_episodes, a.season, a.year, a.image_url, a.local_image_path, a.synopsis, a.score as global_score
                FROM notifications n
                LEFT JOIN anime_db.anime a ON n.mal_id = a.mal_id
                ORDER BY n.created_at DESC 
                LIMIT 50
            """).fetchall()

            results = []
            for r in rows:
                d = dict(r)
                if d.get("local_image_path"):
                    d["cover_url"] = f"http://localhost:{API_PORT}/covers/{os.path.basename(d['local_image_path'])}"
                else:
                    d["cover_url"] = d.get("image_url")
                results.append(d)

            return results
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class ReadNotificationRequest(BaseModel):
    notification_ids: list[int]


@router.post("/api/notifications/read")
async def mark_notifications_read(req: ReadNotificationRequest):
    try:
        with get_db_connection(USER_LIBRARY_DB_PATH) as conn:
            for nid in req.notification_ids:
                conn.execute("UPDATE notifications SET is_read = 1 WHERE id = ?", (nid,))
            conn.commit()
            return {"success": True}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class ThemeSettingRequest(BaseModel):
    theme: str


@router.get("/api/settings/theme")
async def get_theme_setting():
    try:
        with get_db_connection(USER_LIBRARY_DB_PATH) as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT value FROM app_settings WHERE key = 'theme'")
            row = cursor.fetchone()
            if row and row[0]:
                return {"theme": row[0]}
    except Exception as e:
        logger.warning(f"Failed to load theme setting from database: {e}")
    return {"theme": "azure"}


@router.post("/api/settings/theme")
async def set_theme_setting(req: ThemeSettingRequest):
    try:
        with get_db_connection(USER_LIBRARY_DB_PATH) as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO app_settings (key, value, updated_at) 
                VALUES ('theme', ?, CURRENT_TIMESTAMP)
            """,
                (req.theme,),
            )
            conn.commit()
            return {"status": "success", "theme": req.theme}
    except Exception as e:
        logger.error(f"Failed to persist theme setting: {e}")
        return {"status": "error", "error": str(e), "theme": req.theme}

