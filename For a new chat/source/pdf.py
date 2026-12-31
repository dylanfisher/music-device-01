from playwright.sync_api import sync_playwright
import urllib.parse
B='/home/claude/guide/Visor project/'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    g=b.new_page(viewport=dict(width=1000,height=1300)); g.route('**/fonts.g*/**',lambda r:r.abort()); g.goto('file://'+urllib.parse.quote(B+'Build guide/Visor build guide.html')); g.wait_for_timeout(1200)
    g.evaluate("document.querySelectorAll('a[href]').forEach(a=>{if(a.href.startsWith('file:')&&!a.getAttribute('href').startsWith('#'))a.removeAttribute('href')})")  # local links would put this computer's folder path in the PDF
    g.pdf(path=B+'Visor build guide.pdf',format='Letter',print_background=True,margin=dict(top='14mm',bottom='14mm',left='13mm',right='13mm'),scale=.8)
    q=b.new_page(viewport=dict(width=1200,height=800)); er=[]; q.on('pageerror',lambda e:er.append(str(e))); q.route('https://**',lambda r:r.abort()); q.goto('file://'+urllib.parse.quote(B+'3D views/Visor synth rendering.html')); q.wait_for_timeout(6000); q.screenshot(path='img/rend.png'); print('rendering errors',er)

    q=b.new_page(viewport=dict(width=1200,height=800)); er=[]; q.on('pageerror',lambda e:er.append(str(e))); q.route('https://**',lambda r:r.abort()); q.goto('file://'+urllib.parse.quote(B+'3D views/Visor wiring in 3D.html')); q.wait_for_timeout(5000); print('wiring errors',er,q.evaluate("document.querySelectorAll('#stage canvas').length"))
