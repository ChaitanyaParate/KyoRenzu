@echo off
setlocal enabledelayedexpansion

echo =====================================================================
echo  KyoRenzu Windows Portable .exe Single-Command Automated Builder
echo =====================================================================

REM Ensure Node.js is discoverable in PATH
if exist "C:\Program Files\nodejs" (
    set "PATH=C:\Program Files\nodejs;!PATH!"
)

REM Detect suitable Python executable (prefer py -3.11 or py -3 to avoid MSYS2 without pip)
set "PY_CMD=python"
py -3.11 --version >nul 2>&1
if not errorlevel 1 (
    set "PY_CMD=py -3.11"
) else (
    py -3 --version >nul 2>&1
    if not errorlevel 1 (
        set "PY_CMD=py -3"
    )
)

REM 1. Initialize Python Build Environment (.build_venv_win)
if not exist ".build_venv_win\Scripts\activate.bat" (
    echo [1/5] Creating dedicated Windows build venv: .build_venv_win using %PY_CMD%...
    %PY_CMD% -m venv .build_venv_win
    if errorlevel 1 (
        echo Error: Failed to create python virtual environment. Ensure Python is installed.
        exit /b 1
    )
) else (
    echo [1/5] Dedicated Windows build venv .build_venv_win already exists.
)

REM 2. Install CPU-only PyTorch, PyInstaller and Backend Dependencies
echo [2/5] Installing CPU-only PyTorch and backend requirements...
call .build_venv_win\Scripts\activate.bat
python -m pip install --upgrade pip
python -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
python -m pip install pyinstaller transformers sentence_transformers fastapi uvicorn rapidfuzz cloudscraper beautifulsoup4 gdown appdirs httpx aiohttp python-multipart

if errorlevel 1 (
    echo Error: Failed installing Python dependencies.
    exit /b 1
)

REM 2.5 Optional Portable MPV bundling (set BUNDLE_MPV=1 to include legacy browser-mode fallback)
if "%BUNDLE_MPV%"=="1" (
    if not exist "bin\mpv.exe" (
        echo [2.5/5] Downloading portable MPV media player for Windows packaging...
        if not exist "bin" mkdir bin
        python -c "import urllib.request, subprocess, os; url='https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/20261021/mpv-x86_64-20261021-git-e471496c56.7z'; req=urllib.request.Request(url, headers={'User-Agent':'Mozilla/5.0'}); open('mpv.7z','wb').write(urllib.request.urlopen(req).read()); subprocess.run(['tar','-xf','mpv.7z','-C','bin'], check=True); os.remove('mpv.7z')"
    )
) else (
    echo [2.5/5] Skipping mpv.exe download ^(Electron uses built-in hls.js player; set BUNDLE_MPV=1 to bundle legacy MPV fallback^).
)

REM 2.6 Ensure Standalone POSIX Shell Runtime is present in bin/ and bin/sh/
echo [2.6/5] Configuring standalone POSIX shell runtime in bin\sh...
if not exist "bin\sh" mkdir bin\sh
if not exist "bin\tmp" mkdir bin\tmp
if not exist "bin\sh\tmp" mkdir bin\sh\tmp

set "GIT_USR_BIN="
if exist "C:\Program Files\Git\usr\bin\bash.exe" (
    set "GIT_USR_BIN=C:\Program Files\Git\usr\bin"
) else if exist "C:\Program Files (x86)\Git\usr\bin\bash.exe" (
    set "GIT_USR_BIN=C:\Program Files (x86)\Git\usr\bin"
) else if exist "%LOCALAPPDATA%\Programs\Git\usr\bin\bash.exe" (
    set "GIT_USR_BIN=%LOCALAPPDATA%\Programs\Git\usr\bin"
)

if defined GIT_USR_BIN (
    echo Copying POSIX tools from !GIT_USR_BIN!...
    for %%F in (bash.exe sh.exe sed.exe grep.exe awk.exe gawk.exe cat.exe cut.exe tr.exe head.exe tail.exe wc.exe printf.exe find.exe sort.exe uniq.exe nl.exe which.exe uname.exe mkdir.exe base64.exe od.exe tput.exe rm.exe mv.exe date.exe sleep.exe msys-2.0.dll msys-pcre-1.dll msys-pcre2-8-0.dll msys-intl-8.dll msys-iconv-2.dll msys-gcc_s-seh-1.dll msys-readline8.dll msys-ncursesw6.dll msys-crypto-3.dll msys-ssl-3.dll msys-z.dll msys-zstd-1.dll msys-gmp-10.dll msys-mpfr-6.dll msys-psl-5.dll msys-idn2-0.dll msys-unistring-5.dll) do (
        if exist "!GIT_USR_BIN!\%%F" (
            if not exist "bin\sh\%%F" copy /y "!GIT_USR_BIN!\%%F" "bin\sh\" >nul
            if not exist "bin\%%F" copy /y "!GIT_USR_BIN!\%%F" "bin\" >nul
        )
    )
)
if exist "C:\Windows\System32\curl.exe" (
    if not exist "bin\sh\curl.exe" copy /y "C:\Windows\System32\curl.exe" "bin\sh\" >nul
    if not exist "bin\curl.exe" copy /y "C:\Windows\System32\curl.exe" "bin\" >nul
)
if not exist "bin\sh\bash.exe" (
    echo Error: bin\sh\bash.exe is missing. Please install Git for Windows from https://git-scm.com/download/win and rerun this script.
    exit /b 1
)

REM 3. Build React Frontend (Vite)
echo [3/5] Building React Frontend UI...
where npm >nul 2>&1
if errorlevel 1 (
    if exist "web\dist\index.html" (
        echo Warning: npm not found in PATH. Using pre-existing web\dist build.
    ) else (
        echo Error: Node.js and npm are required to build the frontend. Please install Node.js from https://nodejs.org/
        exit /b 1
    )
) else (
    if not exist "web\node_modules\.bin\vite.cmd" (
        echo Configuring React frontend dependencies for Windows...
        pushd web
        call npm install
        popd
        if errorlevel 1 (
            echo Error: npm install in web directory failed.
            exit /b 1
        )
    )
    call npm run build:react
    if errorlevel 1 (
        echo Error: Failed building React web frontend.
        exit /b 1
    )
)

REM 4. Package Python Backend into api.exe using PyInstaller
echo [4/5] Packaging Python backend into standalone api.exe via PyInstaller...
.build_venv_win\Scripts\pyinstaller.exe api.spec --noconfirm --clean --distpath dist\api
if errorlevel 1 (
    echo Error: PyInstaller build failed.
    exit /b 1
)

REM 5. Package Standalone Windows Portable .exe with Electron Builder
echo [5/5] Building Standalone Portable .exe via electron-builder...
where npm >nul 2>&1
if errorlevel 1 (
    echo Error: Node.js and npm are required for electron-builder to generate the portable .exe.
    echo Please install Node.js LTS from https://nodejs.org/ and rerun this script.
    exit /b 1
)

if not exist "node_modules\.bin\electron-builder.cmd" (
    echo Node dependencies were installed on Linux or are missing Windows binaries.
    echo Running npm install to configure Windows binaries...
    call npm install
    if errorlevel 1 (
        echo Error: npm install failed.
        exit /b 1
    )
)

call npm run build:electron:win
if errorlevel 1 (
    echo Error: electron-builder failed.
    exit /b 1
)

echo =====================================================================
echo  BUILD SUCCESSFUL!
echo  Portable Executable: dist\electron\KyoRenzu-1.1.0.exe
echo =====================================================================
