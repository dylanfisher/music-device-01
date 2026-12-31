from playwright.sync_api import sync_playwright as P
js=open('/home/claude/visor/three/package/build/three.min.js').read()
with P() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader'])
    g=b.new_page(viewport={'width':1280,'height':900}); e=[]; g.on('pageerror',lambda x:e.append(str(x)))
    g.route('**/three.min.js',lambda r:r.fulfill(body=js,content_type='text/javascript'));g.route('**/fonts.g*/**',lambda r:r.abort());g.goto('file:///home/claude/guide/wire/index.html')
    for i in range(10):
        g.wait_for_timeout(4500); g.locator('#stage').screenshot(path=f'img/w{i}.png')
        if i<9: g.click('#next')
    g.click('#prev');g.click('#prev');g.wait_for_timeout(3000);g.screenshot(path='img/wpage.png');g.set_viewport_size({'width':390,'height':844});g.wait_for_timeout(1500);print(g.evaluate('[document.documentElement.scrollWidth,innerWidth]'),e);g.screenshot(path='img/wmob.png',full_page=True)
