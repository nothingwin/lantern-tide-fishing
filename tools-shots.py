#!/usr/bin/env python3
"""Render the 4 staged screenshots at 1024x640 via headless Chromium."""
import glob, os, subprocess, sys, time, signal
from PIL import Image

ROOT = os.path.dirname(os.path.abspath(__file__))
CHROME = glob.glob(os.path.expanduser(
    "~/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell"))[0]
NAMES = {1: "1-legendary-reel.jpg", 2: "2-title-shop.jpg",
         3: "3-perfect-cast.jpg", 4: "4-results.jpg"}

server = subprocess.Popen(["node", "serve.ts", "--port", "18099"], cwd=ROOT,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    time.sleep(1.2)
    for n, name in NAMES.items():
        png = f"/tmp/lantern-shot{n}.png"
        subprocess.run([CHROME, "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
                        "--window-size=1024,640", "--virtual-time-budget=4000",
                        f"--screenshot={png}",
                        f"http://localhost:18099/?shot={n}&seed=1"],
                       check=True, capture_output=True, timeout=60)
        img = Image.open(png).convert("RGB")
        assert img.size == (1024, 640), (name, img.size)
        out = os.path.join(ROOT, "screenshots", name)
        img.save(out, quality=88)
        print(name, os.path.getsize(out), "bytes")
finally:
    server.send_signal(signal.SIGTERM)
