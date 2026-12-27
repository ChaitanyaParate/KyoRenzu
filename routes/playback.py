import os
import sys
import re
import time
import json
import signal
import shutil
import asyncio
import subprocess
import traceback
from typing import Optional

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool

from config import (
    BASE_DIR,
    DATA_DIR,
    BIN_DIR,
    ANI_CLI_BIN_PATH,
    AUTO_SELECTOR_BIN_PATH,
    ANIME_DATA_DB_PATH,
    USER_LIBRARY_DB_PATH,
    MPV_SOCKET_PATH,
    IS_WINDOWS,
    get_resource_path,
    get_db_connection,
)
import recommender
from backend_state import (
    PLAYBACK_SESSION,
    register_subprocess_pgid,
    unregister_subprocess_pgid,
)

router = APIRouter()


def resolve_windows_bash() -> str:
    """Finds bundled portable bash, Git for Windows bash.exe, or returns ''."""
    candidates = [
        os.path.join(BIN_DIR, "bash.exe"),
        os.path.join(BIN_DIR, "sh", "bash.exe"),
        get_resource_path(os.path.join("bin", "sh", "bash.exe")),
        get_resource_path(os.path.join("bin", "bash.exe")),
        os.path.join(BASE_DIR, "bin", "sh", "bash.exe"),
        os.path.join(BASE_DIR, "bin", "bash.exe"),
        r"C:\Program Files\Git\bin\bash.exe",
        r"C:\Program Files\Git\usr\bin\bash.exe",
        r"C:\Program Files (x86)\Git\bin\bash.exe",
        r"C:\Program Files (x86)\Git\usr\bin\bash.exe",
        os.path.expandvars(r"%LOCALAPPDATA%\Programs\Git\bin\bash.exe"),
        os.path.expandvars(r"%LOCALAPPDATA%\Programs\Git\usr\bin\bash.exe"),
    ]
    for c in candidates:
        if c and os.path.isfile(c):
            return c
    found = shutil.which("bash")
    if found and "system32" not in found.lower() and "syswow64" not in found.lower():
        return found
    return ""


def resolve_windows_git_usr_bin() -> Optional[str]:
    """Finds bundled portable sh directory or Git for Windows usr\\bin directory containing GNU sed, grep, awk, curl."""
    candidates = [
        os.path.join(BIN_DIR, "sh"),
        BIN_DIR,
        get_resource_path(os.path.join("bin", "sh")),
        get_resource_path("bin"),
        os.path.join(BASE_DIR, "bin", "sh"),
        os.path.join(BASE_DIR, "bin"),
        r"C:\Program Files\Git\usr\bin",
        r"C:\Program Files (x86)\Git\usr\bin",
        os.path.expandvars(r"%LOCALAPPDATA%\Programs\Git\usr\bin"),
    ]
    for c in candidates:
        if c and os.path.isdir(c):
            return c
    bash_path = resolve_windows_bash()
    if bash_path:
        git_root = os.path.dirname(os.path.dirname(bash_path))
        usr_bin = os.path.join(git_root, "usr", "bin")
        if os.path.isdir(usr_bin):
            return usr_bin
    return None


def _scrobble_episode(target_mal_id: int, target_episode: int, percent: float):
    """Idempotently records episode progress >=85% into user_library.db."""
    anime_db = recommender._load_anime_db()
    info = anime_db.get(target_mal_id, {})
    total_eps = info.get("episodes") or 0
    clamped_ep = min(target_episode, total_eps) if total_eps > 0 else target_episode
    now_iso = time.strftime("%Y-%m-%d %H:%M:%S")

    with get_db_connection(USER_LIBRARY_DB_PATH) as uconn:
        cur = uconn.execute(
            """
            SELECT episodes_watched, status, started_at, completed_at
            FROM user_library WHERE mal_id = ?
        """,
            (target_mal_id,),
        ).fetchone()
        if cur:
            curr_eps, curr_status, started_at, completed_at = cur
            new_eps = max(curr_eps, clamped_ep)
            new_status = curr_status
            new_started = started_at or now_iso
            new_completed = completed_at

            if total_eps > 0 and new_eps >= total_eps:
                new_eps = total_eps
                new_status = "Completed"
                if not new_completed:
                    new_completed = now_iso
            elif curr_status == "Plan to Watch":
                new_status = "Watching"

            uconn.execute(
                """
                UPDATE user_library
                SET episodes_watched = ?, status = ?, started_at = ?, completed_at = ?, updated_at = CURRENT_TIMESTAMP
                WHERE mal_id = ?
            """,
                (new_eps, new_status, new_started, new_completed, target_mal_id),
            )
        else:
            is_completed = total_eps > 0 and clamped_ep >= total_eps
            new_status = "Completed" if is_completed else "Watching"
            started_at = now_iso
            completed_at = now_iso if is_completed else None
            uconn.execute(
                """
                INSERT INTO user_library (mal_id, status, episodes_watched, score, started_at, completed_at)
                VALUES (?, ?, ?, 0, ?, ?)
            """,
                (target_mal_id, new_status, clamped_ep, started_at, completed_at),
            )
        uconn.commit()
    print(f"[mpv_progress_listener] Scrobbled ep {target_episode} for mal_id={target_mal_id} (progress={percent:.1f}%)")


class WindowsNamedPipeClient:
    """Threadpool client for MPV Named Pipe IPC (\\\\.\\pipe\\kyorenzu-mpv) on Windows."""

    def __init__(self, pipe_path: str):
        self.pipe_path = pipe_path
        self.pipe = None

    def connect(self) -> bool:
        if self.pipe:
            try:
                self.pipe.close()
            except Exception:
                pass
            self.pipe = None
        try:
            self.pipe = open(self.pipe_path, "r+b", buffering=0)
            return True
        except Exception:
            self.pipe = None
            return False

    def query_percent(self) -> Optional[float]:
        if not self.pipe and not self.connect():
            return None
        try:
            self.pipe.write(b'{"command": ["get_property", "percent-pos"]}\n')
            self.pipe.flush()
            line = self.pipe.readline()
            if not line:
                return None
            resp = json.loads(line.decode("utf-8", errors="replace"))
            val = resp.get("data")
            if isinstance(val, (int, float)):
                return float(val)
            return -1.0
        except Exception:
            try:
                if self.connect():
                    self.pipe.write(b'{"command": ["get_property", "percent-pos"]}\n')
                    self.pipe.flush()
                    line = self.pipe.readline()
                    if line:
                        resp = json.loads(line.decode("utf-8", errors="replace"))
                        val = resp.get("data")
                        if isinstance(val, (int, float)):
                            return float(val)
                        return -1.0
            except Exception:
                pass
            return None

    def close(self):
        if self.pipe:
            try:
                self.pipe.close()
            except Exception:
                pass
            self.pipe = None


async def mpv_progress_listener(sock_path: str, target_mal_id: Optional[int], target_episode: int):
    has_scrobbled = False

    if IS_WINDOWS:
        client = WindowsNamedPipeClient(sock_path)
        connected = False
        for _ in range(60):
            connected = await run_in_threadpool(client.connect)
            if connected:
                break
            await asyncio.sleep(0.5)

        if not connected:
            print("[mpv_progress_listener] Could not connect to MPV Named Pipe")
            return

        PLAYBACK_SESSION["status"] = "playing"
        print(f"[mpv_progress_listener] Connected to MPV Named Pipe at {sock_path}")
        consecutive_failures = 0
        try:
            while True:
                pct = await run_in_threadpool(client.query_percent)
                if pct is None:
                    consecutive_failures += 1
                    if consecutive_failures >= 3:
                        break
                else:
                    consecutive_failures = 0
                    if pct >= 0:
                        PLAYBACK_SESSION["percent"] = pct
                        if pct >= 85.0 and not has_scrobbled and target_mal_id:
                            has_scrobbled = True
                            _scrobble_episode(target_mal_id, target_episode, pct)
                await asyncio.sleep(2.0)
        except asyncio.CancelledError:
            pass
        except Exception as e:
            print(f"[mpv_progress_listener] Named pipe error: {e}")
        finally:
            await run_in_threadpool(client.close)
            PLAYBACK_SESSION["status"] = "idle"
            PLAYBACK_SESSION["percent"] = 0.0
        return

    reader = None
    writer = None
    for _ in range(60):
        if os.path.exists(sock_path):
            try:
                reader, writer = await asyncio.open_unix_connection(sock_path)
                break
            except Exception:
                pass
        await asyncio.sleep(0.5)

    if not reader or not writer:
        print("[mpv_progress_listener] Could not connect to MPV IPC socket")
        return

    PLAYBACK_SESSION["status"] = "playing"
    print(f"[mpv_progress_listener] Connected to MPV IPC socket at {sock_path}")
    try:
        while True:
            cmd_payload = json.dumps({"command": ["get_property", "percent-pos"]}) + "\n"
            writer.write(cmd_payload.encode("utf-8"))
            await writer.drain()

            line = await asyncio.wait_for(reader.readline(), timeout=5.0)
            if not line:
                break
            try:
                resp = json.loads(line.decode("utf-8"))
                percent = resp.get("data")
                if isinstance(percent, (int, float)):
                    PLAYBACK_SESSION["percent"] = float(percent)
                    if percent >= 85.0 and not has_scrobbled and target_mal_id:
                        has_scrobbled = True
                        _scrobble_episode(target_mal_id, target_episode, float(percent))
            except Exception:
                pass
            await asyncio.sleep(2.0)
    except asyncio.CancelledError:
        pass
    except Exception as e:
        print(f"[mpv_progress_listener] Socket disconnected or error: {e}")
    finally:
        if writer:
            try:
                writer.close()
                await writer.wait_closed()
            except Exception:
                pass
        PLAYBACK_SESSION["status"] = "idle"
        PLAYBACK_SESSION["percent"] = 0.0


def strip_ansi(text: str) -> str:
    if not text:
        return ""
    text = re.sub(r"\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)", "", text)
    text = re.sub(r"\x1b\[[0-9:;<=>?]*[ -/]*[@-~]", "", text)
    text = re.sub(r"\x1b[0-9A-Za-z#%()=<>?@]", "", text)
    text = re.sub(r"\[[0-9;]*[a-zA-Z]", "", text)
    text = re.sub(r"[\x00-\x08\x0b-\x1f\x7f]", "", text)
    return text.strip()


def clean_ani_cli_error(raw_err: str) -> str:
    cleaned = strip_ansi(raw_err)
    cleaned = re.sub(r"(?i)\S*bash(\.exe)?: warning: could not find /tmp, please create!?", "", cleaned).strip()
    cleaned = re.sub(r"(?i)checking dependencies\.{0,3}", "", cleaned).strip()
    cleaned = re.sub(r"^\s*\d+\s*", "", cleaned).strip()
    lower = cleaned.lower()
    if "no sources found for dub" in lower:
        return "No English dub sources found for this episode."
    if "no sources found" in lower or "no valid sources" in lower:
        return "No stream sources found for this episode."
    if "episode not released" in lower:
        return "This episode has not been released yet."
    if "invalid episode" in lower or "out of range" in lower:
        return "Requested episode is out of range or invalid."
    if "no results found" in lower:
        return "Could not find this anime on the streaming provider."
    if "invalid anime selection" in lower:
        return "Could not match this anime title on the streaming provider."
    if "blocked by cloudflare" in lower:
        return "The streaming provider is temporarily blocking requests (Cloudflare protection)."
    if "connection error" in lower or "request failed" in lower:
        return "Network connection error while connecting to streaming provider."
    if "no player found" in lower:
        return "MPV player executable was not found on your system."
    m = re.search(r"program (\S+) not found", lower)
    if m:
        return f"Required program '{m.group(1)}' was not found by the playback script. Restart KyoRenzu to restore the bundled ani-cli runtime."
    if "wsl" in lower or "windows subsystem for linux" in lower or "inux must be updated" in lower:
        return "Playback requires Git for Windows or bundled POSIX runtime. Please install Git for Windows (https://git-scm.com/download/win) or use the portable KyoRenzu release."
    if cleaned:
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        if len(cleaned) > 160:
            cleaned = cleaned[-160:]
        return f"Playback error: {cleaned}"
    return "Playback failed. No stream source was returned by the provider."


@router.get("/api/play/status")
async def get_play_status():
    return {
        "status": PLAYBACK_SESSION["status"],
        "title": PLAYBACK_SESSION["title"],
        "episode": PLAYBACK_SESSION["episode"],
        "percent": PLAYBACK_SESSION["percent"],
        "message": PLAYBACK_SESSION["message"],
    }


@router.get("/api/play")
async def play_episode(
    title: str,
    episode: int,
    alt_title: Optional[str] = None,
    dub: bool = False,
    quality: str = "best",
    provider: str = "anidb",
    mal_id: Optional[int] = None,
):
    try:
        if provider == "anikoto":
            raise HTTPException(status_code=501, detail="Anikoto scraper is under construction. Please use Anidb.")

        if not mal_id:
            try:
                with get_db_connection(ANIME_DATA_DB_PATH) as conn:
                    c = conn.cursor()
                    c.execute(
                        "SELECT mal_id FROM anime WHERE title_english = ? OR title = ? COLLATE NOCASE LIMIT 1",
                        (title, title),
                    )
                    row = c.fetchone()
                    if not row and alt_title:
                        c.execute(
                            "SELECT mal_id FROM anime WHERE title_english = ? OR title = ? COLLATE NOCASE LIMIT 1",
                            (alt_title, alt_title),
                        )
                        row = c.fetchone()
                    if row:
                        mal_id = row[0]
            except Exception:
                pass

        if mal_id:
            try:
                anime_db = recommender._load_anime_db()
                info = anime_db.get(mal_id, {})
                total_eps = info.get("episodes") or 0
                if total_eps > 0 and episode > total_eps:
                    print(f"[/api/play] Clamping requested episode {episode} -> {total_eps} (max episodes) for {title}")
                    episode = total_eps
            except Exception:
                pass

        bundled_ani_cli = get_resource_path(os.path.join("ani-cli-master", "ani-cli"))
        ani_cli_path = ANI_CLI_BIN_PATH if os.path.exists(ANI_CLI_BIN_PATH) else bundled_ani_cli
        if ani_cli_path == ANI_CLI_BIN_PATH and os.path.exists(bundled_ani_cli):
            try:
                with open(ANI_CLI_BIN_PATH, "r", encoding="utf-8", errors="ignore") as f:
                    if "TARGET_ANIME_TITLE" not in f.read():
                        shutil.copy2(bundled_ani_cli, ANI_CLI_BIN_PATH)
                        if not IS_WINDOWS:
                            os.chmod(ANI_CLI_BIN_PATH, 0o755)
            except Exception:
                ani_cli_path = bundled_ani_cli
        if not IS_WINDOWS and os.path.exists(ani_cli_path) and not os.access(ani_cli_path, os.X_OK):
            try:
                os.chmod(ani_cli_path, 0o755)
            except Exception:
                pass

        env = os.environ.copy()
        if IS_WINDOWS:
            sh_dirs = [
                os.path.join(BIN_DIR, "sh"),
                BIN_DIR,
                get_resource_path(os.path.join("bin", "sh")),
                get_resource_path("bin"),
                os.path.join(BASE_DIR, "bin", "sh"),
                os.path.join(BASE_DIR, "bin"),
            ]
            usr_bin = resolve_windows_git_usr_bin()
            if usr_bin and usr_bin not in sh_dirs:
                sh_dirs.append(usr_bin)
            bash_bin = resolve_windows_bash()
            if bash_bin and os.path.isfile(bash_bin):
                b_dir = os.path.dirname(bash_bin)
                if b_dir not in sh_dirs:
                    sh_dirs.insert(0, b_dir)
                try:
                    os.makedirs(os.path.join(os.path.dirname(b_dir), "tmp"), exist_ok=True)
                    if os.path.abspath(b_dir).lower().startswith(os.path.abspath(DATA_DIR).lower()):
                        os.makedirs(os.path.join(os.path.dirname(os.path.dirname(b_dir)), "tmp"), exist_ok=True)
                except Exception:
                    pass
            existing_sh = [d for d in sh_dirs if os.path.isdir(d)]
            env["PATH"] = ";".join(existing_sh) + ";" + env.get("PATH", "")
            env["ANI_CLI_PLAYER"] = "mpv.exe"
        else:
            env["PATH"] = f"{BIN_DIR}:{os.path.expanduser('~')}/.local/bin:" + env.get("PATH", "")

        # Upstream-compatible menu wrapper: dep_ch "$menu_program" resolves kyorenzu-menu natively
        env["ANI_CLI_MENU"] = "kyorenzu-menu"
        env["ANI_CLI_MENU_FLAGS"] = ""
        env["TARGET_ANIME_TITLE"] = title
        env["TARGET_EPISODE"] = str(episode)
        env["KYORENZU_AUTO_SELECTOR"] = AUTO_SELECTOR_BIN_PATH
        if getattr(sys, "frozen", False):
            env["KYORENZU_BACKEND_EXE"] = sys.executable
        else:
            env["KYORENZU_PYTHON_EXE"] = sys.executable

        env["ANI_CLI_PLAYER_FLAGS"] = f"--input-ipc-server={MPV_SOCKET_PATH}"

        async def _run_playback_attempt(use_dub: bool):
            if PLAYBACK_SESSION["pgid"] is not None:
                old_pgid = PLAYBACK_SESSION["pgid"]
                if IS_WINDOWS:
                    try:
                        subprocess.run(
                            ["taskkill", "/F", "/T", "/PID", str(old_pgid)],
                            stdout=subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL,
                        )
                    except Exception:
                        pass
                else:
                    try:
                        os.killpg(old_pgid, signal.SIGTERM)
                    except (ProcessLookupError, OSError):
                        pass
                unregister_subprocess_pgid(old_pgid)
                PLAYBACK_SESSION["pgid"] = None

            if PLAYBACK_SESSION["task"] and not PLAYBACK_SESSION["task"].done():
                PLAYBACK_SESSION["task"].cancel()
                PLAYBACK_SESSION["task"] = None

            if not IS_WINDOWS and os.path.exists(MPV_SOCKET_PATH):
                try:
                    os.unlink(MPV_SOCKET_PATH)
                except OSError:
                    pass

            if IS_WINDOWS:
                bash_path = resolve_windows_bash()
                if not bash_path:
                    raise HTTPException(
                        status_code=500,
                        detail="POSIX shell runtime (bash.exe) was not found. Please install Git for Windows (https://git-scm.com/download/win) or run with the portable KyoRenzu release.",
                    )
                cwd_dir = os.path.dirname(ani_cli_path)
                script_arg = os.path.basename(ani_cli_path)
                cmd = [bash_path, script_arg, title, "-q", quality, "-e", str(episode), "--exit-after-play"]
            else:
                cwd_dir = None
                cmd = [ani_cli_path, title, "-q", quality, "-e", str(episode), "--exit-after-play"]
            if use_dub:
                cmd.append("--dub")

            PLAYBACK_SESSION["status"] = "searching"
            PLAYBACK_SESSION["title"] = title
            PLAYBACK_SESSION["episode"] = episode
            PLAYBACK_SESSION["percent"] = 0.0
            PLAYBACK_SESSION["message"] = (
                f"Searching provider for {title} Ep {episode} (Dub)..."
                if use_dub
                else f"Searching provider for {title} Ep {episode} (Sub)..."
            )

            if IS_WINDOWS:
                proc = await asyncio.create_subprocess_exec(
                    *cmd,
                    cwd=cwd_dir,
                    env=env,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.STDOUT,
                    creationflags=subprocess.CREATE_NEW_PROCESS_GROUP,
                )
                pgid = proc.pid
            else:
                proc = await asyncio.create_subprocess_exec(
                    *cmd,
                    env=env,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.STDOUT,
                    start_new_session=True,
                )
                pgid = os.getpgid(proc.pid)

            register_subprocess_pgid(pgid)
            PLAYBACK_SESSION["pgid"] = pgid

            async def _cleanup_proc_when_done(p, p_pgid):
                await p.wait()
                unregister_subprocess_pgid(p_pgid)
                if PLAYBACK_SESSION["pgid"] == p_pgid:
                    PLAYBACK_SESSION["pgid"] = None

            asyncio.create_task(_cleanup_proc_when_done(proc, pgid))

            error_log = []
            try:
                async with asyncio.timeout(45.0):
                    while True:
                        line = await proc.stdout.readline()
                        if not line:
                            break
                        decoded_line = line.decode("utf-8", errors="replace").strip()
                        error_log.append(decoded_line)

                        if (
                            "Playing episode" in decoded_line
                            or "links fetched" in decoded_line
                            or "Downloading" in decoded_line
                        ):
                            PLAYBACK_SESSION["status"] = "launching"
                            is_fallback = dub and not use_dub
                            msg = (
                                f"Dub unavailable for this title. Playing in Sub (Ep {episode})"
                                if is_fallback
                                else f"Launching player for {title} Episode {episode}"
                            )
                            PLAYBACK_SESSION["message"] = msg
                            PLAYBACK_SESSION["task"] = asyncio.create_task(
                                mpv_progress_listener(MPV_SOCKET_PATH, mal_id, episode)
                            )
                            return {"success": True, "message": msg, "fallback_to_sub": is_fallback}
            except asyncio.TimeoutError:
                PLAYBACK_SESSION["status"] = "launching"
                is_fallback = dub and not use_dub
                msg = (
                    f"Dub unavailable for this title. Scraping in Sub took longer, launching player..."
                    if is_fallback
                    else f"Scraping is taking a while, but player will launch soon..."
                )
                PLAYBACK_SESSION["message"] = msg
                PLAYBACK_SESSION["task"] = asyncio.create_task(
                    mpv_progress_listener(MPV_SOCKET_PATH, mal_id, episode)
                )
                return {"success": True, "message": msg, "fallback_to_sub": is_fallback}

            await proc.wait()
            if proc.returncode == 0:
                PLAYBACK_SESSION["status"] = "launching"
                is_fallback = dub and not use_dub
                msg = (
                    f"Dub unavailable for this title. Playing in Sub (Ep {episode})"
                    if is_fallback
                    else f"Launching player for {title} Episode {episode}"
                )
                PLAYBACK_SESSION["message"] = msg
                PLAYBACK_SESSION["task"] = asyncio.create_task(
                    mpv_progress_listener(MPV_SOCKET_PATH, mal_id, episode)
                )
                return {"success": True, "message": msg, "fallback_to_sub": is_fallback}

            raw_err = " ".join(error_log)
            return {"success": False, "raw_error": raw_err, "returncode": proc.returncode}

        res = await _run_playback_attempt(use_dub=dub)

        if not res["success"] and dub:
            raw_err_clean = strip_ansi(res.get("raw_error", "")).lower()
            if "no sources found for dub" in raw_err_clean or "no sources found" in raw_err_clean:
                print(f"[/api/play] Dub unavailable for '{title}' Ep {episode}. Automatically falling back to Sub...")
                PLAYBACK_SESSION["message"] = f"Dub unavailable for {title}. Switching to Sub..."
                sub_res = await _run_playback_attempt(use_dub=False)
                if sub_res["success"]:
                    return {
                        "status": "playing",
                        "message": f"Dub unavailable for this title. Playing in Sub (Ep {episode})",
                        "fallback_to_sub": True,
                        "fallback_to_dub": False,
                    }
                res = sub_res
        elif not res["success"] and not dub:
            raw_err_clean = strip_ansi(res.get("raw_error", "")).lower()
            if "no sources found for sub" in raw_err_clean or "no sources found" in raw_err_clean:
                print(f"[/api/play] Sub unavailable for '{title}' Ep {episode}. Automatically falling back to Dub...")
                PLAYBACK_SESSION["message"] = f"Sub unavailable for {title}. Switching to Dub..."
                dub_res = await _run_playback_attempt(use_dub=True)
                if dub_res["success"]:
                    return {
                        "status": "playing",
                        "message": f"Sub unavailable for this title. Playing in Dub (Ep {episode})",
                        "fallback_to_sub": False,
                        "fallback_to_dub": True,
                    }
                res = dub_res

        if not res["success"]:
            clean_err = clean_ani_cli_error(res.get("raw_error", ""))
            PLAYBACK_SESSION["status"] = "error"
            PLAYBACK_SESSION["message"] = clean_err
            status_code = 404 if "Could not find" in clean_err or "out of range" in clean_err else 500
            raise HTTPException(status_code=status_code, detail=clean_err)

        return {
            "status": "playing",
            "message": res["message"],
            "fallback_to_sub": res.get("fallback_to_sub", False),
        }
    except HTTPException:
        raise
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

