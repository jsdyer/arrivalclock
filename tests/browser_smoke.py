"""Drive real source examples in Chromium at a GitHub Pages subpath."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import csv
import io
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

def exercise(p):
    p.set_default_timeout(13500)
    p.locator('#arrival strong').wait_for()
    assert p.inner_text('#arrival strong')=='22,525'
    assert '357,632' in p.inner_text('#record') and '15.9%' in p.inner_text('#ratio')
    assert p.locator('#drawing path').count()==108
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    p.locator('#bars button').nth(6).click()
    assert p.inner_text('#arrival strong')=='21,840'
    p.select_option('#map-time','7')
    assert p.inner_text('#arrival strong')=='22,525'
    p.fill('#latlon','44.648, -63.575')
    p.click('#locate button')
    assert p.input_value('#area')=='2050009.00' and p.inner_text('#arrival strong')=='900'
    assert 'place=2050009.00' in p.url
    p.fill('#latlon','1,2')
    p.click('#locate button')
    assert 'No match' in p.inner_text('#located')
    p.click('#zoomout');p.click('#zoomin');p.click('#fit')
    p.fill('#query','0132.09')
    p.locator('#rank button').click()
    assert p.inner_text('#arrival strong')=='Suppressed'
    p.click('#return')
    p.select_option('#region','933')
    p.wait_for_function("document.querySelector('#location').textContent==='Vancouver'")
    p.select_option('#time','8')
    assert p.inner_text('#arrival strong')=='112,030'
    p.reload()
    p.locator('#arrival strong').wait_for()
    assert '1,807,829' in p.inner_text('#record')
    with p.expect_download() as download:
        p.click('#download')
    rows=list(csv.reader(io.StringIO(download.value.path().read_text())))
    assert len(rows)==17 and any('1807829'in r and '112030'in r for r in rows)
    p.select_option('#mode','12')
    assert 'Public transit' in p.inner_text('#ratio')
    p.click('#share')
    p.wait_for_function("!document.querySelector('#copy').hidden || document.querySelector('#share').textContent.includes('Copied')")
    assert p.locator('#deep').get_attribute('href')=='#place=933&mode=12&time=8'
    if p.is_visible('#copy'):
        assert p.input_value('#copy').endswith('#place=933&mode=12&time=8')
    p.click('#play')
    p.click('#map-play')
    assert 'Play' in p.inner_text('#play')
    p.select_option('#time','15')
    assert p.locator('#scene').get_attribute('data-shift')=='night'
    p.locator('#evidence summary').click()
    assert p.locator('#breakdown tr').count()==16
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')

def main():
    screenshots=ROOT/'browser-checks'
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        shutil.copytree(ROOT/'dist',Path(temp)/'arrivalclock')
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=temp))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as pw:
                b=pw.chromium.launch()
                for width in (320,1280):
                    page=b.new_page(viewport={'width':width,'height':880})
                    errors=[]
                    page.on('pageerror',lambda e:errors.append(str(e)))
                    page.goto(f'http://127.0.0.1:{server.server_port}/arrivalclock/')
                    page.locator('#arrival strong').wait_for()
                    page.screenshot(path=str(screenshots/f'{width}.png'),full_page=True)
                    exercise(page)
                    assert not errors,errors
                    page.close()
                    print('Passed arrival and map checks',width,flush=True)
                b.close()
        finally:
            server.shutdown()

if __name__=='__main__':
    main()
