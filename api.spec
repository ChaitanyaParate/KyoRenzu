# -*- mode: python ; coding: utf-8 -*-
import sys
import os
import glob

# Collect torchvision CPU native binary extensions and companion libraries
tv_binaries = []

tv_dir = None
tv_libs_dir = None
try:
    import torchvision
    tv_dir = os.path.dirname(torchvision.__file__)
    parent_dir = os.path.dirname(tv_dir)
    possible_libs = os.path.join(parent_dir, "torchvision.libs")
    if os.path.exists(possible_libs):
        tv_libs_dir = possible_libs
except Exception:
    pass

if not tv_dir or not os.path.exists(tv_dir):
    candidates = glob.glob(os.path.join(SPECPATH, '.build_venv', '*', '*', 'site-packages', 'torchvision')) + \
                 glob.glob(os.path.join(SPECPATH, '.build_venv', 'Lib', 'site-packages', 'torchvision')) + \
                 glob.glob(os.path.join(SPECPATH, '.build_venv_win', '*', '*', 'site-packages', 'torchvision')) + \
                 glob.glob(os.path.join(SPECPATH, '.build_venv_win', 'Lib', 'site-packages', 'torchvision'))
    if candidates:
        tv_dir = candidates[0]
        tv_libs_dir = tv_dir + ".libs"

if tv_dir and os.path.exists(tv_dir):
    for pattern in ('*.so*', '*.pyd', '*.dll'):
        for f in glob.glob(os.path.join(tv_dir, pattern)):
            tv_binaries.append((f, 'torchvision'))

if tv_libs_dir and os.path.exists(tv_libs_dir):
    for pattern in ('*.so*', '*.dll'):
        for f in glob.glob(os.path.join(tv_libs_dir, pattern)):
            tv_binaries.append((f, 'torchvision.libs'))

from PyInstaller.utils.hooks import copy_metadata, collect_all

scipy_datas, scipy_binaries, scipy_hiddenimports = collect_all('scipy')
sklearn_datas, sklearn_binaries, sklearn_hiddenimports = collect_all('sklearn')

extra_pkg_binaries = []
for pkg in ['scipy', 'sklearn']:
    try:
        mod = __import__(pkg)
        pkg_dir = os.path.dirname(mod.__file__)
        parent = os.path.dirname(pkg_dir)
        for root, dirs, files in os.walk(pkg_dir):
            for f in files:
                if f.endswith(('.pyd', '.dll')):
                    full_p = os.path.join(root, f)
                    rel_dir = os.path.relpath(root, parent)
                    extra_pkg_binaries.append((full_p, rel_dir))
        libs_dir = os.path.join(parent, f"{pkg}.libs")
        if os.path.exists(libs_dir):
            for f in os.listdir(libs_dir):
                if f.endswith(('.dll', '.so', '.pyd')):
                    extra_pkg_binaries.append((os.path.join(libs_dir, f), f"{pkg}.libs"))
    except Exception:
        pass

meta_datas = []
for pkg in ['gdown', 'tqdm', 'regex', 'requests', 'packaging', 'filelock', 'huggingface_hub', 'safetensors', 'transformers', 'sentence_transformers']:
    try:
        meta_datas += copy_metadata(pkg)
    except Exception:
        pass

a = Analysis(
    ['api.py'],
    pathex=[],
    binaries=tv_binaries + scipy_binaries + sklearn_binaries + extra_pkg_binaries,
    datas=[('auto_selector.py', '.')] + meta_datas + scipy_datas + sklearn_datas,
    hiddenimports=[
        'PIL',
        'PIL.Image',
        'torch',
        'torchvision',
        'transformers',
        'sentence_transformers',
        'sentence_transformers.models',
        'huggingface_hub',
        'rapidfuzz',
        'cloudscraper',
        'bs4',
        'gdown',
        'appdirs',
        'uvicorn',
        'fastapi',
        'sqlite3',
        'httpx',
        'aiohttp',
        'multipart',
        'python_multipart',
        'backend_state',
        'routes',
        'routes.ota',
        'routes.discover',
        'routes.library',
        'routes.playback',
    ] + scipy_hiddenimports + sklearn_hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[
        'nvidia',
        'triton',
        'pandas',
        'matplotlib',
        'cv2',
        'gradio',
        'gradio_client',
        'numba',
        'llvmlite',
        'tkinter',
        '_tkinter',
        'IPython',
        'ipykernel',
        'jupyter',
        'tensorboard',
        'pytest',
    ],
    noarchive=False,
    optimize=0,
)

# Hardware-Agnostic CPU Filtering: Strip stray CUDA and test binaries
filtered_binaries = []
cuda_patterns = ('cuda', 'cublas', 'cudnn', 'curand', 'cusparse', 'cusolver', 'nvrtc', 'nvshmem', 'libtorch_cuda', 'test')
for name, path, typecode in a.binaries:
    base = name.lower()
    if 'torch_shm_manager' in base or 'scipy' in base or 'sklearn' in base:
        filtered_binaries.append((name, path, typecode))
        continue
    if any(pat in base for pat in cuda_patterns) and not ('noncuda' in base):
        continue
    if 'protoc' in base:
        continue
    filtered_binaries.append((name, path, typecode))
a.binaries = filtered_binaries

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='api',
    debug=False,
    bootloader_ignore_signals=False,
    strip=(sys.platform != "win32"),
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
