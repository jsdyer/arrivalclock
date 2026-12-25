"""Drive real source examples in Chromium at a GitHub Pages subpath."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import csv
import os
import io
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

def challenge(p):
    p.set_default_timeout(13500)
    p.locator('#options button').first.wait_for()
    assert 'Halifax' in p.inner_text('#question')
    assert p.locator('#options button').count()==8
    assert p.is_hidden('#columns') and p.is_hidden('#rush-source')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.locator('#options button').nth(5).press('Enter')
    assert '30 minutes off' in p.inner_text('#question')
    assert '30 minutes later' in p.inner_text('#prompt')
    assert '1,595' in p.inner_text('#readouts')
    assert '19,470' in p.inner_text('#readouts')
    assert '357,633' in p.inner_text('#receipts')
    assert p.url.endswith('#place=205&mode=12&time=8&compare=2&view=peak')
    p.click('#rush-share')
    p.wait_for_function("!document.querySelector('#rush-copy').hidden || document.querySelector('#rush-share').textContent.includes('Copied')")
    p.reload()
    p.locator('#columns').wait_for()
    assert 'The morning peaks' in p.inner_text('#question')
    p.locator('#columns button').nth(5).click()
    assert '1,325' in p.inner_text('#readouts')
    assert '19,470' in p.inner_text('#legend')
    assert p.locator('#laneB').evaluate("n=>n.style.transform")=='scaleX(1)'
    assert p.locator('#readouts a').nth(1).get_attribute('href')=='#place=205&mode=2&time=7'
    p.click('#morning-play')
    p.wait_for_function("document.querySelector('#readouts').textContent.includes('5:30–5:59 am')")
    p.click('#morning-play')
    assert 'Play' in p.inner_text('#morning-play')
    p.click('#another')
    p.locator('#options').wait_for()
    assert 'Vancouver' in p.inner_text('#question')
    p.locator('#options button').last.click()
    assert 'Right on time' in p.inner_text('#question')
    assert '14,895' in p.inner_text('#readouts')
    assert 'against=205' in p.url
    p.click('#reverse')
    assert '30 minutes earlier' in p.inner_text('#prompt')
    p.select_option('#areaA','2050009.00')
    p.select_option('#modeA','19')
    p.click('#new-round')
    p.locator('#options button').nth(4).click()
    assert 'Right on time' in p.inner_text('#question')
    assert '7:00–7:29 am' in p.inner_text('#prompt')
    assert '8:00–8:29 am' in p.inner_text('#prompt')
    p.select_option('#areaA','2050132.09')
    p.click('#new-round')
    assert 'Suppressed' in p.inner_text('#prompt')
    assert not p.is_visible('#options')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.select_option('#regionA','933')
    p.select_option('#modeA','2')
    p.click('#compare')
    assert '82,820' in p.inner_text('#prompt')
    p.locator('#receipts td a').first.click()
    p.locator('#arrival strong').wait_for()
    assert '9,675' in p.inner_text('#arrival strong')
    p.click('#rush-tab')
    p.locator('#options').wait_for()
    p.click('#give-up')
    assert '82,820' in p.inner_text('#prompt')
    p.click('a[href="#map"]')
    p.locator('#drawing path').first.wait_for()
    assert p.input_value('#region')=='933'
    p.goto(p.url.split('#')[0]+'#place=205&mode=1&time=7')
    p.wait_for_function("document.querySelector('#arrival strong')?.textContent==='22,525'")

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
                b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
                for width in (320,1280):
                    page=b.new_page(viewport={'width':width,'height':880})
                    errors=[]
                    page.on('pageerror',lambda e:errors.append(str(e)))
                    page.goto(f'http://127.0.0.1:{server.server_port}/arrivalclock/')
                    page.locator('#options').wait_for()
                    page.screenshot(path=str(screenshots/f'{width}.png'),full_page=True)
                    challenge(page)
                    exercise(page)
                    assert not errors,errors
                    page.close()
                    print('Passed challenge, arrival and map checks',width,flush=True)
                b.close()
        finally:
            server.shutdown()

if __name__=='__main__':
    main()
