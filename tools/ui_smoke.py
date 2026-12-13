import sys, json, subprocess, time, os
from playwright.sync_api import sync_playwright
import pathlib
ROOT=str(pathlib.Path(__file__).resolve().parent.parent)  # run from anywhere: python tools/ui_smoke.py (needs: pip install playwright; playwright install chromium)
srv=subprocess.Popen([sys.executable,'-m','http.server','8765','--directory',ROOT],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(1)
SIZES={'desktop':(1440,900),'laptop':(1024,700),'tablet':(768,1024),'phone_land':(812,375),'phone':(390,844),'small':(360,640)}
os.makedirs('shots',exist_ok=True)
errs=[]
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    for name,(w,h) in SIZES.items():
        pg=b.new_page(viewport={'width':w,'height':h})
        pg.on('console',lambda m,n=name: errs.append((n,m.type,m.text)) if m.type in('error','warning') else None)
        pg.on('pageerror',lambda e,n=name: errs.append((n,'pageerror',str(e))))
        pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(800)
        # title screen: start a new game
        btns=pg.locator('.splash:not([hidden]) .sp-menu .btn')
        labels=[btns.nth(i).inner_text() for i in range(btns.count())]
        if name=='desktop': pg.screenshot(path=f'shots/{name}_title.png')
        pg.locator('.splash:not([hidden]) .sp-menu .btn',has_text='New Game').first.click() if 'New Game' in ' '.join(labels) else btns.first.click()
        pg.wait_for_timeout(600)
        info=pg.evaluate('''()=>({sw:document.documentElement.scrollWidth,iw:innerWidth,sh:document.documentElement.scrollHeight,ih:innerHeight,
          cv:(c=>c?[c.clientWidth,c.clientHeight]:null)(document.querySelector('#map-area canvas')),
          tabs:[...document.querySelectorAll('#tabs button')].map(b=>{const r=b.getBoundingClientRect();return [b.dataset.tab,Math.round(r.width),Math.round(r.height),r.right<=innerWidth+1&&r.bottom<=innerHeight+1]}),
          panel:(p=>{const r=p.getBoundingClientRect();return [Math.round(r.width),Math.round(r.height),getComputedStyle(p).display]})(document.querySelector('#panel')),
          font:getComputedStyle(document.querySelector('.town-name')||document.body).fontFamily.slice(0,30)})''')
        print(name,(w,h),json.dumps(info))
        pg.screenshot(path=f'shots/{name}_map.png')
        # open the Town tab, then others, take screenshots
        for t in ['town','inventory','news','fleet','holdings','schedule']:
            pg.locator(f'#tabs [data-tab="{t}"]').click(); pg.wait_for_timeout(250)
            if name in('desktop','phone','phone_land') : pg.screenshot(path=f'shots/{name}_{t}.png')
        pg.close()
    b.close()
finally:
    srv.terminate()
print('console problems:',len(errs))
for e in errs[:20]: print(e)
