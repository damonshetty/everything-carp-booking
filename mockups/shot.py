import glob,os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  b=p.chromium.launch(executable_path="/usr/bin/google-chrome")
  for f in sorted(glob.glob("*.html")):
    n=f[:-5]
    for tag,w,h in [("phone",390,844),("desktop",1280,800)]:
      pg=b.new_page(viewport={"width":w,"height":h},device_scale_factor=2 if tag=="phone" else 1)
      pg.goto("file://"+os.path.abspath(f)); pg.screenshot(path=f"shots/{n}-{tag}.png",full_page=True); pg.close()
  b.close()
