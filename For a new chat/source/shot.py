from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for w in(390,700,1200):
        g=b.new_page(viewport=dict(width=w,height=900)); er=[]; g.on('pageerror',lambda e:er.append(str(e)))
        g.route('**/fonts.g*/**',lambda r:r.abort()); g.goto('file:///home/claude/guide/site/index.html'); g.evaluate("document.querySelectorAll('img').forEach(i=>i.loading='eager')"); g.wait_for_timeout(900)
        print(w,g.evaluate("[document.documentElement.scrollWidth,document.body.scrollHeight,[...document.images].filter(i=>!i.naturalWidth).length]"),er)
        print(g.evaluate("[...document.querySelectorAll('main *,header *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&!e.closest('pre,.tw')).slice(0,5).map(e=>e.outerHTML.slice(0,90))"))
        g.add_style_tag(content='nav{position:static!important}'); g.screenshot(path=f'img/full{w}.png',full_page=True)
