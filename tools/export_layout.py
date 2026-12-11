import asyncio, os, json
from playwright.async_api import async_playwright
NM='/home/claude/game3d/node_modules'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width':800,'height':400})
        async def route(r):
            u=r.request.url
            if 'cdn.jsdelivr.net/npm/three@0.170.0/' in u: await r.fulfill(path=os.path.join(NM,'three',u.split('three@0.170.0/')[1]), content_type='application/javascript')
            elif 'cdn.jsdelivr.net/npm/cannon-es' in u: await r.fulfill(path=os.path.join(NM,'cannon-es/dist/cannon-es.js'), content_type='application/javascript')
            elif 'fontsource' in u: await r.fulfill(body='', content_type='text/css')
            else: await r.continue_()
        await pg.route('**/*', route)
        await pg.goto('http://localhost:8766/index.html')
        for i in range(90):
            await pg.wait_for_timeout(1000)
            if await pg.evaluate('window.__g && window.__g.screen'): break
        d = await pg.evaluate("(()=>{const W=window.__g.world; return {colliders:W.colliders, carSpecs:window.__g.carSpecs(), spawns:W.spawns, ramps:W.ramps};})()")
        json.dump(d, open('server/layout.json','w'), separators=(',',':'))
        print(len(d['colliders']), 'colliders')
        await b.close()
asyncio.run(main())
