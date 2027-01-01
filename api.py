import os
import sys

os.environ["PYTHONIOENCODING"] = "utf-8"
os.environ["PYTHONUTF8"] = "1"
if sys.platform == "win32":
    try:
        if hasattr(sys.stdout, "reconfigure"):
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        if hasattr(sys.stderr, "reconfigure"):
            sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

if len(sys.argv) > 1 and sys.argv[1] == "--auto-select":
    import auto_selector
    auto_selector.main()
    sys.exit(0)

import asyncio
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from config import COVERS_DIR
from backend_state import (
    API_PORT,
    ACTIVE_SUBPROCESS_PGIDS,
    CACHED_ROWIDS,
    SEARCH_CHOICES,
    SEARCH_STRINGS,
    SEARCH_TITLE_MAP,
    cleanup_all_subprocesses,
    init_db,
    init_memory_caches,
    notification_worker,
    ota_catalog_sync_worker,
    refresh_memory_caches,
    register_subprocess_pgid,
    unregister_subprocess_pgid,
)
from routes.ota import router as ota_router
from routes.discover import (
    router as discover_router,
    _fuzzy_match_worker,
    get_random_anime,
)
from routes.library import router as library_router
from routes.playback import router as playback_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    init_memory_caches()
    notif_task = asyncio.create_task(notification_worker())
    ota_task = asyncio.create_task(ota_catalog_sync_worker())
    yield
    ota_task.cancel()
    notif_task.cancel()
    cleanup_all_subprocesses()


app = FastAPI(title="KyōRenzu - API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["null"],
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def cache_epoch_middleware(request: Request, call_next):
    cache_epoch = request.headers.get("x-cache-epoch")
    response = await call_next(request)
    if cache_epoch:
        response.headers["x-cache-epoch"] = cache_epoch
    return response


if os.path.exists(COVERS_DIR):
    app.mount("/covers", StaticFiles(directory=COVERS_DIR), name="covers")

if os.path.exists("themes"):
    app.mount("/themes", StaticFiles(directory="themes"), name="themes")

app.include_router(ota_router)
app.include_router(discover_router)
app.include_router(library_router)
app.include_router(playback_router)

if __name__ == "__main__":
    uvicorn.run(app, host=os.environ.get("KYORENZU_HOST", "127.0.0.1"), port=API_PORT)
