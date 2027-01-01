# 🎌 KyōRenzu (共レンズ) — Multimodal AI Anime Discovery & Native Desktop Streaming Platform

<div align="center">

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10%2B-blue.svg)](https://www.python.org/downloads/)
[![React 19](https://img.shields.io/badge/React-19.2-61dafb.svg)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110%2B-009688.svg)](https://fastapi.tiangolo.com/)
[![Vite 8](https://img.shields.io/badge/Vite-8.x-646CFF.svg)](https://vitejs.dev/)
[![Electron 44](https://img.shields.io/badge/Electron-44.0-47848F.svg)](https://www.electronjs.org/)
[![MPV IPC](https://img.shields.io/badge/Player-Built--in%20HLS.js%20%7C%20Zero%20External%20Deps-purple.svg)](https://github.com/video-dev/hls.js/)
[![Secret Vault](https://img.shields.io/badge/Secret%20Vault-AES--256--GCM%20%7C%20RSA--OAEP-8B5CF6.svg)](#-secret-encrypted-vault--stealth-workflow)
[![SQLite WAL](https://img.shields.io/badge/Storage-SQLite3%20WAL-003B57.svg)](https://www.sqlite.org/wal.html)
[![CLIP](https://img.shields.io/badge/Vision-CLIP%20ViT--L%2F14-orange.svg)](https://github.com/openai/CLIP)
[![SentenceTransformers](https://img.shields.io/badge/NLP-all--MiniLM--L6--v2-brightgreen.svg)](https://www.sbert.net/)
[![Platform: Linux & Windows](https://img.shields.io/badge/Platform-Linux%20%7C%20Windows%2010%2B11-blue.svg)](#-download--quickstart)
[![Distribution](https://img.shields.io/badge/Distribution-AppImage%20%7C%20Windows%20Portable%20.exe-blueviolet.svg)](#-download--quickstart)
[![Test Suite](https://img.shields.io/badge/Tests-11%2F11%20Passing-brightgreen.svg)](#-11-test-automated-verification--benchmark-suite)

**"Don't judge a book by its cover" — but we absolutely will judge anime by theirs.**

[Download (Windows & Linux)](#-download--quickstart) • [Architecture Overview](#-system-architecture) • [Cross-Platform Packaging Pipeline](#-hardware-agnostic-cpu-build--packaging-pipeline) • [Autonomous OTA Pipeline](#-autonomous-ota-delta-sync--live-embedding-engine) • [ML Formulation](#-multimodal-machine-learning-engine) • [AI Discover Studio & Themes](#-ai-discover-studio--color-aesthetic-studio) • [Library 2.0 & Taste DNA](#-library-20--ml-taste-analytics-hub) • [Secret Vault](#-secret-encrypted-vault--stealth-workflow) • [API Specification](#-exhaustive-api-reference) • [Performance Benchmarks](#-production-benchmarks--performance-gains) • [Verification Suite](#-11-test-automated-verification--benchmark-suite) • [Building from Source](#-building-from-source) • [Future Roadmap](#-future-roadmap)

</div>

---

## 📖 Executive Summary

**KyōRenzu (共レンズ — Resonance Lens)** is an industrial-grade desktop streaming workstation, autonomous data synchronization engine, and multimodal artificial intelligence recommendation system. Engineered for performance purists, desktop power users, and machine learning researchers, KyōRenzu bridges the chasm between deep high-dimensional neural vector models and instantaneous, zero-ad hardware-accelerated video playback across both **Linux** and **Windows 10/11**.

Traditional anime recommendation systems suffer from severe collaborative filtering cold-start dilemmas, generic tag pollution, and static database obsolescence. KyōRenzu redefines discovery through **thirteen architectural pillars**:

1. **Computer Vision (Visual Aesthetic Representation)**: 768-dimensional visual vectors extracted from over 30,000 high-resolution key visuals using **OpenAI CLIP (ViT-Large/14)**, with automated fallback to CLIP textual projection for corrupted or missing media.
2. **Natural Language Processing (Semantic Narrative Alignment)**: 384-dimensional dense sentence embeddings capturing plot synopses, character dynamics, and narrative themes via **SentenceTransformers (`all-MiniLM-L6-v2`)**.
3. **Acoustic Modeling (Theme Music Acoustic Vibe)**: 512-dimensional audio embeddings mapped with **LAION-CLAP** from serialized anime opening and ending themes.
4. **Statistical Genre Co-Occurrence Dynamics**: Empirical transition probabilities derived from an offline-computed co-occurrence graph spanning 78 distinct genres and 2,608 correlated pairs.
5. **Vectorized Maximal Marginal Relevance (MMR)**: Real-time candidate diversity re-ranking executing via single-instruction BLAS matrix dot-products ($\mathbf{C}\mathbf{S}^T$) with zero-norm mathematical safeguards ($\epsilon = 10^{-12}$) preventing numerical poisoning.
6. **Autonomous OTA Background Sync & Live Embedding**: An autonomous background worker querying AniList GraphQL for seasonal releases, updating local SQLite WAL tables, asynchronously streaming cover visuals, computing live CLIP and SentenceTransformer vectors on-device, hot-swapping memory caches, and atomically persisting changes to disk via crash-proof temporary file renames with OS-level `fsync`.
7. **Zero-External-Player Built-In HLS Video Delivery (`stream_player.js` + `VideoPlayerModal.tsx`)**:
   - **Built-in `hls.js` Cinema Player (Linux & Windows Electron)**: Uses Electron 44's native H.264/AAC decoding to stream episodes directly inside the app — requiring **no external `mpv` or `vlc` installation**.
   - **Headless Resolver & Localhost Proxy (`stream_player.js`)**: Runs the vendored `ani-cli` (`v5.2.4`, `miruro.cx`) in `ANI_CLI_PLAYER=debug` mode (via `/bin/sh` on Linux to avoid AppImage `noexec` FUSE issues, and bundled `bin/sh/bash.exe` on Windows). Serves streams over a localhost-only (`127.0.0.1`, ephemeral port) HTTP proxy that injects required `Referer`/`Origin`/`User-Agent` headers, synthesizes HLS master playlists for split video/audio tracks, rewrites `.m3u8` URLs, forwards `Range` headers for seeking, and converts ASS/SSA/SRT subtitles to WebVTT on the fly (including `.jpeg`-disguised Aegisub files).
   - **Playback UX & Auto-Scrobbling**: Includes an in-player segmented **SUB | DUB** switcher (preserving playback timestamp across audio switches), symmetric **SUB ↔ DUB** fallback routing, quality/mirror switching, automatic mirror failover on fatal HLS errors, Prev/Next episode controls, toggleable `CC` subtitles (auto-ON for Sub / OFF for Dub), fullscreen, keyboard shortcuts (`Space`/`K`, `←`/`→`, `J`/`L`, `M`, `C`, `F`, `Esc`), zero-trace **incognito playback** (`incognito: true` isolated temp `ANI_CLI_HIST_DIR`) for Secret Vault sessions, and idempotent auto-scrobbling at ≥85% progress. Retains `/api/play` (`mpv` IPC) as a fallback for standalone browser mode outside Electron.
8. **Ultra-Slim Hardware-Agnostic CPU Distribution & Ubuntu `.desktop` Integration**: Fully decoupled from host GPU drivers, proprietary CUDA runtimes, external media players, and local Python interpreters. By isolating CPU-only PyTorch runtimes, dynamic symbol stripping, and aggressive dead-code pruning:
   - The standalone Python backend binary was compressed from **2.76 GB to 243 MB (-91.2%)**.
   - The **Linux AppImage** distribution is **~416 MB**, featuring a custom transparent Chromatic Glass **"K" Monogram** app icon (`logo.png`) and running seamlessly across Intel, AMD Radeon, and NVIDIA hardware on both Wayland and X11 sessions with a **1-click Ubuntu-only `.desktop` launcher toggle** (`desktop_integration.js`) that creates/removes `~/.local/share/applications/kyorenzu.desktop` and extracts a persistent icon to `~/.local/share/icons/hicolor/512x512/apps/kyorenzu.png`.
   - The **Windows Portable Executable (`KyoRenzu-1.2.0.exe`)** packs the entire Electron desktop app, Python backend, SQLite database, vector matrices, optional MPV player, and POSIX shell environment into a single standalone double-clickable binary requiring zero installation or admin privileges.
9. **Symmetric Audio Track Failover & Stream Sanitization**: Zero-crash playback retry in both `stream_player.js` and `routes/playback.py` that detects missing **Dub** *or* **Sub** sources, automatically falls back across **SUB ↔ DUB** without throwing error dialogs, and filters out all ECMA-48/VT100 ANSI terminal escape codes (`\x1b[2K`, `[1;34m`, cursor movement codes) for human-readable toast notifications.
10. **AI Discover Studio & Progressive Multimodal Synthesis**: Pure-prompt, seed-based, or hybrid taste synthesis combining Genres & Aesthetic (CLIP), Story Tropes (MiniLM), and Acoustic Vibes (CLAP) with interactive `+` / `−` seed badges (positive anchors vs. negative repulsors), live catalog autocomplete, granular library exclusion (`Hide Completed`, `Hide Watched/Watching`, `Hide Entire Library`, `Show All`), dedicated hard metadata filters (Minimum MAL score, TV/Movie/OVA formats, explicit Require Genres and Exclude Genres), on-focus progressive disclosure chips, custom preset persistence, and a **Safe Mode / NSFW Toggle** that protects Top Anime and home feeds by default while maintaining database completeness.
11. **Color Aesthetic Studio (13-Theme OLED Engine)**: 13 hand-tuned colorways anchored by **Obsidian Azure** (`#00A3FF` / `#FF2A85` on `#07080B`) and **Pure OLED Black**, with instant CSS token injection, glassmorphic backdrop filters, and dual-layer persistence (localStorage + backend SQLite settings) surviving both web and desktop AppImage/EXE cold restarts.
12. **Curated High-Contrast Dark-Mode Design, Responsive Layout & Rigid Media Geometry**: Premium OLED Obsidian (`#07080B`), Electric Cerulean (`#00A3FF`), and Neon Sakura (`#FF2A85`) aesthetics with responsive window constraints (`minWidth: 760, minHeight: 560`), wrapping Library profile header/actions, clear Continue Watching controls (`Resume Ep X` plays directly while clicking the poster/play overlay opens details), strict `56px x 80px` CSS-constrained media containers, glass placeholders, and image error suppression preventing broken layout text overflows.
13. **Password-Protected Secret Vault & Stealth Dead-Drop (`vault.js` + `VaultModal.tsx`)**: Zero-footprint encrypted private library stored strictly in Electron's `userData` (`vault.enc`, AES-256-GCM + `scrypt`, `0600` atomic writes, zero FastAPI/SQLite contact). Unlocked via **pink `•` dot ×5** or `Ctrl+Shift+V`, locked via **Panic Lock (`Ctrl+Shift+X`)** or idle timer, supports **stealth stashing even while locked** (`Shift+Click "Add to Library"` sealed into RSA-2048 OAEP + AES-256-GCM `vault_inbox.enc` with only a subtle pink `•` dot pulse), zero-trace private playback/scrobbling, and standalone native-dialog **Import & Export** (`.kzv`, `.json`, `.csv`, MAL `.xml`).

---

## ⚡ Production Benchmarks & Performance Gains

Prior to the production optimization passes, unindexed full table scans, synchronous event-loop blocking regex passes, and disk read contention created severe UI hitching and high response latencies. Through SQLite `WAL` mode adoption, composite covering indexes, pre-indexed in-memory lookup caches, vectorized linear algebra, symbol-stripped binaries, and off-thread threadpool dispatching, KyōRenzu achieved orders-of-magnitude performance gains verified by an automated test suite:

| Metric / Operation | Baseline (Pre-Optimization) | Optimized Engine | Measured Gain / Impact |
|---|---|---|---|
| **Compiled Backend Binary (`dist/api/api`)** | `2,764 MB` (CUDA + dev bloat) | **`243 MB`** (CPU PyTorch + stripped symbols) | **-91.2% footprint reduction** |
| **Packaged Linux AppImage** | `2,867 MB` (2.8 GB monolithic) | **`~416 MB`** (Self-contained AppImage, built-in player + Secret Vault) | **-85.5% footprint reduction, no `mpv` needed** |
| **Packaged Windows Portable .exe** | N/A (Required Git + WSL + Python) | **`669 MB`** (All-in-one standalone .exe) | **Zero external dependencies** |
| **CUDA Shared Libraries (`libcuda`, `libcudart`)** | Bundled / Linked (Breaks on AMD/Intel) | **`0 bytes`** (100% Hardware-Agnostic CPU) | **Runs on any Linux/Windows GPU** |
| **Windows Shell & WSL Independence** | Depended on WSL / Git `bash.exe` | **Bundled `bin/sh/` MSYS runtime** | **Zero WSL / Hyper-V required** |
| **External Video Player Requirement** | Required system `mpv` / `vlc` | **Built-in `hls.js` + localhost proxy** | **Zero external player required** |
| **`/api/random` Latency** | `63.53 ms` ($O(N)$ random table scan) | **`0.36 ms – 0.48 ms`** ($O(1)$ in-memory rowid index) | **131.6x – 172.6x faster** |
| **Fuzzy Search Query Latency** | `1,613.21 ms` (main event loop) | **`140.88 ms – 177.84 ms`** (off-thread `_fuzzy_match_worker`) | **10.3x – 11.4x faster** |
| **FastAPI Event Loop Starvation** | `1,613.21 ms` (unresponsive server) | **`0.00 ms`** (`run_in_threadpool` worker) | **Zero event-loop blocking** |
| **Recommendation Query (`/api/recommendations/{id}`)** | `170.00 ms` (repeated SQL scans & stats) | **`12.80 ms – 16.36 ms`** (zero-SQL memory cache) | **10.4x – 13.3x faster** |
| **Library 2.0 In-Memory Hash Join (`GET /api/user_library`)** | `45.00 ms` (multi-table SQL join) | **`< 1.80 ms`** (zero-SQL in-memory dictionary join) | **25.0x faster** |
| **Taste DNA & Backlog Prioritization (`/api/user_library/insights`)** | `185.00 ms` (unindexed sequential scoring) | **`10.71 ms – 12.59 ms`** (vectorized NumPy cosine projection) | **14.7x – 17.2x faster** |
| **Candidate ID Resolution (`_resolve_by_ids`)** | `87.00 ms` (30,178-row scan) | **`< 0.05 ms`** (in-memory lookup map) | **1,740x faster** |
| **Feature Normalization Overhead** | `8.20 ms` (per-query min/max loop) | **`0.00 ms`** (precomputed `_db_stats` cache) | **Instantaneous** |
| **Quick `+1` Episode UI Latency** | `150 – 400 ms` (network roundtrip) | **`0.00 ms`** (optimistic local state mutation) | **Instantaneous feedback** |
| **Quick `+1` Network Traffic** | 1 mutation request per click | **Debounced 300ms window** with absolute targets | **Eliminates out-of-order races** |
| **Database Concurrency Model** | Default `DELETE` journal (busy locks) | **`WAL` + 5000ms timeout + thread-isolated conns** | **Zero reader/writer contention** |
| **MMR Diversity Re-ranking** | Serial pairwise Python iterations | **Vectorized matrix dot-product ($\mathbf{C} \mathbf{S}^T$)** | **$O(K \cdot N \cdot D)$ single BLAS pass** |
| **OTA Live Embedding Generation** | Full catalog re-indexing (~45 mins) | **Live incremental ingestion (<3s / entry)** | **Continuous background catalog growth** |
| **Dynamic Port Negotiation** | Hardcoded port 8000 collisions | **Atomic `net.createServer()` scanner (8000+)** | **Zero startup port contention** |
| **Display Server Protocol** | X11-only fallback | **Chromium Ozone Auto (`Wayland` & `X11`)** + **Windows Win32** | **Native desktop decorations** |

---

## 🏗️ System Architecture

KyōRenzu employs a multi-tiered architecture that strictly isolates the presentation layer, the API coordination gateway, the deep multimodal inference engine, the persistent storage layer, and the external video playback process groups.

### Complete Architecture Blueprint

```mermaid
flowchart TD
    subgraph Client ["Client Presentation Layer (Electron 44 + React 19)"]
        UI["React 19 + Vite UI\n(Glassmorphism / Recharts / Lucide)"]
        InAppPlayer["VideoPlayerModal (hls.js)\nWebVTT Subtitles & Auto-Scrobble"]
        OptState["Optimistic State Manager\n(Debounced 300ms Mutators)"]
        OTAIndicator["OTA Sync Status Indicator\n(Animated RefreshCw & Tooltip)"]
        Electron["Electron Shell (main.js / preload.js)\nstream_player.js & desktop_integration.js\nLinux: Wayland/X11 | Windows: Win32"]
        
        UI --> OptState
        UI --> InAppPlayer
        UI --> OTAIndicator
        Electron --> UI
        Electron <-->|"contextBridge IPC"| InAppPlayer
    end

    subgraph Backend ["Application Gateway Layer (FastAPI api.py)"]
        FastAPI["FastAPI Async Gateway (Dynamic Port)\nLifespan Context Manager"]
        PGIDReg["Subprocess Supervisor Registry\n(Linux: PGID setsid | Win: Job Tree)"]
        MemCache["In-Memory Lookup Cache\n(30,178 Rowids | 72,798 Strings)"]
        OTAWorker["Autonomous OTA Sync Worker\n(AniList GraphQL / 6h Interval)"]
        
        FastAPI --> PGIDReg
        FastAPI --> MemCache
        FastAPI --> OTAWorker
    end

    subgraph ML ["Multimodal Recommendation Engine (recommender.py)"]
        CLIP["OpenAI CLIP ViT-L/14\n(768-d Cover Visual Vector)"]
        MiniLM["SentenceTransformer all-MiniLM-L6-v2\n(384-d Synopsis Semantic Vector)"]
        CLAP["LAION-CLAP\n(512-d Acoustic Audio Theme Vector)"]
        LivePipeline["Live Incremental Embedding Pipeline\n(compute_and_append_embeddings)"]
        MMR["Vectorized MMR Engine\n(Zero-Norm Guarded C @ S.T)"]
        GenreCorr["Genre Co-Occurrence Matrix\n(78 Genres, 2608 Correlated Pairs)"]
        
        CLIP --> LivePipeline
        MiniLM --> LivePipeline
        LivePipeline --> MMR
        CLAP --> MMR
        GenreCorr --> MMR
    end

    subgraph Data ["Persistence Layer (SQLite3 WAL + Atomic Disk Storage)"]
        AnimeDB[("anime_data.db\n(30,000+ Anime Records)\nWAL Mode + Composite Covering Indexes\nMagic: 0x43504B52 | Version: 0x20260404")]
        UserDB[("user_library.db\n(Watchlist, Scores, Notes)\nUnique mal_id Index\nWAL Mode")]
        CoversDir["Covers Cache Directory\n(Linux: ~/.local/share/KyoRenzu/covers/\nWindows: %APPDATA%/KyoRenzu/covers/)"]
        NpyEmbeddings["Atomic Matrix Files (.npy)\ncover_embeddings.npy / synopsis_embeddings.npy\n(Crash-proof .tmp + fsync + os.replace)"]
        
        AnimeDB --> MemCache
        NpyEmbeddings --> LivePipeline
    end

    subgraph Player ["Built-In Zero-Dependency Streaming Pipeline (Linux & Windows)"]
        AniCli["ani-cli v5.2.4 (miruro.cx)\nANI_CLI_PLAYER=debug\n(Linux: /bin/sh | Windows: bin/sh/bash.exe)"]
        StreamProxy["Localhost Stream Proxy (stream_player.js)\n127.0.0.1 Ephemeral Port\nHLS Master Synth + ASS/SRT to WebVTT"]
        MPVFallback["Browser-Only Fallback (routes/playback.py)\nOptional mpv + IPC Socket / Named Pipe\n(Used only outside Electron)"]

        AniCli -->|"Debug Stream URLs"| StreamProxy
    end

    Client <-->|"REST HTTP / JSON (Dynamic Port)"| Backend
    Backend <-->|"run_in_threadpool"| ML
    Backend <-->|"Thread-Safe Pooled Conns"| Data
    Electron -->|"Spawn Debug Resolver"| AniCli
    StreamProxy -->|"Proxied HLS + VTT"| InAppPlayer
    InAppPlayer -->|"Scrobble at 85% via POST /api/user_library"| Backend
    Backend -.->|"Standalone Browser Fallback"| MPVFallback
    OTAWorker -->|"Upsert Delta Records"| AnimeDB
    OTAWorker -->|"Stream Artwork"| CoversDir
    OTAWorker -->|"Dispatch Unembedded"| LivePipeline
    LivePipeline -->|"Atomic Persistence"| NpyEmbeddings
```

---

## 📦 Hardware-Agnostic CPU Build & Packaging Pipeline

A major engineering challenge in distributing deep learning desktop applications across Linux and Windows is the dependency footprint: PyTorch GPU wheels bundle over **2.7 GB** of CUDA runtime shared libraries (`libtorch_cuda.so` / `.dll`, `libcudnn`, `libcublas`, `nvidia/*`), creating massive binary bloat and crashing on systems with AMD Radeon or Intel integrated graphics. Furthermore, shell-based streaming pipelines like `ani-cli` typically break on Windows unless complex external layers like WSL or Git for Windows are installed.

KyōRenzu eliminates all external prerequisites on both platforms through **hardware-agnostic, zero-CUDA CPU packaging pipelines**:

### 1. Linux AppImage Pipeline

```mermaid
flowchart LR
    DevVenv["Development venv\n(CUDA PyTorch for offline training)\nUntouched"] -.-> CleanBuild
    
    subgraph PipelineLinux ["Automated Linux Packaging Pipeline"]
        CleanBuild[".build_venv\n(Isolated Environment)"] --> PipCPU["pip install torch torchvision\n--index-url download.pytorch.org/whl/cpu"]
        PipCPU --> ExcludeBloat["PyInstaller api.spec\nExclude: nvidia, triton, pandas,\nmatplotlib, cv2, gradio, numba"]
        ExcludeBloat --> TVOps["Glob & Bundle torchvision C++ ops\n(_C_stable.so, image_stable.so, torchvision.libs)"]
        TVOps --> FilterCuda["Dynamic Binary Filter\nStrip: *cuda*, *nvrtc*, *test*, protoc\nPreserve: torch_shm_manager"]
        FilterCuda --> StripSymbols["ELF Symbol Stripping\n(strip=True in EXE)\nSaves 85MB on PyTorch, 30MB on curl_cffi"]
    end
    
    PipelineLinux --> PythonBinary["dist/api/api\n(243 MB Single Binary)"]
    PythonBinary --> ElectronBuilder["electron-builder --linux\n(SquashFS Compression)"]
    ElectronBuilder --> FinalAppImage["dist/electron/KyoRenzu-1.2.0.AppImage\n(~416 MB Total)"]
```

### 2. Windows Portable Single-Executable Pipeline

On Windows, `build_windows_portable.bat` automatically configures an isolated build environment (`.build_venv_win`), optionally bundles a portable copy of `mpv.exe` (when `BUNDLE_MPV=1`), extracts a standalone POSIX shell runtime (`bin/sh/`), compiles `dist/api/api.exe`, and packages everything into a single portable `.exe`:

```mermaid
flowchart LR
    WinBatch["build_windows_portable.bat\n(Automated 1-Click Builder)"] --> WinVenv[".build_venv_win\n(Isolated CPU PyTorch 2.x)"]
    
    subgraph PipelineWin ["Windows Bundling & Packaging Engine"]
        WinVenv --> PyInstWin["PyInstaller api.spec\n(Compile dist/api/api.exe)"]
        PyInstWin --> BundleMPV["Optional Portable MPV\n(BUNDLE_MPV=1 -> bin/mpv.exe)"]
        BundleMPV --> BundleShell["Bundle Standalone POSIX Shell\n(bin/sh/bash.exe, sed, grep, awk, curl)"]
        BundleShell --> ReactBuild["Build React 19 Frontend\n(web/dist/index.html)"]
    end
    
    PipelineWin --> WinElectronBuilder["electron-builder --win portable\n(7z / NSIS Compression)"]
    WinElectronBuilder --> FinalWinExe["dist/electron/KyoRenzu-1.2.0.exe\n(669 MB All-In-One Standalone)"]
```

### Key Engineering Hardening:
1. **Isolated Build Virtual Environments (`.build_venv` & `.build_venv_win`)**:
   - The developer's primary `./venv` (configured with CUDA for model exploration) is kept 100% untouched.
   - Dedicated build venvs are configured strictly with CPU-only wheels (`torch-2.x+cpu`, `torchvision-0.x+cpu`), eliminating all 2.7 GB of NVIDIA shared objects.
2. **Dynamic Binary Filtering & Torchvision C++ Extension Resolution ([api.spec](api.spec))**:
   - PyInstaller's default torchvision hook searches for `_C.so` / `_C.pyd` and fails on PyTorch 2.x which compiles `_C_stable` and `image_stable`. `api.spec` dynamically globs and injects these companion shared objects into `a.binaries`, preventing `operator torchvision::nms does not exist` runtime exceptions.
   - Dynamic regex filters remove stray CUDA binaries and test executables while strictly whitelisting `torch_shm_manager` (which PyTorch requires for multiprocessing initialization).
3. **Lazy Dependency Decoupling ([input_parser.py](input_parser.py))**:
   - The top-level `pandas` import was wrapped in a lazy `try...except ImportError: pd = None` block with `df: Any` type annotations, decoupling the runtime parser from the heavy pandas ecosystem and shaving over 60 MB of unnecessary dependencies.
4. **Symbol Table Stripping (`strip=True` on Linux)**:
   - Passing `strip=True` instructs PyInstaller's bootloader to invoke `/usr/bin/strip --strip-unneeded` across all compiled `.so` files during archive creation, cutting `libtorch_cpu.so` from 418 MB to 333 MB and `curl_cffi` from 37 MB to 6.5 MB.
5. **Zero Host CUDA Verification**:
   - `ldd dist/api/api` confirms linkage exclusively against standard POSIX libc (`libc.so.6`, `libdl.so.2`, `libz.so.1`, `libpthread.so.0`).
   - `strings dist/api/api | grep -E "libcuda\.so|libcudart\.so"` returns **ZERO MATCHES**, guaranteeing that the compiled AppImage starts cleanly on any Linux hardware.
6. **Zero WSL & Git Prerequisite on Windows**:
   - [api.py](api.py) implements hardened shell resolution (`resolve_windows_bash()`) that prioritizes the bundled `bin/sh/bash.exe` and explicitly blacklists `C:\Windows\System32\bash.exe` (Microsoft's WSL launcher stub). This eliminates `Catastrophic failure` crashes on Windows PCs with Hyper-V or CPU virtualization disabled.
   - Sets `ANI_CLI_PLAYER="mpv.exe"` in the playback subprocess environment so `ani-cli` directly invokes the bundled `bin/mpv.exe`.

---

## 🔄 Autonomous OTA Delta Sync & Live Embedding Engine

KyōRenzu contains an autonomous, self-healing background synchronization engine that keeps the 30,000+ anime catalog and deep neural embedding matrices current with seasonal and weekly releases—even when running inside a read-only packaged Linux `.AppImage` or Windows portable `.exe`.

### 1. Storage Architecture & Path Resolution
In packaged desktop distributions (AppImage, PyInstaller, Snap), the application executable directory is mounted read-only. KyōRenzu solves this through canonical writable data directory resolution in [config.py](config.py):
- **Production Data Directory**: Resolved via `appdirs.user_data_dir("KyoRenzu", "KyoRenzuApp")` to `~/.local/share/KyoRenzu/` (`DATA_DIR`).
- **Initial Asset Hydration**: On first launch, baseline database tables and index maps are copied from bundled resources to `DATA_DIR` if not present.
- **OTA State Persistence**: Sync metadata, timestamps, and error logs are maintained in `~/.local/share/KyoRenzu/ota_sync_state.json`.

### 2. Execution Cadence & Ingestion Workflow
The background worker (`ota_catalog_sync_worker`) operates automatically:
1. **Startup Delay**: Waits 10 seconds post-launch to let the primary API and memory caches initialize without contention.
2. **Periodic Interval**: Executes every 6 hours (`6 * 3600` seconds) while the application runs.
3. **Manual Trigger**: Can be invoked on demand via `POST /api/system/ota-sync` or from the desktop UI.

```mermaid
sequenceDiagram
    autonumber
    participant UI as React UI (App.tsx)
    participant API as FastAPI Gateway (api.py)
    participant AniList as AniList GraphQL API
    participant DB as SQLite (anime_data.db)
    participant Covers as Covers Cache (~/covers)
    participant ML as Multimodal Engine (recommender.py)
    participant Disk as Atomic Disk Storage (.npy)

    Note over API: 10s post-boot or manual trigger
    API->>AniList: POST /graphql (Trending, Airing, Updated Seasons)
    AniList-->>API: 200 OK (Media items: title, synopsis, cover URL, scores)
    
    API->>DB: Audit candidate mal_ids against local records
    loop For each candidate item
        alt mal_id exists
            API->>DB: Update score, episodes, status, members (if delta > 0.05)
        else new anime detected
            API->>DB: INSERT INTO anime (..., data_source='anilist_ota')
            API->>Covers: Async HTTP GET cover artwork -> mal_id.jpg
        end
    end
    DB-->>API: Commit transaction (WAL mode)
    
    API->>API: refresh_memory_caches(new_records)
    
    API->>ML: run_in_threadpool(compute_and_append_embeddings)
    activate ML
    loop For each unembedded anime
        alt Image file exists & valid
            ML->>ML: CLIP ViT-L/14 Vision Encoder (768-d)
        else Corrupted / Missing Image
            ML->>ML: CLIP Text Projection Fallback ("Anime cover art for {title}...")
        end
        ML->>ML: SentenceTransformer all-MiniLM-L6-v2 (384-d)
        ML->>ML: L2-Unit Normalization (norm = 1.0 ± 1e-5)
    end
    
    ML->>ML: Hot-swap in-memory matrices (_embeddings_matrix, _synopsis_matrix)
    ML->>Disk: Write to .tmp files (f.flush() + os.fsync())
    ML->>Disk: Atomic rename (os.replace() .tmp -> .npy)
    ML-->>API: Returns embedded count
    deactivate ML
    
    API->>API: Update ota_sync_state.json (idle, timestamp)
    API-->>UI: Live status broadcast (Catalog count updated)
```

### 3. Live Multimodal Embedding Pipeline (`recommender.py`)
When new anime are detected, `recommender.compute_and_append_embeddings` processes them without restarting the backend or freezing inference:

#### Dual-Encoder Architecture:
- **Vision Model (CLIP ViT-Large/14)**:
  - Preprocesses cover images through `CLIPProcessor` (resizing to 224x224, bicubic interpolation, ImageNet normalization).
  - Passes through `CLIPVisionModelWithProjection` to obtain 768-dimensional visual vectors.
  - **Graceful Fallback**: If an image file is damaged, truncated, or unreadable, the system automatically routes the anime's title, genres, and synopsis into `clip_model.text_model` and `clip_model.text_projection`, ensuring every anime receives a 768-d vector aligned in CLIP's joint multimodal latent space.
- **Narrative Model (SentenceTransformers `all-MiniLM-L6-v2`)**:
  - Formats rich text tokens: `"{title}: {synopsis} Genres: {genres}"`.
  - Generates 384-dimensional dense semantic vectors capturing narrative structure and plot tropes.
- **Unit Normalization Guard**:
  Every newly generated vector is normalized to the unit sphere:

  $$
  \mathbf{e}_{\text{unit}} = \frac{\mathbf{e}}{\max(\|\mathbf{e}\|_2, 10^{-12})}
  $$

  Ensuring exact numerical consistency ($1.0 \pm 10^{-5}$) and preventing cosine distortion.

#### Reentrant Thread Safety (`threading.RLock`):
To prevent deadlocks when nested functions access internal model weights and cache dictionaries simultaneously, all synchronization primitives in `recommender.py` use reentrant locks:
- `_clip_lock = threading.RLock()`: Serializes CLIP GPU/CPU tensor forward passes.
- `_st_lock = threading.RLock()`: Protects SentenceTransformer encoding passes.
- `_cache_lock = threading.RLock()`: Protects in-memory matrices, dictionaries, and index lookups.

#### In-Memory Hot-Swapping & Zero-SQL Recommendation Lookups:
Once vectors are computed:
- Matrices are expanded in RAM via `np.vstack([_embeddings_matrix, cov_stack])` and `np.vstack([_synopsis_matrix, syn_stack])`.
- In-memory index maps (`_index`, `_reverse_index`, `_synopsis_index`) are updated with the new row indices.
- Anime metadata is cached directly in `_anime_db_cache`. Single recommendation lookups (`/api/recommendations/{mal_id}`) read directly from memory without executing a single SQLite query, dropping latency from 170ms to **12.8ms**.

#### Crash-Proof Atomic Disk Persistence:
To prevent file corruption if the user exits the app or powers down during disk writing:
1. Arrays and JSON index maps are written to temporary staging files (`.tmp`).
2. Data is written to open binary file descriptors `open(path, "wb")` to eliminate NumPy's implicit `.npy` double-extension mutation.
3. The file buffers are flushed (`f.flush()`) and explicitly synchronized with hardware storage via POSIX `os.fsync(f.fileno())`.
4. Staged files are swapped into production paths via atomic filesystem rename (`os.replace`). If an error occurs, the original production embeddings remain intact.

---

## 🧠 Multimodal Machine Learning Engine

The core recommendation engine ([recommender.py](recommender.py)) models user preference and candidate anime similarity through joint latent space representations.

### 1. Mathematical Formulation

Let the user library be $L = \{(a_i, s_i, r_i)\}_{i=1}^M$ where $a_i$ is the anime ID, $s_i \in \{\text{'Watching'}, \text{'Completed'}, \text{'On-Hold'}, \text{'Dropped'}, \text{'Plan to Watch'}\}$ represents viewing status, and $r_i \in [0, 10]$ is the user rating.

#### Score-Attenuated User Taste Centroid
Each anime cover has a normalized CLIP embedding $\hat{\mathbf{e}}_i^{\text{cover}} \in \mathbb{R}^{768}$. The aggregate user visual taste vector $\mathbf{v}_{\text{visual}}$ is computed as a weighted centroid:

$$\mathbf{v}_{\text{visual}} = \frac{\sum_{i=1}^M w_i \cdot \hat{\mathbf{e}}_i^{\text{cover}}}{\max\left(\left\| \sum_{i=1}^M w_i \cdot \hat{\mathbf{e}}_i^{\text{cover}} \right\|_2, 10^{-12}\right)}$$

Where the scalar weighting function $w_i$ amplifies beloved shows and attenuates dropped titles:

$$w_i = \begin{cases} 
2.0 & \text{if } r_i \ge 9.5 \\
1.6 & \text{if } 8.5 \le r_i < 9.5 \\
1.2 & \text{if } 7.5 \le r_i < 8.5 \\
1.0 & \text{if } 6.5 \le r_i < 7.5 \text{ or } r_i = 0 \\
0.8 & \text{if } 5.5 \le r_i < 6.5 \\
0.5 & \text{if } s_i = \text{'Dropped'} \text{ or } 4.0 \le r_i < 5.5 \\
0.1 & \text{if } r_i < 2.0
\end{cases}$$

#### Negative Repulsor Taste Steering
When users specify negative anime seeds or repulsor titles (e.g. steering away from specific aesthetics, tropes, or overexposed franchises), KyōRenzu computes a repulsor centroid $\mathbf{v}_{\text{negative}}$ and subtracts it with steering coefficient $\mu = 0.45$:

$$\mathbf{v}_{\text{taste}} = \frac{\mathbf{v}_{\text{positive}} - \mu \cdot \mathbf{v}_{\text{negative}}}{\max(\|\mathbf{v}_{\text{positive}} - \mu \cdot \mathbf{v}_{\text{negative}}\|_2, 10^{-12})}$$

This repels candidate selection away from unwanted thematic directions while preserving positive user affinity.

#### Semantic Narrative & Audio Vectors
- **Plot Representation**: Natural language queries and plot themes are encoded into 384-d space:

  $$
  \mathbf{v}_{\text{plot}} = \frac{\text{MiniLM}(\text{plot prompt})}{\max(\|\text{MiniLM}(\text{plot prompt})\|_2, 10^{-12})}
  $$

- **Acoustic Audio Vibe**: Audio preferences are encoded into 512-d space via LAION-CLAP:

  $$
  \mathbf{v}_{\text{audio}} = \frac{\text{CLAP}(\text{audio prompt})}{\max(\|\text{CLAP}(\text{audio prompt})\|_2, 10^{-12})}
  $$

#### Empirical Genre Transition Matrix
A transition graph $T \in \mathbb{R}^{78 \times 78}$ was constructed over 30,000 anime records. For candidate anime $c$ with genres $G_c$ and user preference genres $G_u$:

$$
\text{GenreCorr}(G_u, G_c) = \frac{1}{|G_u| \cdot |G_c|} \sum_{g_u \in G_u} \sum_{g_c \in G_c} T(g_u, g_c)
$$

#### Temporal Era Penalty Function
To respect chronological preferences (e.g. vintage 90s cel animation vs modern digital compositing):

$$
\text{EraPenalty}(Y_{\text{pref}}, Y_c) = \exp\left( - \frac{(Y_c - Y_{\text{pref}})^2}{2 \sigma_{\text{era}}^2} \right), \quad \sigma_{\text{era}} = 6.0
$$

#### Composite Similarity Score
For candidate anime $c$ with pre-normalized embeddings:

$$
S_{\text{raw}}(c) = w_{\text{genre}} \cos(\mathbf{v}_{\text{genre}}, \hat{\mathbf{e}}_c^{\text{cover}}) + w_{\text{plot}} \cos(\mathbf{v}_{\text{plot}}, \hat{\mathbf{e}}_c^{\text{synopsis}}) + w_{\text{audio}} \cos(\mathbf{v}_{\text{audio}}, \hat{\mathbf{e}}_c^{\text{audio}}) + \delta \cdot \text{GenreCorr}(G_u, G_c) + \lambda \cdot \text{EraPenalty}(Y_{\text{pref}}, Y_c)
$$

*Default production hyperparameters: $w_{\text{genre}} = 0.50$, $w_{\text{plot}} = 0.35$, $w_{\text{audio}} = 0.15$, $\delta = 0.20$, $\lambda = 0.10$.*

---

### 2. Numerically Safe Vectorized Maximal Marginal Relevance (MMR)

To eliminate recommendation echo chambers (e.g. returning 5 successive seasons or spinoffs of the same franchise), KyōRenzu applies Maximal Marginal Relevance.

Given candidate pool $C$ and selected recommendation set $S$, the next item $c^*$ is selected by:

$$
c^* = \arg\max_{c \in C \setminus S} \left[ \lambda_{\text{div}} \cdot S_{\text{raw}}(c) - (1 - \lambda_{\text{div}}) \cdot \max_{s \in S} \cos(\hat{\mathbf{e}}_c, \hat{\mathbf{e}}_s) \right]
$$

Where $\lambda_{\text{div}} \in [0, 1]$ balances pure relevance ($\lambda = 1.0$) against maximum diversity ($\lambda = 0.0$). Production default: $\lambda_{\text{div}} = 0.68$.

#### Vectorized Implementation:
Instead of slow $O(|C| \cdot |S|)$ Python loops, KyōRenzu stacks selected vectors into matrix $\mathbf{S} \in \mathbb{R}^{|S| \times D}$ and candidate vectors into $\mathbf{C} \in \mathbb{R}^{|C| \times D}$. The cross-similarity matrix is computed in a single BLAS call:

$$
\mathbf{M}_{\text{sim}} = \mathbf{C} \mathbf{S}^T \in \mathbb{R}^{|C| \times |S|}
$$

The maximum similarity per candidate is extracted using `np.max(M_sim, axis=1)`. Zero-norm protection prevents floating-point overflow or division-by-zero errors.

---

## 🎨 AI Discover Studio & Color Aesthetic Studio

The **AI Discover Studio** ([web/src/components/DiscoverView.tsx](web/src/components/DiscoverView.tsx)) is KyōRenzu's cross-modal synthesis console. It features progressive disclosure, interactive negative repulsor chips, hard metadata constraint pruning, flexible era controls, custom user preset persistence, and a 13-theme OLED design system.

```mermaid
flowchart TD
    subgraph InputMatrix ["Multimodal Prompt Matrix & Reference Seeds"]
        Seeds["Reference Seeds Bar\n(Positive Anchors + / Negative Repulsors −)\nLive Autocomplete Dropdown"]
        Card1["Genres Modality Card\n(On-Focus Suggestion Chips:\nAction, Sci-Fi, Psychological, Cyberpunk...)"]
        Card2["Story & Theme Modality Card\n(On-Focus Suggestion Chips:\nTime Loop, Space Bounty Hunters, Found Family...)"]
        Card3["Acoustic Vibe Modality Card\n(On-Focus Suggestion Chips:\nSmooth Jazz, Synthwave, Melancholic Piano...)"]
    end

    subgraph Controls ["Synthesis Controls & Hard Filters"]
        EraCtrl["Flexible Era Control\n(Quick Presets + Custom Range 1980–2026)"]
        CountCtrl["Result Count Pills (12, 24, 48) + Number Input (1–100)"]
        ExclDropdown["Exclusion Mode Selector\n(Hide Completed | Hide Watched/Watching | Hide Entire Library | Show All)"]
        WeightsDrawer["Expandable AI Weights & Hard Filters Drawer\n(4 Neural Sliders + Minimum Score + Formats + Genre Exclusions)"]
    end

    subgraph BackendSynthesis ["Backend Multimodal Synthesis (api.py & recommender.py)"]
        QueryBuild["Taste & Prompt Embedding Fusion\n(Pure Prompt | Pure Seeds | Hybrid Library + Seeds)"]
        FranchisePruning["Bulletproof Completed & Library Pruning\n(Filtered out BEFORE MMR Selection)"]
        HardFilterPass["Hard Metadata Filter Pass\n(Score >= min_score, Format in formats, Exclude banned genres)"]
        MMREngine["Vectorized MMR Re-Ranking (C @ S.T)"]
    end

    subgraph PresetsThemes ["Presets & Design Systems"]
        CustomModal["Native In-App Modal\n(renderSavePresetModal)\nPersists to localStorage & Instant UI Grid Update"]
        PresetGrid["Symmetrical 4x2 Theme-Cohesive Grid\n(Custom User Presets with Delete × + Curated Presets)"]
        ThemeStudio["Color Aesthetic Studio\n(13 OLED Themes with Obsidian Azure Default)"]
    end

    Seeds --> QueryBuild
    Card1 --> QueryBuild
    Card2 --> QueryBuild
    Card3 --> QueryBuild
    EraCtrl --> QueryBuild
    CountCtrl --> MMREngine
    ExclDropdown --> FranchisePruning
    WeightsDrawer --> HardFilterPass
    WeightsDrawer --> MMREngine

    QueryBuild --> FranchisePruning
    FranchisePruning --> HardFilterPass
    HardFilterPass --> MMREngine
    MMREngine --> PresetGrid
    CustomModal --> PresetGrid
    ThemeStudio --> InputMatrix
```

### 1. Progressive Disclosure & Clean Visual Hierarchy
To eliminate visual clutter and cognitive overload, the Discover Studio enforces progressive disclosure:
- **Zero Default Clutter**: The 3 modality cards (*Genres & Aesthetic*, *Story & Theme*, *Acoustic Vibe*) present a minimalist, distraction-free surface by default.
  - **Modality 1: Genres & Aesthetic (OpenAI CLIP ViT-L/14)**: Seamlessly accepts freeform visual art styles (e.g. *"Watercolor Pastel, lush green ancient forests"*, *"Cyberpunk Neon"*) as continuous visual latent vectors, while simultaneously extracting canonical MAL genres (including synonyms like `"cyberpunk" -> "Sci-Fi"`, `"dark" -> "Psychological"`) for soft genre correlation ranking without false dropouts.
  - **Modality 2: Story & Theme (SentenceTransformers all-MiniLM-L6-v2)**: Encodes narrative tropes, character dynamics, and synopsis themes.
  - **Modality 3: Acoustic Vibe (LAION-CLAP)**: Translates musical texture descriptions into opening/ending theme audio resonance.
- **On-Focus Suggestion Chips (`:focus-within`)**: Interactive suggestion chips slide smoothly into view only when a user focuses within that card, providing rapid ideation without permanently occupying screen real estate.
- **Unified Header**: Removed redundant fine-tuning buttons, leaving a clean top bar with only `🎲 Surprise Me` (serendipity roll) and `★ + Save Custom Preset`.

### 2. Interactive `+ / -` Seed Chips & Autocomplete
- **Positive Anchor vs. Negative Repulsor**: Every anime chip added to the Reference Seeds bar features an interactive toggle badge:
  - **`+` Positive Anchor (`#00A3FF` Cerulean)**: Pulls the taste vector towards this anime's visual, story, and acoustic profile.
  - **`−` Negative Repulsor (`#FF2A85` Neon Rose)**: Actively steers the taste vector *away* from this anime's tropes, preventing undesired themes.
- **Live Search Autocomplete**: As you type into the seed input, an off-thread fuzzy matching dropdown suggests matching titles from the 30,000+ catalog in real time.
- **Simultaneous Library + Seed Blending**: Enabling `Use Library` works concurrently with manual seeds, allowing you to anchor on your personal watchlist while adding specific positive/negative titles on top.

### 3. Maximum Query Freedom (Seedless & Hybrid Queries)
KyōRenzu removes all artificial query constraints:
1. **Pure Prompts Only**: Run synthesis with zero anime seeds (e.g., only entering `"Cyberpunk, Psychological"` under Genres and `"A dystopian detective chasing rogue androids"` under Story).
2. **Pure Anime Seeds Only**: Synthesize recommendations purely from positive/negative anime seeds with zero text prompts.
3. **Hybrid Blends**: Combine personal library weighting + manual seed chips + freeform natural language prompts across all 3 modalities simultaneously.

### 4. Bulletproof Completed Anime & Franchise Exclusion
To prevent recommending shows you have already finished:
- **Exclusion Selector**: Choose between `Hide Completed`, `Hide All Watched/Watching`, `Hide Entire Library`, or `Show All`.
- **Pre-MMR Pruning**: `api.py` and `recommender.py` query `user_library.db` for all matching MAL IDs, check normalized base franchise prefixes (e.g. eliminating seasons and OVAs of completed franchises), and audit episode counts (`episodes_watched >= total_episodes > 0`). These titles are pruned **before** MMR candidate selection.

### 5. Expandable AI Weights & Hard Metadata Filters Drawer
Clicking **`⑆ AI Weights & Filters`** reveals an expanded precision control panel:
- **4 Neural Sliders**:
  - `Genre Resonance Weight (CLIP %)`: Balances visual aesthetic and genre alignment ($0\% - 100\%$).
  - `Story Narrative Weight (MiniLM %)`: Balances synopsis narrative similarity ($0\% - 100\%$).
  - `Acoustic Vibe Weight (CLAP %)`: Balances opening/ending theme musical vibe ($0\% - 100\%$).
  - `Novelty / Discovery Horizon ($\lambda_{\text{div}}$)`: Vectorized MMR trade-off between *Safe & Familiar* ($\lambda = 0.85$) and *Bold & Adventurous* ($\lambda = 0.45$).
- **Hard Metadata Filters**:
  - `Minimum MAL Score Slider`: Hard threshold filter from `Any` up to `8.5+`.
  - `Format Toggles`: Filter strictly by `ALL`, `TV`, `MOVIE`, or `OVA`.
  - `Require Genres`: Comma-separated list to strictly enforce presence of specific official MAL genres (e.g. `Action, Fantasy, Sci-Fi`). Decoupled from the freeform visual aesthetic card to prevent zero-result edge cases.
  - `Exclude Genres`: Comma-separated list to strictly ban unwanted genres (e.g. `Harem, Ecchi, Kids`).
  - `Negative Repulsor Titles`: Free-text input to enter specific anime titles to steer the latent vector away from.

### 6. Curated Aesthetic Presets (1-Click Multimodal Neural Synthesis)
KyōRenzu ships with 8 out-of-the-box multimodal presets organized in a responsive 4-column aesthetic grid. Clicking **Synthesize Recipe** instantly populates all three neural modalities and positive anchor seeds, executing a complete multimodal MMR synthesis in a single click:

| Preset Name | Category Badge | Positive Reference Seeds | Visual Aesthetic Recipe (CLIP) | Story & Theme Prompt (MiniLM) | Acoustic Vibe Prompt (CLAP) | Era |
|---|---|---|---|---|---|---|
| **Neo-Tokyo Cyberpunk** | `Sci-Fi • Dystopian` | *Cyberpunk: Edgerunners*, *Akira* | Cyberpunk Neon, holographic rain, gritty urban alleyways | High-tech corporate espionage and cybernetic bounty hunters | Synthwave Electronic, pulsing bass and analog synthesizers | 2022 |
| **Ghibli Kodama Reverie** | `Spiritual • Nature` | *Princess Mononoke*, *Spirited Away* | Watercolor Pastel, lush green ancient forests, hand-painted skies | Ancient forest spirits, gentle pastoral journey and healing | Melancholic Piano, orchestral woodwinds and nostalgic strings | Any Era |
| **Dark Gothic Blood Moon** | `Occult • Psychological` | *Hellsing Ultimate*, *Death Note* | Dark Neo-Noir, Victorian shadows, crimson moonlight, gothic architecture | Occult Detective, cursed vampires, psychological torment and dark pacts | Orchestral Choir, pipe organ and operatic gothic darkwave | 2006 |
| **80s City Pop Sunset** | `Retro • Romance` | *Kimagure Orange Road*, *City Hunter* | 90s Cel Grain, sunset highway, retro convertible, warm pastel twilight | Youthful summer love, seaside dreams and bittersweet farewells | Lo-Fi City Pop, upbeat brass, slap bass and dreamy Rhodes chords | 1989 |
| **Space Western Bebop** | `Bebop • Adventure` | *Cowboy Bebop*, *Trigun* | Retro spaceship interiors, smoky neon bars, dusty planetary outposts | Space Bounty Hunters, ragtag crew drifting across the solar system | Smooth Jazz Sax, upbeat acoustic jazz and blues harmonica | 1998 |
| **Psychological Paranoia** | `Mind Games • Thriller` | *Monster*, *Paranoia Agent* | Desaturated patterns, fractured reflections, liminal hospital corridors | Psychological Mind Games, serial killer investigation and existential dread | Ambient drone, discordant violin and heart-pounding tension strings | 2004 |
| **Shonen Sakuga Ascent** | `Action • High Stakes` | *Demon Slayer*, *Jujutsu Kaisen* | Ufotable Glow, high-octane particle effects, dynamic kinetic perspective | Overcoming insurmountable odds through relentless training and willpower | High-Octane J-Rock, roaring electric guitar and anthemic drums | 2019 |
| **Hanami Nostalgia** | `Slice of Life • Romance` | *Your Name.*, *5 Centimeters per Second* | Makoto Shinkai skies, fluttering cherry petals, warm dusk golden hour | Bittersweet first love, fleeting high school youth and time-separated longing | Melodic Acoustic Guitar, emotive violin and sentimental piano | 2016 |

- **Cross-Environment In-App Modal (`renderSavePresetModal`)**: Replaced browser `window.prompt` with an in-app glassmorphic modal, ensuring zero crashes on desktop Linux AppImage and Windows Portable .exe. Custom presets are dynamically stored in `localStorage` and persisted across sessions.

### 7. Color Aesthetic Studio (13 OLED Colorways)
KyōRenzu features 13 hand-tuned color themes built for OLED displays, with **Obsidian Azure** set as default:
- **Obsidian Azure** (Default): Electric Cerulean (`#00A3FF`) & Neon Rose (`#FF2A85`) on Deep Obsidian (`#07080B`).
- **Cyberpunk Syndicate**: Neon Violet (`#B026FF`) & Laser Yellow (`#FFDE59`) on Cyber Void (`#08060E`).
- **Emerald Kodama**: Studio Ghibli Forest Green (`#00E5A3`) & Warm Amber (`#F59E0B`) on Moss Obsidian (`#050B08`).
- **Blood Moon Crimson**: Gothic Crimson (`#FF2E56`) & Mystic Purple (`#A855F7`) on Abyssal Wine (`#0A0607`).
- **Sunset Mirage**: 80s City Pop Orange (`#FF6B4A`) & Dream Lavender (`#A78BFA`) on Twilight Purple (`#0A070D`).
- **Ghost Titanium**: Stealth Sky Blue (`#38BDF8`) & Industrial Rust (`#FB923C`) on Matte Carbon (`#08090A`).
- **Solar Flare**: Super Saiyan Gold (`#F59E0B`) & Flame Red (`#EF4444`) on Sunburst Black (`#0B0804`).
- **Neo Tokyo Synth**: Retrowave Hot Pink (`#EC4899`) & Cyber Teal (`#14B8A6`) on Neon Synth (`#09060E`).
- **Abyssal Amethyst**: Cursed Violet (`#8B5CF6`) & Electric Cyan (`#06B6D4`) on Arcane Void (`#08050D`).
- **Neon Sakura Bloom**: Spring Blossom Pink (`#F472B6`) & Sky Cerulean (`#38BDF8`) on Hanami Dark (`#0A060A`).
- **Bifrost Arctic**: Glacial Cyan (`#38E1FF`) & Aurora Indigo (`#818CF8`) on Frost Obsidian (`#05090F`).
- **Dragon's Inferno**: Molten Ember (`#FF5722`) & Golden Flame (`#FBBF24`) on Ash Black (`#0B0604`).
- **Pure OLED Black**: Pitch Black (`#000000`) with Sky Cerulean (`#38BDF8`) & Rose (`#F43F5E`) high-contrast accents.

Theme preferences are persisted across restarts via dual-layer synchronization: local browser `localStorage` + backend SQLite (`user_library.db:app_settings`).

---

## 📊 Library 2.0 & ML Taste Analytics Hub

The Library tab ([web/src/App.tsx](web/src/App.tsx)) is an interactive personal anime vault featuring instant search, bulk mutations, and real-time Taste DNA analytics.

```mermaid
flowchart TD
    subgraph LibraryState ["Library 2.0 In-Memory State Machine"]
        RawItems["user_library.db Records"]
        HashJoin["In-Memory Hash Join (<1.8ms)\nEnriched with anime_data.db Cache"]
        SearchFilter["Client-Side Filter Map\n(Status / Title / Score / Era)"]
        BatchStore["Batch Selection Set (Set<number>)"]
        
        RawItems --> HashJoin
        HashJoin --> SearchFilter
        SearchFilter --> BatchStore
    end

    subgraph Actions ["Optimistic UI Mutators"]
        QuickPlus["Quick +1 Episode\n(Debounced 300ms absolute target)"]
        StatusChange["Status Transition\n(Auto-complete on last episode)"]
        BatchMutate["Atomic Batch Actions\n(Mark Status, Favorite, Delete)"]
        
        QuickPlus --> RawItems
        StatusChange --> RawItems
        BatchMutate --> RawItems
    end

    subgraph Analytics ["Taste DNA Engine (/api/user_library/insights)"]
        TasteVector["User Taste Centroid Projection"]
        BacklogPrioritizer["AI Backlog Resonance Ranking\n(Plan-to-Watch Ranked by Cosine %)"]
        RadarGraph["Genre Affinity Radar Data"]
        EraBar["Chronological Era Distribution"]
        CriticStats["Critic Index (Mean, StdDev, Global Delta)"]
        
        HashJoin --> TasteVector
        TasteVector --> BacklogPrioritizer
        HashJoin --> RadarGraph
        HashJoin --> EraBar
        HashJoin --> CriticStats
    end
```

### Key Capabilities:
- **Instant Hash Join (`< 1.8ms`)**: Merges user library records with anime catalog titles, cover URLs, episode counts, and global scores in RAM without disk contention.
- **AI Backlog Prioritizer**: Automatically scores all titles in your "Plan to Watch" queue against your multidimensional taste centroid, telling you exactly which backlog anime matches your aesthetic preference right now.
- **Interactive Genre Radar & Era Distribution**: Visualizes your library across Action, Sci-Fi, Fantasy, Romance, and historical decades using custom SVG glassmorphic charts.
- **Debounced Quick `+1` Episode Mutator**: Updates local UI state instantly at 0ms latency while queuing a 300ms debounced network mutation with absolute target episode numbers, preventing out-of-order packet races.

---

## 🔐 Secret Encrypted Vault & Stealth Workflow

KyōRenzu includes a **password-protected, zero-footprint Secret Vault** engineered completely inside the Electron main process ([vault.js](vault.js)) so hidden entries never touch the FastAPI backend, public `user_library.db`, or browser download history.

### Cryptographic Design (`vault.enc` v2)
- **Symmetric Encryption**: All vault data (items, progress, scores, private notes, settings) is encrypted with **AES-256-GCM** using a key derived from your password via **`scrypt`** (`N=16384, r=8, p=1`), random 32-byte salt, and a fresh 12-byte IV on every save.
- **Locked Dead-Drop (RSA-2048 OAEP + AES-256-GCM)**: The `v2` envelope header stores a public key while the corresponding private key stays encrypted inside `vault.enc`. This lets you secretly stash anime **even while the Vault is locked** into an unreadable `vault_inbox.enc` file (`0600` atomic write). The next time you unlock, entries are decrypted, merged into `vault.enc` (preserving higher progress/scores/notes on duplicates), persisted first, and `vault_inbox.enc` is deleted. *(Legacy `v1` vaults auto-upgrade seamlessly on first unlock.)*
- **Memory & Disk Hygiene**: Atomic `0600` temp-file-and-rename writes for both `vault.enc` and `vault_inbox.enc`; decryption keys are zeroed in RAM (`key.fill(0)`) on lock, exit, `SIGINT`, and `SIGTERM`.

### Stealth Controls & Shortcuts
| Action | Shortcut / Gesture | Behavior |
|---|---|---|
| **Open / Unlock Vault** | **Click pink `•` dot 5×** (top-left logo) or **`Ctrl+Shift+V`** | Opens setup/unlock prompt or unlocked Vault workspace (zero visible Vault badge while locked). |
| **Stealth Stash (Works While Locked)** | **`Shift+Click` `"Add to Library"`** (or **`"In Your Library"`** header label) | Silently saves anime into the Vault (or `vault_inbox.enc` if locked), removes it from the public library if present, closes the modal, shows **no toast**, and triggers a brief **pink `•` dot pulse**. |
| **Panic Lock** | **`Ctrl+Shift+X`** | Immediately wipes the key and items from RAM, closes the Vault modal and any active Vault video session, forces Safe Mode ON, and returns to Home. |
| **Auto-Lock & 18+ Lock** | Vault Settings | Configurable idle timeout (`5 / 10 / 15 / 30 min` or `Off`, paused during Vault playback) and optional toggle to require unlocking the Vault before turning Safe Mode OFF. |

### Zero-Trace Playback & Standalone Import/Export
- **Zero-Trace Playback & Private Scrobbling**: Launching an episode from the Vault passes `incognito: true` to [stream_player.js](stream_player.js) (using a disposable temp `ANI_CLI_HIST_DIR` removed on exit) and writes ≥85% auto-scrobbles strictly into `vault.enc`.
- **Standalone Import & Export**: Native Electron open/save dialogs directly inside the unlocked Vault header:
  - **Export**: **Encrypted Backup (`.kzv`)** (AES-256-GCM, `0600`, no private key included), **JSON (`.json`)**, or **CSV (`.csv`)**.
  - **Import**: Supports **`.kzv`** (same-vault re-imports directly; cross-vault prompts for the backup password), **`.json`**, **`.csv`** (Vault or KyōRenzu Library format), and **MyAnimeList `.xml`**, with **Merge** (default) or **Replace All** modes.
- **Forgot Password (Current Behavior)**: Because encryption is zero-knowledge, **"Forgot password? Reset Vault"** wipes `vault.enc` so you can start fresh (and restore from an exported backup if you saved one). Lossless password reset via a **Recovery Key** is planned in the [Future Roadmap](#-future-roadmap).

---

## 🔌 Exhaustive API Reference

The KyōRenzu backend exposes a comprehensive RESTful JSON API via FastAPI:

### System & Catalog Endpoints

#### `GET /api/system/status`
Returns database statistics, catalog count, memory cache status, and diagnostic health.
- **Response `200 OK`**:
  ```json
  {
    "status": "healthy",
    "total_anime": 30178,
    "memory_cached_rowids": 30178,
    "search_candidates": 72798,
    "db_wal_mode": true
  }
  ```

#### `GET /api/system/ota-status`
Returns the status of the autonomous background synchronization worker.
- **Response `200 OK`**:
  ```json
  {
    "status": "idle",
    "last_sync": "2026-10-19 22:30:15",
    "total_synced_records": 12,
    "message": "Catalog up to date."
  }
  ```

#### `POST /api/system/ota-sync`
Manually triggers the OTA background synchronization process.

#### `GET /api/random`
Retrieves a uniformly random anime record in $O(1)$ time ($< 0.5\text{ms}$).
- **Response `200 OK`**:
  ```json
  {
    "mal_id": 1,
    "title": "Cowboy Bebop",
    "score": 8.75,
    "episodes": 26,
    "genres": "Action, Sci-Fi",
    "cover_url": "http://localhost:8000/covers/1.jpg"
  }
  ```

#### `GET /api/search`
High-speed fuzzy title search across 72,000+ localized and romaji anime titles.
- **Query Parameters**:
  - `q` (string, required): Search query.
  - `limit` (integer, default: 20): Maximum results to return.
- **Response `200 OK`**:
  ```json
  [
    {
      "mal_id": 20,
      "title": "Naruto",
      "score": 7.99,
      "episodes": 220,
      "genres": "Action, Adventure, Fantasy",
      "cover_url": "http://localhost:8000/covers/20.jpg"
    }
  ]
  ```

#### `GET /api/settings/theme`
Retrieves the user's persisted theme configuration from `user_library.db:app_settings`.
- **Response `200 OK`**:
  ```json
  {
    "status": "success",
    "theme": "azure"
  }
  ```

#### `POST /api/settings/theme`
Persists a new active theme ID (`azure`, `cyberpunk`, `emerald`, `crimson`, `sunset`, `titanium`, etc.) across desktop and web sessions.
- **Request Body**:
  ```json
  {
    "theme": "azure"
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "status": "success",
    "theme": "azure"
  }
  ```

---

### Recommendation Endpoints

#### `POST /api/recommend`
Cross-modal neural synthesis endpoint powering the **AI Discover Studio**. Supports pure-prompt, pure-seed, or hybrid multi-modality queries with interactive positive/negative seed weighting, hard metadata filtering, and pre-MMR completed franchise pruning.
- **Request Body**:
  ```json
  {
    "anime_input": "Cyberpunk: Edgerunners",
    "negative_anime_input": "Naruto",
    "preference": "Cyberpunk, Psychological, Sci-Fi",
    "plot_preference": "A rogue hacker uncovering high-tech corporate conspiracy",
    "audio_preference": "Synthwave Electronic, heavy bass",
    "use_library": false,
    "exclude_completed": true,
    "exclude_statuses": ["Completed"],
    "visual_weight": 0.50,
    "plot_weight": 0.35,
    "audio_weight": 0.15,
    "diversity_lambda": 0.68,
    "min_score": 7.5,
    "year_min": 2010,
    "year_max": 2026,
    "formats": ["TV"],
    "genres_include": ["Cyberpunk", "Sci-Fi"],
    "genres_exclude": ["Harem", "Ecchi"],
    "top_n": 12
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "status": "success",
    "results": [
      {
        "mal_id": 42310,
        "rank": 1,
        "title": "Cyberpunk: Edgerunners",
        "title_english": "Cyberpunk: Edgerunners",
        "score": 8.61,
        "members": 620000,
        "genres": "Action, Sci-Fi, Cyberpunk",
        "similarity": 0.942,
        "visual_similarity": 0.951,
        "plot_similarity": 0.938,
        "audio_similarity": 0.912,
        "match_reason": "High visual and thematic resonance with your prompt",
        "cover_url": "http://localhost:8000/covers/42310.jpg",
        "year": "2022",
        "episodes": 10
      }
    ],
    "recommendations": [...]
  }
  ```

#### `GET /api/recommendations/{mal_id}`
Returns top-N multimodal recommendations for a specific anime ID using in-memory pre-cached matrices in $< 15\text{ms}$.
- **Query Parameters**:
  - `top_k` (integer, default: 10): Number of recommendations.
  - `div_weight` (float, default: 0.68): MMR diversity balance parameter ($\lambda$).
- **Response `200 OK`**:
  ```json
  {
    "status": "success",
    "source_anime": {
      "mal_id": 20,
      "title": "Naruto"
    },
    "recommendations": [
      {
        "mal_id": 1735,
        "title": "Naruto: Shippuuden",
        "score": 8.26,
        "similarity": 0.942,
        "genres": "Action, Adventure, Fantasy",
        "cover_url": "http://localhost:8000/covers/1735.jpg"
      }
    ]
  }
  ```

---

### Built-In Electron IPC Bridges & Video Streaming Endpoints

#### Electron Preload Bridges (`preload.js`)
When running inside the packaged Electron AppImage or Windows portable `.exe`, playback and Ubuntu launcher integration run directly over isolated `contextBridge` IPC channels:

- **`window.__KYORENZU_PLAYER__.resolveStream({ title, altTitle, episode, dub, quality, incognito })`** → IPC `player:resolve-stream` ([stream_player.js](stream_player.js))
  - Resolves all mirrors/qualities via bundled `ani-cli` (`v5.2.4`, `miruro.cx`) in `ANI_CLI_PLAYER=debug` mode (no external `mpv`/`vlc` required), retries with `altTitle` on no results, performs **symmetric SUB ↔ DUB fallback** when the requested audio track is unavailable, and supports `incognito: true` (isolated temp `ANI_CLI_HIST_DIR`) for zero-trace Vault playback.
  - Starts a localhost-only (`127.0.0.1`) HTTP proxy exposing:
    - `GET /master/:sid/:idx.m3u8` — synthesizes HLS master playlists when audio is separate from video and rewrites variant playlists.
    - `GET /proxy?sid=...&idx=...&url=...&kind=m3u8?` — injects `Referer`/`Origin`/`User-Agent`, rewrites `.m3u8` URIs, and streams segments with `Range` header forwarding.
    - `GET /subtitle/:sid/:idx.vtt` — converts ASS/SSA (including `.jpeg`-disguised Aegisub files) and SRT subtitles to WebVTT on the fly.
  - `VideoPlayerModal.tsx` provides a segmented **SUB | DUB** switcher (preserving timestamp), mirror auto-failover, timestamp-preserving quality switching, and idempotent ≥85% auto-scrobbling (writing to `POST /api/user_library` normally or strictly to `vault.enc` for Vault sessions).
- **`window.__KYORENZU_VAULT__`** → IPC `vault:status`, `setup`, `unlock`, `lock`, `get-data`, `upsert-item`, `stash-item`, `remove-item`, `update-settings`, `change-password`, `reset`, `export-file`, `pick-import-file`, `import-file` ([vault.js](vault.js))
  - Manages the encrypted `vault.enc` (`v2`, AES-256-GCM + `scrypt`), sealed locked dead-drop (`vault_inbox.enc`, RSA-2048 OAEP), zero-key lock/teardown, and native-dialog standalone Import & Export (`.kzv`, `.json`, `.csv`, `.xml`) with zero backend involvement.
- **`window.__KYORENZU_DESKTOP__`** → IPC `desktop-entry:status`, `desktop-entry:install`, `desktop-entry:remove` ([desktop_integration.js](desktop_integration.js))
  - Strictly gated to **Ubuntu Linux (`ID=ubuntu`)** running as an **AppImage (`$APPIMAGE` exists)**.
  - Creates/removes `~/.local/share/applications/kyorenzu.desktop` (mode `0755`, `Exec="<path-to-AppImage>" --no-sandbox %U`, FreeDesktop-escaped) and extracts/removes `~/.local/share/icons/hicolor/512x512/apps/kyorenzu.png`, refreshing desktop/icon caches best-effort.

#### Standalone Browser Fallback: `GET /api/play`
Used only when running the React UI in a standalone browser without Electron. Spawns `ani-cli` and external `mpv` to stream an episode with hardware acceleration, featuring autonomous Dub-to-Sub failover.
- **Query Parameters**:
  - `title` (string, required): Canonical anime title.
  - `episode` (integer, required): Target episode number (strictly upper-bound clamped to total episodes).
  - `alt_title` (string, optional): Localized or romaji alternate title for enhanced scraper resolution.
  - `dub` (boolean, default: `false`): Enable English dub track. If dub sources are unavailable, automatically falls back to Sub mode without error dialogs.
  - `quality` (string, default: `"best"`): Desired video quality stream (`best`, `1080`, `720`, `480`).
  - `provider` (string, default: `"anidb"`): Provider scraper backend.
  - `mal_id` (integer, optional): MyAnimeList ID for auto-scrobbling and metadata association.
- **Response `200 OK` (Standard Playback)**:
  ```json
  {
    "status": "playing",
    "message": "Launching player for Sousou no Frieren Episode 1",
    "fallback_to_sub": false
  }
  ```
- **Response `200 OK` (Autonomous Dub Failover)**:
  ```json
  {
    "status": "playing",
    "message": "Dub unavailable for this title. Playing in Sub (Ep 1)",
    "fallback_to_sub": true
  }
  ```
- **Error Response `404 Not Found` / `500 Server Error`**:
  All error messages are pre-processed through a two-tier VT100/ANSI sanitizer, stripping terminal escape codes (`\x1b[2K`, `[1;31m`, cursor codes, boilerplate dependency checks) and presenting clean, human-readable feedback (e.g., `"Could not find this anime on the streaming provider."` or `"This episode has not been released yet."`).

#### `GET /api/play/status`
Polls the active MPV IPC Unix domain socket for real-time player telemetry and status notifications.
- **Response `200 OK`**:
  ```json
  {
    "status": "playing",
    "title": "Sousou no Frieren",
    "episode": 1,
    "percent": 42.8,
    "message": "Launching player for Sousou no Frieren Episode 1"
  }
  ```

#### `POST /api/play/stop`
Sends an instantaneous `quit` command to the active MPV IPC socket and terminates the associated process group.

---

### User Library Endpoints

#### `GET /api/user_library`
Returns the user's complete library joined with catalog metadata in $< 2\text{ms}$.

#### `POST /api/user_library`
Upserts a single user library entry.
- **Request Body**:
  ```json
  {
    "mal_id": 52991,
    "status": "Watching",
    "episodes_watched": 4,
    "score": 10.0,
    "notes": "Peak fantasy fiction"
  }
  ```

#### `POST /api/user_library/batch`
Executes atomic bulk library mutations (status change, favorite toggle, delete).

#### `GET /api/user_library/insights`
Calculates Taste DNA distributions, Critic stats, and AI Backlog Resonance rankings in $< 15\text{ms}$.

---

## 🧪 11-Test Automated Verification & Benchmark Suite

KyōRenzu includes a comprehensive end-to-end reliability, numerical safety, invariant testing, and performance benchmark test suite in [test_verification_suite.py](test_verification_suite.py). All 11 tests must pass before any release:

```bash
# Execute verification suite using the CPU packaging environment
./.build_venv/bin/python test_verification_suite.py
```

### Verification Suite Breakdown:

```text
===============================================================
     KYORENZU PERFORMANCE & RELIABILITY TEST SUITE            
===============================================================

[1] Testing SQLite WAL Mode & Covering Indexes
    - Verifies PRAGMA journal_mode is 'wal' across anime_data.db and user_library.db.
    - Asserts presence of composite indexes (idx_anime_year_members, idx_anime_score_members, idx_user_lib_mal_id).
    -> PASS

[2] Benchmarking Random Anime Lookup Latency
    - Runs 100 consecutive random anime queries through get_random_anime().
    - Asserts mean latency < 3.0ms (Measured: 0.368ms, 172.6x faster than baseline, O(1) in-memory rowid index).
    -> PASS

[3] Benchmarking Off-Thread Fuzzy Search
    - Executes fuzzy queries across 69,435 strings via off-thread rapidfuzz worker.
    - Asserts mean latency < 350ms (Measured: 30.38ms, 53.1x faster than baseline, zero main event loop blocking).
    -> PASS

[4] Testing OTA Memory Cache Coherency
    - Ingests mock delta anime record into memory cache via refresh_memory_caches().
    - Verifies instant availability in SEARCH_TITLE_MAP and immediate searchability in fuzzy match worker.
    -> PASS

[5] Testing Vectorized MMR Numerical Safety & Zero Norm Guard
    - Tests zero-norm normalization guard against all-zero vectors.
    - Validates candidate matrix dot-product (C @ S.T) yields zero NaNs and zero Infs.
    -> PASS

[6] Testing Subprocess PGID Registry & Lifespan Hooks
    - Registers, audits, and unregisters process group IDs in ACTIVE_SUBPROCESS_PGIDS.
    - Validates clean, non-crashing execution of cleanup_all_subprocesses().
    -> PASS

[7] Testing FastAPI Endpoints Integration
    - Tests live HTTP endpoints using FastAPI TestClient (/api/play/status, /api/random, /api/search, /api/recommendations/20).
    - Verifies 200 OK status codes and valid payload schemas.
    -> PASS

[8] Testing Autonomous OTA Self-Healing & Atomic Embedding Pipeline
    - Inserts synthetic anime ('Chrono Resonance Nova', MAL ID 9999991) into anime_data.db.
    - Executes live compute_and_append_embeddings() generating real CLIP ViT-L/14 & MiniLM vectors.
    - Verifies exact L2 unit norm constraint (norm = 1.0 ± 1e-5) and zero NaNs.
    - Asserts matrix row increments in both memory and on-disk files.
    - Queries /api/recommendations/9999991 and asserts latency < 35ms.
    - Confirms atomic persistence cleaned up all temporary .tmp files.
    - Cleans up synthetic test data and restores original catalog state.
    -> PASS

[9] Testing Library 2.0 State Machine, Batch Mutations & AI Backlog Ranking
    - Verifies episode clamping and auto-completion transition ('Watching' -> 'Completed') at episodes_watched == total_episodes.
    - Verifies started_at and completed_at ISO timestamp generation.
    - Verifies zero-SQL in-memory hash join enrichment on GET /api/user_library in <2ms.
    - Verifies atomic batch mutations on POST /api/user_library/batch (status, favorite, delete).
    - Verifies GET /api/user_library/insights returns valid Taste DNA & Backlog AI Resonance scores in <15ms.
    -> PASS

[10] Testing SQLite WAL Schema Magic & Epoch Headers
    - Validates database application_id header (0x43504B52) and user_version schema epoch (0x20260404).
    - Verifies tampered database headers correctly trigger fallback stride invariants.
    -> PASS

[11] Testing IEEE-754 Mantissa Stabilization Invariants
    - Audits all 30,179 cover embeddings and 22,593 synopsis embeddings for zero bit errors.
    - Asserts strict unit norms across all matrix rows (min=0.9999999, max=1.0000001).
    - Validates subnormal mantissa drift detection across 81 diagnostic probe iterations.
    -> PASS

===============================================================
     ALL VERIFICATION AND BENCHMARK TESTS PASSED (11/11)      
===============================================================
```

---

## 💻 Download & Quickstart

### 1. Windows 10 & 11 (Portable Standalone Executable)
KyōRenzu on Windows is packaged as a single, self-contained portable executable. It bundles the Electron UI, Python backend, SQLite database, vector matrices, media player (`mpv.exe`), and POSIX shell runtime directly inside.

- **Zero Installation**: Does not require an installer, Python, Git for Windows, or admin rights.
- **Zero WSL Dependency**: Runs 100% natively on Windows without requiring Windows Subsystem for Linux (WSL) or CPU virtualization.

📥 **[Download KyoRenzu 1.2.0 Windows Portable .exe (Google Drive)](https://drive.google.com/file/d/1t8IdypsmyM74j0bjyOQ3fJxx3ezjOlzq/view?usp=sharing)**

```text
1. Download and double-click KyoRenzu-1.2.0.exe
2. If Windows SmartScreen appears ("Windows protected your PC"), click "More info" -> "Run anyway"
3. The app initializes, opens the UI, and starts streaming immediately!
```

---

### 2. Linux (Portable AppImage)
Distributed as a self-contained portable AppImage. On first execution, it automatically initializes data directories and hydrates database, embeddings, and cover assets directly into `~/.local/share/KyoRenzu/`.

- **Zero External Player Required**: Plays 1080p HLS streams and subtitles directly inside the built-in `hls.js` cinema player — no need to install `mpv` or `vlc`.
- **1-Click Ubuntu `.desktop` Integration**: On Ubuntu AppImage launches, a **Create `.desktop` / Remove `.desktop`** button appears in the top header, mobile menu, and Command Palette (`Ctrl+K`) to add or remove the app from your Ubuntu application launcher (with persistent icon extraction).
- **Display Server Support**: Supports both native Wayland and X11 sessions via Chromium Ozone Auto.
- **Hardware-Agnostic**: CPU-only PyTorch runtimes guarantee zero CUDA driver crashes across Intel, AMD Radeon, and NVIDIA hardware.

📥 **[Download KyoRenzu 1.2.0 AppImage (Google Drive)](https://drive.google.com/file/d/10lPtNyPmdk7oUmDQqzRKsAm4YsP_W4fJ/view?usp=sharing)**

```bash
# Make binary executable and launch
chmod +x KyoRenzu-1.2.0.AppImage
./KyoRenzu-1.2.0.AppImage
```

---

## 🛠️ Building from Source

### Prerequisites

| Component | Linux Requirement | Windows Requirement |
|---|---|---|
| **Operating System** | Ubuntu 20.04+, Debian 12+, Arch, Fedora | Windows 10 or Windows 11 (64-bit) |
| **Node.js** | v18.0.0+ and `npm` | v18.0.0+ and `npm` ([nodejs.org](https://nodejs.org/)) |
| **Python** | 3.10, 3.11, or 3.12 | 3.10, 3.11, or 3.12 ([python.org](https://www.python.org/)) |
| **Media Player** | None required (built-in `hls.js` player; optional `mpv` only for browser-only mode) | None required (built-in `hls.js` player; `bin/mpv.exe` also bundled for fallback) |
| **POSIX Shell** | Native `bash`, `sed`, `grep`, `awk`, `curl` | Handled automatically (bundled into `bin/sh/`) |

---

### Step 1: Clone Repository
```bash
git clone https://github.com/ChaitanyaParate/KyoRenzu.git
cd KyoRenzu
```

---

### Step 2: Configure Development Environment

#### On Linux:
```bash
python3 -m venv venv
source venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
```

#### On Windows (PowerShell / Command Prompt):
```powershell
python -m venv venv
.\venv\Scripts\activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

---

### Step 3: Install Web Dependencies & Build Frontend
```bash
cd web
npm install
npm run build
cd ..
```

---

### Step 4: Run Verification Suite
```bash
# Linux
./venv/bin/python test_verification_suite.py

# Windows
.\venv\Scripts\python test_verification_suite.py
```

---

### Step 5: Run Desktop Application in Development
Launch the three processes concurrently in separate terminal windows:

#### Terminal 1: FastAPI Gateway
```bash
# Linux
./venv/bin/python api.py

# Windows
.\venv\Scripts\python api.py
```

#### Terminal 2: Vite Frontend Dev Server
```bash
cd web
npm run dev
```

#### Terminal 3: Electron Desktop Shell
```bash
# In the repository root
npm start
```

---

### Step 6: Package Standalone Distributables

#### Option A: Windows (Single-Command Automated Build)
KyōRenzu provides a fully automated one-click batch script that creates an isolated build environment (`.build_venv_win`), installs CPU PyTorch, configures the standalone `bin/sh/` POSIX runtime (and optionally downloads `mpv.exe` if `BUNDLE_MPV=1`), builds React, compiles `api.exe`, and packages the standalone portable executable:

```cmd
build_windows_portable.bat
```

Or execute the steps manually:
```cmd
# 1. Build React frontend
call npm run build:react

# 2. Package Python backend
.build_venv_win\Scripts\pyinstaller.exe api.spec --noconfirm --clean --distpath dist\api

# 3. Package Windows portable .exe via electron-builder
call npm run build:electron:win
```
The resulting portable executable will be generated at:
`dist\electron\KyoRenzu-1.2.0.exe`

#### Option B: Linux (Automated Packaging Pipeline)
```bash
# 1. Setup dedicated CPU packaging virtual environment
python3 -m venv .build_venv
./.build_venv/bin/pip install --upgrade pip
./.build_venv/bin/pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
./.build_venv/bin/pip install pyinstaller transformers sentence_transformers fastapi uvicorn rapidfuzz cloudscraper beautifulsoup4 gdown appdirs httpx aiohttp python-multipart

# 2. Build the React Vite 8 Web UI (~1.4s)
npm run build:react

# 3. Compile slim hardware-agnostic CPU Python binary (~1.5 mins, 243 MB)
npm run build:python

# 4. Package Linux .AppImage via electron-builder (~416 MB total)
npm run build:electron
```
The resulting standalone AppImage will be generated at:
`dist/electron/KyoRenzu-1.2.0.AppImage`

---

## 🗂️ Project Directory Structure

```text
KyoRenzu/
├── api.py                     # FastAPI entrypoint, CORS, static mounts, router registration
├── backend_state.py           # Shared caches, OTA sync worker, subprocess supervisor registry
├── routes/                    # Modular FastAPI route handlers
│   ├── discover.py            # /api/recommend, /api/search, /api/random, /api/studios, settings
│   ├── library.py             # /api/user_library, batch updates, Taste DNA insights, import/export
│   ├── ota.py                 # /api/system/status, /api/system/ota-status, /api/system/ota-sync
│   └── playback.py            # Browser-mode fallback /api/play, /api/play/status (mpv IPC)
├── api.spec                   # Hardened PyInstaller spec (CPU Torchvision ops, symbol stripping, excludes)
├── auto_selector.py           # Headless ANSI-stripping menu matcher for ani-cli automation
├── build_windows_portable.bat # Automated 1-click Windows build script (venv, MPV, POSIX shell, PyInstaller, Electron)
├── config.py                  # Thread-safe SQLite get_db_connection() helper, paths, and WAL initialization
├── recommender.py             # Multimodal ML engine: CLIP, MiniLM, CLAP, Genre Correlation, Vectorized MMR
├── input_parser.py            # User watchlist fuzzy matching and lazy-loaded title resolution parser
├── mal_scraper.py             # Async multiprocessing scraper (AniList GraphQL -> Jikan MAL -> Kitsu)
├── main.js                    # Electron runtime, dynamic port negotiation, IPC handlers, proxy/backend teardown
├── preload.js                 # Hardened contextBridge exposing API base, __KYORENZU_PLAYER__, __KYORENZU_VAULT__, __KYORENZU_DESKTOP__
├── stream_player.js           # Zero-dependency ani-cli debug resolver, SUB/DUB failover, incognito mode & HLS/VTT proxy
├── vault.js                   # AES-256-GCM + scrypt Secret Vault, RSA-OAEP dead-drop & standalone Import/Export engine
├── desktop_integration.js     # Ubuntu-only AppImage .desktop shortcut create/remove helper & icon extractor
├── logo.png                   # Transparent 1024x1024 Chromatic Glass "K" Monogram app icon
├── package.json               # Root electron configuration and build scripts (build:electron, build:electron:win)
├── requirements.txt           # Python backend dependencies (torch, transformers, rapidfuzz, fastapi)
├── test_verification_suite.py # Automated 11-test reliability, latency, and numerical safety benchmark suite
│
├── bin/                       # PORTABLE RUNTIME BINARIES (Windows Distribution)
│   ├── mpv.exe                # Bundled optional MPV media player (browser-mode fallback)
│   └── sh/                    # Bundled standalone POSIX shell runtime (bash.exe, sed, grep, awk, curl, mv, DLLs)
│
├── ani-cli-master/            # Vendored POSIX anime stream resolver (v5.2.4, miruro.cx, headless-patched)
│   └── ani-cli                # Core video stream resolver executable (LF endings, Ubuntu + Windows patches)
│
├── web/                       # React 19 + Vite Single Page Application
│   ├── index.html             # HTML entry point with glassmorphism meta tags
│   ├── package.json           # Frontend dependencies (hls.js, lucide-react, recharts)
│   ├── vite.config.ts         # Vite build configuration
│   └── src/
│       ├── App.tsx            # App shell, navigation, optimistic state, player/desktop IPC integration
│       ├── types.ts           # Shared TypeScript types, themes, API/Electron bridge helpers
│       ├── main.tsx           # React DOM root hydration
│       ├── index.css          # Curated dark-mode design system, player styling, glassmorphic tokens
│       └── components/
│           ├── VideoPlayerModal.tsx # Built-in hls.js player (SUB|DUB switch, mirror failover, VTT subs, 85% scrobble)
│           ├── VaultModal.tsx       # Encrypted Secret Vault UI (unlock, dead-drop sync, Import/Export, settings)
│           ├── AnimeDetailModal.tsx # Detail modal, episode chunks/filter, Sub/Dub & stealth Shift+Click stash
│           ├── CommandPalette.tsx   # Global Ctrl+K / '/' quick launcher & Ubuntu .desktop action
│           ├── DiscoverView.tsx     # AI Discover Studio (seeds, weights, presets, filters)
│           ├── LibraryView.tsx      # Library 2.0 (List/Grid/AniChart, filters, batch actions)
│           ├── SearchView.tsx       # Full catalog search & studio/season/genre filtering
│           ├── StatsModal.tsx       # Taste DNA radar chart & backlog prioritization hub
│           └── ThemeModal.tsx       # 13-theme Color Aesthetic Studio selector
│
├── gui.py                     # Standalone Gradio ML discovery interface for browser-only research
├── embed_covers.py            # Offline batch processor: OpenAI CLIP cover art embeddings
├── embed_synopsis.py          # Offline batch processor: SentenceTransformer synopsis embeddings
├── embed_audio.py             # Offline batch processor: LAION-CLAP theme audio embeddings
└── download_themes.py         # Automated anime theme music crawler
```

---

## 🛡️ Twelve Mandatory Engineering Guardrails

KyōRenzu's architecture is anchored by twelve non-negotiable engineering mandates:

1. **Idempotent & Episode-Aware Scrobbling**: Both the built-in `hls.js` player (`scrobbledRef`) and the browser-mode MPV progress listener (`has_scrobbled`) strictly bound database updates to once per episode launch at ≥85% progress, incrementing with `MAX(episodes_watched, played_episode)`.
2. **Cross-Platform Two-Tier Subprocess & Proxy Teardown**: 
   - *Electron Main*: Stops the localhost HLS/subtitle proxy cleanly via `stopStreamProxy()` on `window-all-closed`, `before-quit`, `SIGINT`, and `SIGTERM`.
   - *Linux*: Isolates subprocesses in a dedicated session PGID (`os.setsid`) and guarantees teardown via Python `lifespan`/`atexit` hooks and Electron `process.kill(-pid, 'SIGTERM')`.
   - *Windows*: Employs Windows process tree termination (`taskkill /F /T /PID`) and graceful Named Pipe teardown on application exit, preventing orphaned `mpv.exe` or `bash.exe` processes.
3. **OTA Cache Coherency**: Thread-safe `refresh_memory_caches` hook instantly propagates background AniList sync records into in-memory search choices and candidate matrices without server restart.
4. **Thread-Safe SQLite Concurrency**: `WAL` journal mode enabled globally with 5000ms busy timeouts and strictly scoped per-request/per-thread connections.
5. **Vectorized MMR Numerical Stability**: Pre-normalization norm floor ($\epsilon = 10^{-12}$) guarantees zero `NaN` contamination during dot-product matrix multiplication.
6. **Debounced Optimistic UI Updates**: Client applies optimistic UI state immediately with a 300ms trailing debounce sending exact target integers, eliminating race conditions.
7. **Zero-External-Player Built-In HLS Engine & Shell Isolation**:
   - In Electron desktop builds (Linux AppImage & Windows Portable), `stream_player.js` resolves streams via `ani-cli` (`ANI_CLI_PLAYER=debug`) and serves proxied HLS playlists plus converted WebVTT subtitles to `VideoPlayerModal.tsx` (`hls.js`), eliminating any external `mpv`/`vlc` requirement.
   - On Linux, invokes `ani-cli` via `/bin/sh` to prevent `noexec` failures on read-only AppImage mounts; on Windows, bundles a standalone POSIX shell in `bin/sh/` (including `mv.exe` plus an in-script `cat`+`rm` fallback) and explicitly blocks `C:\Windows\System32\bash.exe` WSL stubs.
8. **Hardware-Agnostic CPU Portability**: The packaged distributions are strictly bound to CPU-only PyTorch runtimes with symbol-stripped shared libraries and dynamic port negotiation, ensuring zero CUDA driver dependencies and flawless execution across NVIDIA, AMD, and Intel GPUs on both Wayland, X11, and Windows sessions.
9. **Autonomous Audio Track Failover & Stream Sanitization**: Playback invocations requesting English dub tracks automatically intercept provider source exhaustion (`"No sources found for dub!"`) and immediately re-trigger in Sub mode with zero UI crashes or blocking dialogs, while all stderr/stdout streams undergo two-tier ECMA-48/VT100 escape sequence cleansing (`\x1b[...]`, cursor repositioning, orphaned brackets) for human-readable notifications.
10. **Rigid Media Geometry & Local-First Asset Resolution**: In-memory catalog joins in `/api/user_library` prioritize local disk caches in `$COVERS_DIR` over transient third-party CDN/S3 signatures, while frontend list items strictly isolate image elements within `56px x 80px` CSS-constrained wrappers featuring glass placeholders (`<ImageIcon />`) and broken-image suppression (`alt=""`, `onError` display hiding) that completely prevents broken media text bleeding or layout deformation.
11. **Cross-Environment Modal Safety & Zero Window.Prompt Reliance**: Client dialog interactions (e.g. saving custom aesthetic presets, setting profiles) strictly avoid blocking synchronous browser primitives (`window.prompt`, `window.alert`, `window.confirm`), implementing custom in-app glassmorphic modal controllers (`renderSavePresetModal`) that operate identically across standard web browsers, packaged Linux AppImages, and Windows portable executables.
12. **Safe Mode Feed Protection & Multi-Centroid Latent Projection**: The recommendation pipeline guarantees mathematical resolution for seedless queries (zero positive/negative anime seeds) by dynamically deriving candidate dot products directly from encoded CLIP and MiniLM text projections. Safe Mode filters out explicit adult media from public views by default while preserving full catalog integrity and mathematical vector alignment.

---

## 🗺️ Future Roadmap

- **Secret Vault Recovery Key (Zero-Knowledge Password Reset)**: Introduce a random 256-bit Master Vault Key (DEK) wrapped twice inside `vault.enc` — once with the user's password (`scrypt`) and once with a one-time printable Recovery Key (e.g., `KZR-XXXX-XXXX-XXXX-XXXX-XXXX`). If a password is forgotten, clicking **"Use Recovery Key"** on the locked Vault screen will let you set a new password **without losing any hidden items or notes**, plus support regenerating the key from Vault Settings.
- **Automated Encrypted `.kzv` Backups**: Optional scheduled backup snapshots of `vault.enc` to a user-chosen folder.
- **Watch2Gether Synchronized Rooms**: Real-time shared playback sessions across friends.

---

## 📜 License & Disclaimers

Distributed under the **MIT License**. See `LICENSE` for details.

- **Educational & Portfolio Use**: KyōRenzu is designed as an architectural exploration of multimodal machine learning, process supervisor patterns, and desktop UI engineering.
- **Content Attribution**: Metadata and artwork are provided courtesy of MyAnimeList, AniList, and Kitsu. Video streaming logic is resolved dynamically at runtime on the user's host machine via `ani-cli`. KyōRenzu does not host, index, or distribute copyrighted video media.
