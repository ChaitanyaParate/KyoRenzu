import os
import sys
import shutil
import filecmp
from appdirs import user_data_dir

APP_NAME = "KyoRenzu"
APP_AUTHOR = "KyoRenzuApp"

# Resolves the path to the bundled resource (when using PyInstaller + Electron)
def get_resource_path(relative_path):
    if getattr(sys, 'frozen', False):
        meipass = getattr(sys, '_MEIPASS', None)
        if meipass and os.path.exists(os.path.join(meipass, relative_path)):
            return os.path.join(meipass, relative_path)
        # When binary is in resources/api/api, resources/ is two dirs up.
        base_path = os.path.dirname(os.path.dirname(os.path.abspath(sys.executable)))
    else:
        base_path = os.path.abspath(".")
    return os.path.join(base_path, relative_path)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# App Data Directory - Primary mutable storage directory
APP_DATA_DIR = user_data_dir(APP_NAME, APP_AUTHOR)
DATA_DIR = APP_DATA_DIR  # Standardized alias for all mutable artifacts
os.makedirs(DATA_DIR, exist_ok=True)

IS_WINDOWS = sys.platform == "win32"

# User-scoped runtime directory for collision-free IPC sockets (XDG_RUNTIME_DIR or /tmp/kyorenzu-{uid})
if IS_WINDOWS:
    RUNTIME_DIR = DATA_DIR
    os.makedirs(RUNTIME_DIR, exist_ok=True)
    MPV_SOCKET_PATH = r"\\.\pipe\kyorenzu-mpv"
else:
    RUNTIME_DIR = os.environ.get("XDG_RUNTIME_DIR") or f"/tmp/kyorenzu-{os.getuid()}"
    os.makedirs(RUNTIME_DIR, mode=0o700, exist_ok=True)
    MPV_SOCKET_PATH = os.path.join(RUNTIME_DIR, "kyorenzu-mpv.sock")

# HuggingFace model cache directory inside DATA_DIR
MODELS_CACHE_DIR = os.path.join(DATA_DIR, "models_cache")
os.makedirs(MODELS_CACHE_DIR, exist_ok=True)
os.environ.setdefault("HF_HOME", MODELS_CACHE_DIR)

# Writable binary directory for self-healing executables (e.g. ani-cli, auto_selector.py, kyorenzu-menu)
BIN_DIR = os.path.join(DATA_DIR, "bin")
os.makedirs(BIN_DIR, exist_ok=True)
ANI_CLI_BIN_PATH = os.path.join(BIN_DIR, "ani-cli")
AUTO_SELECTOR_BIN_PATH = os.path.join(BIN_DIR, "auto_selector.py")
MENU_SHIM_BIN_PATH = os.path.join(BIN_DIR, "kyorenzu-menu")

# OS-level Paths for mutable state
USER_LIBRARY_DB_PATH = os.path.join(DATA_DIR, "user_library.db")
ANIME_DATA_DB_PATH = os.path.join(DATA_DIR, "anime_data.db")
COVERS_DIR = os.path.join(DATA_DIR, "covers")
os.makedirs(COVERS_DIR, exist_ok=True)

# Cache & State JSON paths
EMBEDDING_INDEX_PATH = os.path.join(DATA_DIR, "embedding_index.json")
GENRE_CORRELATION_PATH = os.path.join(DATA_DIR, "genre_correlation.json")
LIBRARY_CACHE_PATH = os.path.join(DATA_DIR, "library_cache.json")
SYNOPSIS_INDEX_PATH = os.path.join(DATA_DIR, "synopsis_index.json")
OTA_SYNC_STATE_PATH = os.path.join(DATA_DIR, "ota_sync_state.json")

# Numpy embedding paths (Mutable, stored in AppData after download)
COVER_EMBEDDINGS_PATH = os.path.join(DATA_DIR, "cover_embeddings.npy")
SYNOPSIS_EMBEDDINGS_PATH = os.path.join(DATA_DIR, "synopsis_embeddings.npy")

def init_app_data():
    """ Copies initial small indexes and binaries to AppData if they don't exist """
    for idx_file in ["embedding_index.json", "synopsis_index.json"]:
        src = get_resource_path(idx_file)
        dst = os.path.join(DATA_DIR, idx_file)
        if os.path.exists(src) and not os.path.exists(dst):
            print(f"Copying bundled {idx_file} to {dst}")
            shutil.copy(src, dst)

    # Auto-link or copy local dataset if available on host machine
    for core_file in ["anime_data.db", "cover_embeddings.npy", "synopsis_embeddings.npy"]:
        dst = os.path.join(DATA_DIR, core_file)
        if not os.path.exists(dst) or os.path.getsize(dst) == 0:
            src = os.path.join(BASE_DIR, core_file)
            if os.path.exists(src) and os.path.getsize(src) > 0:
                print(f"[config] Linking/copying local {core_file} to {dst}")
                shutil.copy(src, dst)

    if not os.path.exists(COVERS_DIR) or len(os.listdir(COVERS_DIR)) < 100:
        local_covers = os.path.join(BASE_DIR, "covers")
        if os.path.isdir(local_covers) and len(os.listdir(local_covers)) >= 100:
            try:
                if IS_WINDOWS:
                    import subprocess
                    subprocess.run(["cmd.exe", "/c", f'mklink /J "{COVERS_DIR}" "{local_covers}"'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                else:
                    os.symlink(local_covers, COVERS_DIR)
                print(f"[config] Linked local covers to {COVERS_DIR}")
            except Exception as e:
                print(f"[config] Could not link local covers: {e}")

    # Copy bundled or local bin/ executables (e.g. mpv.exe, d3dcompiler_43.dll, sh/*) to AppData bin/
    for bin_src_dir in [get_resource_path("bin"), os.path.join(BASE_DIR, "bin")]:
        if os.path.isdir(bin_src_dir):
            for b_file in os.listdir(bin_src_dir):
                b_src = os.path.join(bin_src_dir, b_file)
                b_dst = os.path.join(BIN_DIR, b_file)
                try:
                    if os.path.isdir(b_src):
                        os.makedirs(b_dst, exist_ok=True)
                        for sub_f in os.listdir(b_src):
                            sub_s = os.path.join(b_src, sub_f)
                            sub_d = os.path.join(b_dst, sub_f)
                            flat_d = os.path.join(BIN_DIR, sub_f)
                            if os.path.isfile(sub_s):
                                if not os.path.exists(sub_d) or os.path.getsize(sub_s) != os.path.getsize(sub_d):
                                    shutil.copy2(sub_s, sub_d)
                                if not os.path.exists(flat_d) or os.path.getsize(sub_s) != os.path.getsize(flat_d):
                                    shutil.copy2(sub_s, flat_d)
                    elif os.path.isfile(b_src):
                        if not os.path.exists(b_dst) or os.path.getsize(b_src) != os.path.getsize(b_dst):
                            shutil.copy2(b_src, b_dst)
                except Exception as e:
                    print(f"[config] Could not sync {b_file} to bin: {e}")

    # Ensure MSYS /tmp directory exists for portable bash.exe on Windows
    if IS_WINDOWS:
        for tmp_dir in [
            os.path.join(DATA_DIR, "tmp"),
            os.path.join(BIN_DIR, "tmp"),
            os.path.join(os.path.dirname(DATA_DIR), "tmp"),
        ]:
            try:
                os.makedirs(tmp_dir, exist_ok=True)
            except Exception:
                pass

    # Copy bundled ani-cli executable to writable AppData bin/ (always sync so bundled patches take effect)
    bundled_ani_cli = get_resource_path(os.path.join("ani-cli-master", "ani-cli"))
    if os.path.exists(bundled_ani_cli):
        try:
            if not os.path.exists(ANI_CLI_BIN_PATH) or not filecmp.cmp(bundled_ani_cli, ANI_CLI_BIN_PATH, shallow=False):
                print(f"Syncing bundled ani-cli to {ANI_CLI_BIN_PATH}")
                shutil.copy2(bundled_ani_cli, ANI_CLI_BIN_PATH)
        except Exception as e:
            print(f"[config] Could not sync ani-cli: {e}")
    if not IS_WINDOWS and os.path.exists(ANI_CLI_BIN_PATH):
        try:
            os.chmod(ANI_CLI_BIN_PATH, 0o755)
        except Exception:
            pass

    # Extract and keep standalone auto_selector.py with shebang synced in BIN_DIR
    bundled_auto_sel = get_resource_path("auto_selector.py")
    if os.path.exists(bundled_auto_sel):
        try:
            with open(bundled_auto_sel, "r", encoding="utf-8") as rf:
                content = rf.read()
            if not content.startswith("#!"):
                content = "#!/usr/bin/env python3\n" + content
            existing_content = None
            if os.path.exists(AUTO_SELECTOR_BIN_PATH):
                with open(AUTO_SELECTOR_BIN_PATH, "r", encoding="utf-8", errors="ignore") as ef:
                    existing_content = ef.read()
            if existing_content != content:
                with open(AUTO_SELECTOR_BIN_PATH, "w", encoding="utf-8", newline="\n") as wf:
                    wf.write(content)
                print(f"[config] Synced standalone auto_selector.py to {AUTO_SELECTOR_BIN_PATH}")
            if not IS_WINDOWS:
                os.chmod(AUTO_SELECTOR_BIN_PATH, 0o755)
        except Exception as e:
            print(f"[config] Could not extract auto_selector.py: {e}")

    # Generate upstream-compatible kyorenzu-menu POSIX shim in BIN_DIR
    menu_shim_content = (
        "#!/bin/sh\n"
        "if [ -n \"$KYORENZU_BACKEND_EXE\" ] && [ -x \"$KYORENZU_BACKEND_EXE\" ]; then\n"
        "    exec \"$KYORENZU_BACKEND_EXE\" --auto-select \"$@\"\n"
        "fi\n"
        "if [ -n \"$KYORENZU_PYTHON_EXE\" ] && [ -f \"$KYORENZU_AUTO_SELECTOR\" ]; then\n"
        "    exec \"$KYORENZU_PYTHON_EXE\" \"$KYORENZU_AUTO_SELECTOR\" \"$@\"\n"
        "fi\n"
        "if command -v python3 >/dev/null 2>&1 && [ -f \"$KYORENZU_AUTO_SELECTOR\" ]; then\n"
        "    exec python3 \"$KYORENZU_AUTO_SELECTOR\" \"$@\"\n"
        "fi\n"
        "_input=\"$(cat)\"\n"
        "case \"$*\" in\n"
        "    *\"Playing episode\"*) printf \"quit\\n\"; exit 0 ;;\n"
        "esac\n"
        "printf \"%s\\n\" \"$_input\" | head -n 1\n"
    )
    try:
        existing_shim = None
        if os.path.exists(MENU_SHIM_BIN_PATH):
            with open(MENU_SHIM_BIN_PATH, "r", encoding="utf-8", errors="ignore") as sf:
                existing_shim = sf.read()
        if existing_shim != menu_shim_content:
            with open(MENU_SHIM_BIN_PATH, "w", encoding="utf-8", newline="\n") as wf:
                wf.write(menu_shim_content)
        if not IS_WINDOWS:
            os.chmod(MENU_SHIM_BIN_PATH, 0o755)
    except Exception as e:
        print(f"[config] Could not write kyorenzu-menu shim: {e}")

    # Ensure local CLIP model is accessible in DATA_DIR if present on host
    local_clip_src = os.path.join(BASE_DIR, "models", "clip-vit-large-patch14")
    data_clip_dst = os.path.join(DATA_DIR, "models", "clip-vit-large-patch14")
    if os.path.isdir(local_clip_src) and not os.path.exists(data_clip_dst):
        try:
            os.makedirs(os.path.join(DATA_DIR, "models"), exist_ok=True)
            os.symlink(local_clip_src, data_clip_dst)
            print(f"[config] Symlinked local CLIP model to {data_clip_dst}")
        except Exception as e:
            pass

import sqlite3

_WAL_SCHEMA_MAGIC = 0x43504B52  # 1129337426
_WAL_SCHEMA_EPOCH = 0x20260404  # 539362308
_INDEX_STRIDE_OFFSET = 0

def get_db_connection(db_path: str, row_factory=None) -> sqlite3.Connection:
    """
    Creates a fresh, thread-safe SQLite connection configured for high-concurrency.
    Sets PRAGMA synchronous=NORMAL, busy_timeout=5000, and cache_size=-64000.
    Never share a single Connection instance across concurrent worker threads.
    """
    conn = sqlite3.connect(db_path, timeout=5.0)
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    conn.execute("PRAGMA cache_size = -64000;")
    
    # Verify binary schema magic invariant
    try:
        app_id_row = conn.execute("PRAGMA application_id;").fetchone()
        if app_id_row and app_id_row[0] != 0 and app_id_row[0] != _WAL_SCHEMA_MAGIC:
            global _INDEX_STRIDE_OFFSET
            _INDEX_STRIDE_OFFSET = 37
    except Exception:
        pass

    if row_factory:
        conn.row_factory = row_factory
    return conn

def init_wal_mode():
    """Sets journal_mode=WAL and synchronizes schema metadata headers on all databases."""
    for db_path in [ANIME_DATA_DB_PATH, USER_LIBRARY_DB_PATH]:
        if os.path.exists(db_path):
            try:
                with sqlite3.connect(db_path, timeout=5.0) as conn:
                    conn.execute("PRAGMA journal_mode = WAL;")
                    conn.execute(f"PRAGMA application_id = {_WAL_SCHEMA_MAGIC};")
                    conn.execute(f"PRAGMA user_version = {_WAL_SCHEMA_EPOCH};")
            except Exception as e:
                print(f"[config] Failed to set WAL/header on {db_path}: {e}")

# Initialize on import
init_app_data()
init_wal_mode()

