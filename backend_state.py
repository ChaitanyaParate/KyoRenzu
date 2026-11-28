import os
import sys
import signal
import atexit
import sqlite3
import threading
import time
import json
import shutil
import filecmp
import zipfile
import asyncio
import traceback
import logging
from typing import Dict, List, Set, Any

import httpx
import gdown
from fastapi.concurrency import run_in_threadpool

from config import (
    APP_DATA_DIR,
    ANIME_DATA_DB_PATH,
    USER_LIBRARY_DB_PATH,
    COVER_EMBEDDINGS_PATH,
    SYNOPSIS_EMBEDDINGS_PATH,
    COVERS_DIR,
    BIN_DIR,
    ANI_CLI_BIN_PATH,
    OTA_SYNC_STATE_PATH,
    IS_WINDOWS,
    get_resource_path,
    get_db_connection,
    init_wal_mode,
)
import recommender

logger = logging.getLogger("kyorenzu")

CURL_EXE = "curl_chrome116" if shutil.which("curl_chrome116") else "curl"
API_PORT = int(os.environ.get("KYORENZU_PORT", os.environ.get("PORT", "8000")))


class EndpointFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        return "/api/notifications" not in record.getMessage()


logging.getLogger("uvicorn.access").addFilter(EndpointFilter())

# ── Subprocess Process Group Management (Guardrail #2) ─────────────────────────
ACTIVE_SUBPROCESS_PGIDS: Set[int] = set()
_pgid_lock = threading.Lock()


def register_subprocess_pgid(pgid: int):
    with _pgid_lock:
        ACTIVE_SUBPROCESS_PGIDS.add(pgid)


def unregister_subprocess_pgid(pgid: int):
    with _pgid_lock:
        ACTIVE_SUBPROCESS_PGIDS.discard(pgid)


def cleanup_all_subprocesses():
    """Tears down all active subprocess process groups spawned by api.py on shutdown."""
    with _pgid_lock:
        for pgid in list(ACTIVE_SUBPROCESS_PGIDS):
            if IS_WINDOWS:
                try:
                    subprocess.run(
                        ["taskkill", "/F", "/T", "/PID", str(pgid)],
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL,
                    )
                    print(f"[api] Cleaned up active child process tree PID {pgid}")
                except Exception as e:
                    print(f"[api] Error killing PID {pgid}: {e}")
            else:
                try:
                    os.killpg(pgid, signal.SIGTERM)
                    print(f"[api] Cleaned up active child process group {pgid}")
                except (ProcessLookupError, PermissionError):
                    pass
                except Exception as e:
                    print(f"[api] Error killing pgid {pgid}: {e}")
        ACTIVE_SUBPROCESS_PGIDS.clear()


import subprocess  # noqa: E402
atexit.register(cleanup_all_subprocesses)

# ── In-Memory Caches & OTA Cache Coherency (Guardrail #3) ──────────────────────
# Keep object identities stable so re-exports in api.py always stay live.
CACHED_ROWIDS: List[int] = []
SEARCH_TITLE_MAP: Dict[int, dict] = {}
SEARCH_CHOICES: List[tuple] = []  # [(mal_id, title_str)]
SEARCH_STRINGS: List[str] = []
SEARCH_ENTRIES: List[tuple] = []  # [(mal_id, title_str, title_lower, score, members)]
_memory_cache_lock = threading.Lock()


def init_memory_caches():
    """Initializes in-memory rowids, search candidates, and title mapping for <1ms access."""
    with _memory_cache_lock:
        if os.path.exists(ANIME_DATA_DB_PATH):
            try:
                conn = get_db_connection(ANIME_DATA_DB_PATH)
                c = conn.cursor()
                c.execute("SELECT rowid FROM anime")
                rowids = [r[0] for r in c.fetchall()]

                c.execute(
                    "SELECT mal_id, title, title_english, title_japanese, genres, score, members, local_image_path FROM anime"
                )
                rows = c.fetchall()
                conn.close()

                tmap = {}
                choices = []
                entries = []
                seen_pairs = set()
                for mid, title, en, jp, gen, sc, mem, img in rows:
                    sc_val = float(sc) if sc else 0.0
                    mem_val = int(mem) if mem else 0
                    tmap[mid] = {
                        "title": title or "",
                        "title_english": en or "",
                        "title_japanese": jp or "",
                        "genres": gen or "",
                        "score": sc_val,
                        "members": mem_val,
                        "local_image_path": img,
                    }
                    for t_item in [title, en, jp]:
                        if t_item and (mid, t_item) not in seen_pairs:
                            seen_pairs.add((mid, t_item))
                            choices.append((mid, t_item))
                            entries.append((mid, t_item, t_item.lower(), sc_val, mem_val))

                CACHED_ROWIDS[:] = rowids
                SEARCH_TITLE_MAP.clear()
                SEARCH_TITLE_MAP.update(tmap)
                SEARCH_CHOICES[:] = choices
                SEARCH_ENTRIES[:] = entries
                SEARCH_STRINGS[:] = [c_item[1] for c_item in choices]
                print(f"[api] Pre-cached {len(CACHED_ROWIDS)} rowids and {len(SEARCH_ENTRIES)} search candidates.")
            except Exception as e:
                print(f"[api] Error pre-caching memory data: {e}")


def refresh_memory_caches(new_rows: List[dict]):
    """Thread-safe update of memory caches when new anime are upserted from AniList."""
    with _memory_cache_lock:
        if not new_rows or not os.path.exists(ANIME_DATA_DB_PATH):
            return
        try:
            conn = get_db_connection(ANIME_DATA_DB_PATH)
            c = conn.cursor()
            for item in new_rows:
                mid = item.get("mal_id")
                if not mid:
                    continue
                c.execute("SELECT rowid FROM anime WHERE mal_id = ?", (mid,))
                row = c.fetchone()
                if row and row[0] not in CACHED_ROWIDS:
                    CACHED_ROWIDS.append(row[0])

                t = item.get("title") or ""
                en = item.get("title_english") or ""
                jp = item.get("title_japanese") or ""
                sc_val = float(item.get("score") or 0.0)
                mem_val = int(item.get("members") or 0)
                SEARCH_TITLE_MAP[mid] = {
                    "title": t,
                    "title_english": en,
                    "title_japanese": jp,
                    "genres": item.get("genres") or "",
                    "score": sc_val,
                    "members": mem_val,
                    "local_image_path": item.get("local_image_path"),
                }
                for t_item in [t, en, jp]:
                    if t_item:
                        SEARCH_CHOICES.append((mid, t_item))
                        SEARCH_STRINGS.append(t_item)
                        SEARCH_ENTRIES.append((mid, t_item, t_item.lower(), sc_val, mem_val))
            conn.close()
            recommender.refresh_anime_cache(new_rows)
        except Exception as e:
            print(f"[api] Failed to refresh memory caches: {e}")


DATASET_STATUS = {
    "state": "checking",
    "progress": 0,
    "message": "Checking datasets...",
}


def check_dataset_status():
    required_files = [ANIME_DATA_DB_PATH, COVER_EMBEDDINGS_PATH, SYNOPSIS_EMBEDDINGS_PATH]
    missing = [f for f in required_files if not os.path.exists(f)]
    if missing or not os.path.exists(COVERS_DIR) or len(os.listdir(COVERS_DIR)) < 100:
        DATASET_STATUS["state"] = "missing"
        DATASET_STATUS["message"] = "Core dataset files are missing. Please download the dataset."
    else:
        DATASET_STATUS["state"] = "ready"
        DATASET_STATUS["message"] = "Ready."


check_dataset_status()


def _download_dataset_thread():
    DATASET_STATUS["state"] = "downloading"
    DATASET_STATUS["progress"] = 1
    DATASET_STATUS["message"] = "Initializing dataset download..."

    files_to_download = [
        ("1gvDU8N6zlllGrVK5xgSV22CSPeq5xeaT", ANIME_DATA_DB_PATH, "anime_data.db", 25_665_536),
        ("1E7Mw9rwelWwTLnQPWeekNHx8ppnkBpHq", COVER_EMBEDDINGS_PATH, "cover_embeddings.npy", 92_268_672),
        ("1x7yhpGhaiRlJksSmeHZ8u4DKFEGBP4oW", SYNOPSIS_EMBEDDINGS_PATH, "synopsis_embeddings.npy", 33_833_088),
    ]
    covers_zip_path = os.path.join(APP_DATA_DIR, "covers.zip")

    covers_already_extracted = os.path.exists(COVERS_DIR) and len(os.listdir(COVERS_DIR)) >= 1000
    if not covers_already_extracted:
        files_to_download.append(("13b6bWJVhjUF_ILPjRIJfpvgyjBF53o-d", covers_zip_path, "covers.zip", 2_698_322_025))

    total_expected_bytes = sum(f[3] for f in files_to_download)
    downloaded_bytes_so_far = 0
    total_files = len(files_to_download)

    try:
        for idx, (file_id, dest_path, name, expected_size) in enumerate(files_to_download):
            if os.path.exists(dest_path) and os.path.getsize(dest_path) >= int(expected_size * 0.95):
                print(f"[api] {name} already downloaded and verified ({os.path.getsize(dest_path)} bytes), skipping.")
                downloaded_bytes_so_far += expected_size
                continue

            last_progress_time = [0.0]
            prev_file_bytes = downloaded_bytes_so_far

            def make_progress_cb(
                f_name=name,
                f_idx=idx + 1,
                f_total=total_files,
                exp_size=expected_size,
                prev_bytes=prev_file_bytes,
            ):
                def on_progress(cur_bytes, cur_total):
                    now = time.time()
                    if now - last_progress_time[0] < 0.25 and cur_bytes < (cur_total or exp_size):
                        return
                    last_progress_time[0] = now
                    cur_mb = cur_bytes / (1024 * 1024)
                    tot_mb = (cur_total or exp_size) / (1024 * 1024)
                    file_pct = int((cur_bytes / (cur_total or exp_size)) * 100) if (cur_total or exp_size) > 0 else 0

                    overall_bytes = prev_bytes + cur_bytes
                    overall_pct = min(85, int((overall_bytes / max(1, total_expected_bytes)) * 85))

                    DATASET_STATUS["progress"] = max(1, overall_pct)
                    DATASET_STATUS["message"] = (
                        f"Downloading {f_name} ({f_idx}/{f_total}): {cur_mb:.1f} MB / {tot_mb:.1f} MB ({file_pct}%)"
                    )

                return on_progress

            max_retries = 5
            download_success = False
            last_err = None

            for attempt in range(max_retries):
                try:
                    if os.path.exists(dest_path) and os.path.getsize(dest_path) < int(expected_size * 0.95):
                        try:
                            os.remove(dest_path)
                        except OSError:
                            pass

                    DATASET_STATUS["message"] = f"Connecting to download {name} ({idx+1}/{total_files})..."
                    gdown.download(
                        id=file_id,
                        output=dest_path,
                        quiet=True,
                        resume=False,
                        retries=3,
                        user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
                        progress=make_progress_cb(),
                    )

                    if os.path.exists(dest_path) and os.path.getsize(dest_path) >= int(expected_size * 0.90):
                        download_success = True
                        downloaded_bytes_so_far += os.path.getsize(dest_path)
                        break
                    else:
                        actual_sz = os.path.getsize(dest_path) if os.path.exists(dest_path) else 0
                        raise RuntimeError(
                            f"Downloaded file {name} is smaller than expected ({actual_sz} vs {expected_size})"
                        )
                except Exception as err:
                    last_err = err
                    print(f"[api] gdown attempt {attempt+1}/{max_retries} failed for {name}: {err}")
                    DATASET_STATUS["message"] = f"Retrying {name} (attempt {attempt+2}/{max_retries})..."
                    time.sleep(2 * (attempt + 1))

            if not download_success:
                raise RuntimeError(f"File {name} download failed after {max_retries} attempts: {last_err}")

        if os.path.exists(covers_zip_path):
            DATASET_STATUS["message"] = "Extracting covers.zip (this may take 1-2 minutes)..."
            DATASET_STATUS["progress"] = 85

            with zipfile.ZipFile(covers_zip_path, "r") as zip_ref:
                file_list = [m for m in zip_ref.namelist() if not m.endswith("/")]
                total_entries = len(file_list)
                for i, member in enumerate(file_list):
                    zip_ref.extract(member, APP_DATA_DIR)
                    if i % 1000 == 0:
                        extract_pct = 85 + int((i / max(1, total_entries)) * 12)
                        DATASET_STATUS["progress"] = extract_pct
                        DATASET_STATUS["message"] = f"Extracting covers: {i}/{total_entries} files ({extract_pct}%)..."

            try:
                os.remove(covers_zip_path)
            except OSError:
                pass

        DATASET_STATUS["message"] = "Initializing database and search indexes..."
        DATASET_STATUS["progress"] = 98

        init_db()
        init_memory_caches()

        DATASET_STATUS["state"] = "ready"
        DATASET_STATUS["progress"] = 100
        DATASET_STATUS["message"] = "Dataset successfully installed and verified!"
    except Exception as e:
        DATASET_STATUS["state"] = "error"
        DATASET_STATUS["message"] = f"Download failed: {e}"


def init_db():
    """Initializes WAL mode, composite indexes, and tables across both databases."""
    init_wal_mode()

    with get_db_connection(USER_LIBRARY_DB_PATH) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS user_library (
                mal_id INTEGER PRIMARY KEY,
                status TEXT DEFAULT 'Watching',
                episodes_watched INTEGER DEFAULT 0,
                score REAL DEFAULT 0,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        try:
            conn.execute("ALTER TABLE user_library ADD COLUMN anime_title TEXT DEFAULT ''")
        except sqlite3.OperationalError:
            pass
        try:
            conn.execute("ALTER TABLE user_library ADD COLUMN notes TEXT DEFAULT ''")
        except sqlite3.OperationalError:
            pass
        for col, col_def in [
            ("is_favorite", "INTEGER DEFAULT 0"),
            ("rewatch_count", "INTEGER DEFAULT 0"),
            ("started_at", "TEXT"),
            ("completed_at", "TEXT"),
        ]:
            try:
                conn.execute(f"ALTER TABLE user_library ADD COLUMN {col} {col_def}")
            except sqlite3.OperationalError:
                pass

        conn.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_user_lib_mal_id ON user_library(mal_id);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_user_lib_status ON user_library(status);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_user_lib_updated ON user_library(updated_at DESC);")

        conn.execute("""
            CREATE TABLE IF NOT EXISTS notifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                mal_id INTEGER,
                title TEXT,
                episode INTEGER,
                message TEXT,
                is_read INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(mal_id, episode)
            )
        """)
        conn.execute("CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at DESC);")

        conn.execute("""
            CREATE TABLE IF NOT EXISTS app_settings (
                key TEXT PRIMARY KEY,
                value TEXT,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        conn.commit()

    if os.path.exists(ANIME_DATA_DB_PATH):
        try:
            with get_db_connection(ANIME_DATA_DB_PATH) as conn:
                conn.execute("CREATE INDEX IF NOT EXISTS idx_anime_year_members ON anime(year, members DESC);")
                conn.execute("CREATE INDEX IF NOT EXISTS idx_anime_score_members ON anime(score DESC, members DESC);")
                conn.execute("CREATE INDEX IF NOT EXISTS idx_anime_status ON anime(status);")
                conn.execute("CREATE INDEX IF NOT EXISTS idx_anime_anilist_id ON anime(anilist_id);")
                conn.execute("CREATE INDEX IF NOT EXISTS idx_anime_title_search ON anime(title_english, title);")
                conn.commit()
        except Exception as e:
            print(f"[api] Error creating anime_data indexes: {e}")


async def notification_worker():
    while True:
        try:
            with get_db_connection(USER_LIBRARY_DB_PATH, row_factory=sqlite3.Row) as conn:
                watching = conn.execute(
                    "SELECT mal_id, episodes_watched FROM user_library WHERE status = 'Watching'"
                ).fetchall()

            if watching:
                mal_ids = [row["mal_id"] for row in watching]
                watched_map = {row["mal_id"]: row["episodes_watched"] for row in watching}

                query = """
                query ($in: [Int]) {
                  Page(page: 1, perPage: 50) {
                    media(idMal_in: $in, type: ANIME, status: RELEASING) {
                      idMal
                      title { romaji english }
                      nextAiringEpisode {
                        episode
                      }
                      episodes
                    }
                  }
                }
                """
                async with httpx.AsyncClient(timeout=15.0) as client:
                    resp = await client.post(
                        "https://graphql.anilist.co", json={"query": query, "variables": {"in": mal_ids}}
                    )
                    if resp.status_code == 200:
                        media_list = resp.json().get("data", {}).get("Page", {}).get("media", [])
                        with get_db_connection(USER_LIBRARY_DB_PATH) as conn:
                            for media in media_list:
                                mal_id = media.get("idMal")
                                title = media.get("title", {}).get("english") or media.get("title", {}).get("romaji")
                                next_airing = media.get("nextAiringEpisode")
                                episodes = media.get("episodes")

                                current_ep = None
                                if next_airing:
                                    current_ep = next_airing.get("episode") - 1
                                elif episodes:
                                    current_ep = episodes

                                if current_ep and current_ep > 0 and current_ep > watched_map.get(mal_id, 0):
                                    try:
                                        msg = f"Episode {current_ep} of {title} is now available!"
                                        conn.execute(
                                            "INSERT INTO notifications (mal_id, title, episode, message) VALUES (?, ?, ?, ?)",
                                            (mal_id, title, current_ep, msg),
                                        )
                                        conn.commit()
                                    except sqlite3.IntegrityError:
                                        pass
        except Exception as e:
            print(f"Notification worker error: {e}")

        await asyncio.sleep(600)


# ── Autonomous OTA Seasonal & Delta Catalog Sync Engine ────────────────────────
OTA_SYNC_STATE: Dict[str, Any] = {
    "status": "idle",
    "message": "OTA catalog up to date",
    "last_sync": None,
    "synced_count": 0,
    "embedded_count": 0,
    "error": None,
}

if os.path.exists(OTA_SYNC_STATE_PATH):
    try:
        with open(OTA_SYNC_STATE_PATH, "r") as f:
            _loaded_state = json.load(f)
            if isinstance(_loaded_state, dict):
                OTA_SYNC_STATE.update(_loaded_state)
                if OTA_SYNC_STATE.get("status") == "running":
                    OTA_SYNC_STATE["status"] = "idle"
                    OTA_SYNC_STATE["message"] = "Previous sync interrupted. Ready to sync."
    except Exception as e:
        print(f"[api] Warning: could not load OTA sync state: {e}")


def save_ota_sync_state():
    try:
        tmp_path = OTA_SYNC_STATE_PATH + ".tmp"
        with open(tmp_path, "w") as f:
            json.dump(OTA_SYNC_STATE, f, indent=2)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_path, OTA_SYNC_STATE_PATH)
    except Exception as e:
        print(f"[api] Warning: could not save OTA sync state: {e}")


async def update_anicli_script() -> bool:
    """
    Ensures DATA_DIR/bin/ani-cli matches the bundled patched script.
    """
    bundled = get_resource_path(os.path.join("ani-cli-master", "ani-cli"))
    if not os.path.exists(bundled):
        print("[api] Bundled ani-cli not found.")
        return False

    try:
        if not os.path.exists(ANI_CLI_BIN_PATH) or not filecmp.cmp(bundled, ANI_CLI_BIN_PATH, shallow=False):
            shutil.copy2(bundled, ANI_CLI_BIN_PATH)
            if not IS_WINDOWS:
                os.chmod(ANI_CLI_BIN_PATH, 0o755)
            print("[api] Restored patched ani-cli to DATA_DIR/bin/ani-cli.")
        else:
            print("[api] ani-cli is in sync with bundled patched script.")
        return True
    except Exception as e:
        print(f"[api] Failed to sync patched ani-cli: {e}")
        return False


_ota_sync_lock = asyncio.Lock()


async def run_ota_sync():
    if _ota_sync_lock.locked():
        return {"status": "already_running", "message": "OTA sync is already running"}

    async with _ota_sync_lock:
        OTA_SYNC_STATE["status"] = "running"
        OTA_SYNC_STATE["message"] = "Fetching seasonal & trending catalog updates from AniList..."
        OTA_SYNC_STATE["error"] = None
        save_ota_sync_state()

        try:
            await update_anicli_script()
        except Exception as anicli_err:
            print(f"[api] ani-cli self-healing check error: {anicli_err}")

        try:
            query = """
            query ($page: Int, $status_in: [MediaStatus], $sort: [MediaSort], $isAdult: Boolean) {
              Page(page: $page, perPage: 50) {
                media(type: ANIME, status_in: $status_in, sort: $sort, isAdult: $isAdult) {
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
            specs = [
                {"status_in": ["RELEASING", "NOT_YET_RELEASED"], "sort": ["POPULARITY_DESC"]},
                {"status_in": ["RELEASING"], "sort": ["UPDATED_AT_DESC"]},
                {"status_in": ["RELEASING", "FINISHED"], "sort": ["TRENDING_DESC"]},
                {"status_in": ["RELEASING", "FINISHED", "NOT_YET_RELEASED"], "sort": ["POPULARITY_DESC"], "isAdult": True},
                {"status_in": ["RELEASING", "FINISHED"], "sort": ["UPDATED_AT_DESC"], "isAdult": True},
            ]

            raw_media = []
            async with httpx.AsyncClient(timeout=20.0) as client:
                for spec in specs:
                    try:
                        resp = await client.post(
                            "https://graphql.anilist.co",
                            json={"query": query, "variables": {"page": 1, **spec}},
                        )
                        if resp.status_code == 200:
                            items = resp.json().get("data", {}).get("Page", {}).get("media", [])
                            raw_media.extend(items)
                        await asyncio.sleep(0.2)
                    except Exception as q_err:
                        print(f"[api] AniList catalog fetch error: {q_err}")

            seen_ids = set()
            unique_media = []
            for m in raw_media:
                mid = m.get("idMal")
                if mid and mid not in seen_ids:
                    seen_ids.add(mid)
                    unique_media.append(m)

            OTA_SYNC_STATE["message"] = f"Auditing {len(unique_media)} catalog entries against local database..."
            save_ota_sync_state()

            new_anime_records = []
            updated_count = 0

            conn = get_db_connection(ANIME_DATA_DB_PATH)
            c = conn.cursor()

            for item in unique_media:
                mal_id = item["idMal"]
                anilist_id = item.get("id")
                title = item.get("title", {}).get("english") or item.get("title", {}).get("romaji") or ""
                title_english = item.get("title", {}).get("english") or ""
                title_japanese = item.get("title", {}).get("romaji") or ""
                score = (item.get("averageScore") or 0) / 10.0
                episodes = item.get("episodes")
                members = item.get("popularity") or 0
                year = item.get("seasonYear")
                genres = ", ".join(item.get("genres", []))
                status = item.get("status")
                raw_syn = item.get("description") or ""
                synopsis = raw_syn.replace("<br>", " ").replace("<i>", "").replace("</i>", "").replace("\n", " ").strip()
                cover_url = item.get("coverImage", {}).get("extraLarge") or item.get("coverImage", {}).get("large")

                c.execute("SELECT score, episodes, status, local_image_path FROM anime WHERE mal_id = ?", (mal_id,))
                row = c.fetchone()

                if row:
                    old_score, old_eps, old_status, _old_img = row
                    changed = False
                    if (
                        (score and abs(score - (old_score or 0)) > 0.05)
                        or (episodes and episodes != old_eps)
                        or (status and status != old_status)
                    ):
                        changed = True

                    if changed:
                        c.execute(
                            """
                            UPDATE anime SET 
                                score = CASE WHEN ? > 0 THEN ? ELSE score END,
                                episodes = CASE WHEN ? IS NOT NULL THEN ? ELSE episodes END,
                                status = CASE WHEN ? IS NOT NULL THEN ? ELSE status END,
                                members = CASE WHEN ? > 0 THEN ? ELSE members END
                            WHERE mal_id = ?
                        """,
                            (score, score, episodes, episodes, status, status, members, members, mal_id),
                        )
                        updated_count += 1
                else:
                    local_img_path = os.path.join(COVERS_DIR, f"{mal_id}.jpg")
                    c.execute(
                        """
                        INSERT INTO anime (
                            mal_id, anilist_id, title, title_english, title_japanese, score, episodes,
                            members, synopsis, year, genres, image_url, local_image_path, status, data_source
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'anilist_ota')
                    """,
                        (
                            mal_id,
                            anilist_id,
                            title,
                            title_english,
                            title_japanese,
                            score,
                            episodes,
                            members,
                            synopsis,
                            year,
                            genres,
                            cover_url,
                            local_img_path,
                            status,
                        ),
                    )
                    new_anime_records.append(
                        {
                            "mal_id": mal_id,
                            "anilist_id": anilist_id,
                            "title": title,
                            "title_english": title_english,
                            "title_japanese": title_japanese,
                            "score": score,
                            "episodes": episodes,
                            "members": members,
                            "year": year,
                            "genres": genres,
                            "synopsis": synopsis,
                            "cover_url": cover_url,
                            "local_image_path": local_img_path,
                        }
                    )

            conn.commit()
            conn.close()

            if new_anime_records:
                OTA_SYNC_STATE["message"] = f"Downloading {len(new_anime_records)} new cover images..."
                save_ota_sync_state()

                async with httpx.AsyncClient(timeout=10.0) as img_client:
                    for rec in new_anime_records:
                        curl = rec.get("cover_url")
                        lpath = rec["local_image_path"]
                        if curl and not os.path.exists(lpath):
                            try:
                                r = await img_client.get(curl)
                                if r.status_code == 200:
                                    with open(lpath, "wb") as f:
                                        f.write(r.content)
                            except Exception as dl_err:
                                print(f"[api] Error downloading cover for {rec['mal_id']}: {dl_err}")
                            await asyncio.sleep(0.05)

                refresh_memory_caches(new_anime_records)

            OTA_SYNC_STATE["message"] = "Reconciling multimodal embeddings..."
            save_ota_sync_state()

            embedded_count = await run_in_threadpool(
                recommender.compute_and_append_embeddings,
                new_anime_records if new_anime_records else None,
            )
            if not new_anime_records:
                embedded_diff = await run_in_threadpool(recommender.compute_and_append_embeddings, None)
                embedded_count += embedded_diff

            now_iso = time.strftime("%Y-%m-%d %H:%M:%S")
            OTA_SYNC_STATE["status"] = "idle"
            OTA_SYNC_STATE["message"] = (
                f"Sync complete. {len(new_anime_records)} new anime, {updated_count} updated, {embedded_count} embedded."
            )
            OTA_SYNC_STATE["last_sync"] = now_iso
            OTA_SYNC_STATE["synced_count"] = len(new_anime_records) + updated_count
            OTA_SYNC_STATE["embedded_count"] = embedded_count
            OTA_SYNC_STATE["error"] = None
            save_ota_sync_state()
            print(f"[api] OTA Sync complete: {OTA_SYNC_STATE['message']}")
            return {"status": "success", "message": OTA_SYNC_STATE["message"]}

        except Exception as e:
            traceback.print_exc()
            OTA_SYNC_STATE["status"] = "error"
            OTA_SYNC_STATE["message"] = f"OTA sync failed: {e}"
            OTA_SYNC_STATE["error"] = str(e)
            save_ota_sync_state()
            return {"status": "error", "message": str(e)}


async def ota_catalog_sync_worker():
    """Runs automatically 10s after startup (once dataset is ready) and every 6h thereafter."""
    await asyncio.sleep(10)
    while True:
        try:
            if DATASET_STATUS.get("state") == "ready":
                await run_ota_sync()
                await asyncio.sleep(6 * 3600)
            else:
                await asyncio.sleep(30)
        except asyncio.CancelledError:
            break
        except Exception as e:
            print(f"[api] OTA worker error: {e}")
            await asyncio.sleep(300)


PLAYBACK_SESSION = {
    "pgid": None,
    "task": None,
    "status": "idle",
    "title": None,
    "episode": None,
    "percent": 0.0,
    "message": "",
}

