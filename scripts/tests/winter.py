"""One hosted Chrome page exercises the shipped season buttons, locomotion, sculpture and save."""
import json
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright


def play(page, url, out):
    errors = []
    powder = []
    hero = []
    page.on("response", lambda response: hero.append(response.status) if response.url.endswith("/goat_hero.glb") else None)
    page.on('response', lambda response: powder.append(response.status) if 'wind-packed-snow' in response.url else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and
            ("Shader Error" in m.text or "VALIDATE_STATUS" in m.text) else None)
    page.add_init_script("""(()=>{const old=Promise.prototype.catch;Promise.prototype.catch=function(h){
      this.then(s=>{if(s?.view?.game && s.menu && s.dispose){window.session=s;Promise.prototype.catch=old}},()=>{});
      return old.call(this,h)}})()""")

    def boot():
        page.wait_for_function("window.session?.game && session.view", timeout=120000)
        page.evaluate("() => {window.g=session.game; window.v=session.view}")
        page.wait_for_function("v.world.group.getObjectByName('hoofington-library-models').userData.ready",
                               timeout=120000)

    def action(name):
        page.locator('[data-action="' + name + '"]').press("Enter", timeout=60000)

    def shot(name):
        page.screenshot(path=out/(name+".jpg"), type="jpeg", quality=92)

    def sample():
        return page.evaluate("""async () => {
          const frames=[], ms=[]; let prev;
          for(let i=0;i<32;i++) {
            const t=await new Promise(requestAnimationFrame);
            if(i>=12){frames.push(v.perfStats.triangles);ms.push(t-prev)} prev=t;
          }
          return {min:Math.min(...frames),peak:Math.max(...frames),budget:v.perfStats.triangleBudget,
            medianFrameMs:ms.sort((a,b)=>a-b)[10],quality:v.currentSettings.graphics};
        }""")

    page.goto(url, wait_until="commit")
    boot()
    # Exercise the base season controls independently of the calendar-based festival.
    action("winterlight")
    settings = page.locator('[data-wl-action="settings"]')
    if settings.get_attribute("aria-expanded") == "false":
        settings.press("Enter")
    page.locator('[data-wl-mode="on"]').press("Enter")
    assert page.evaluate("""() => {
        const sites = g.winterlight.parcelSites;
        return g.winterlight.active && new Set(sites.map(p => p.id)).size === 50 &&
          sites.filter(p => p.odds).length === 10;
    }""")
    page.locator('[data-wl-mode="off"]').press("Enter")
    page.locator('[data-wl-focus="close"]').press("Enter")
    assert page.evaluate("g.season==='summer' && !!v.renderer.isWebGLRenderer")
    action("play")
    page.wait_for_function("v.characters.player.isReady && v.characters.player.variant === 'hero'", timeout=120000)
    assert 200 in hero, ("Player model request", hero)
    start = page.evaluate("v.characters.player.rig.mixer.time")
    profile = {"summer": sample()}
    assert page.evaluate("v.characters.player.rig.mixer.time") > start, "Player rig animation stalled"
    print("Verified animated goat_hero.glb and 50 Winterlight presents including 10 Snow Pal drops", flush=True)
    shot("01-summer-village")
    page.keyboard.press("Escape")
    page.get_by_role("tab", name="Modes").click()
    action("season")
    page.wait_for_function("g.season==='winter' && !v.paused && v.winter.root.visible")
    profile["winterVillage"] = sample()
    shot("02-winter-village")
    assert 200 in powder, ('Winter texture request',powder)
    assert page.evaluate("""() => {
      const snow=v.atmosphere.group.getObjectByName('island-flurries');
      return snow.visible && snow.geometry.drawRange.count>80 &&
        !v.atmosphere.group.getObjectByName('island-rain').visible &&
        !v.world.group.getObjectByName('island-meadow-and-wildflowers').visible;
    }""")

    # Set up the player on the same open stretch exercised by the Rapier regression.
    # The regular input sampler and simulation perform the walk and bleat.
    page.evaluate("""() => {g.teleport({x:65,y:6.97,z:127},0);v.alignCameraForPlay();v.input.yaw=0;
      for(let i=0;i<45;i++)g.step();}""")
    page.keyboard.down("w")
    try:
        movement = page.evaluate("""() => {
          const start=g.goat.torso.translation();
          for(let i=0;i<720 && g.snowGoats.packed<16;i++)g.step(v.input.sample(1/60,false));
          return {distance:Math.hypot(start.x-g.goat.torso.translation().x,start.z-g.goat.torso.translation().z),
            packed:g.snowGoats.packed, prints:g.snowGoats.serial};
        }""")
    finally:
        page.keyboard.up("w")
    assert movement["packed"] == 16 and movement["prints"] >= 16, movement
    coins = page.evaluate("g.rules.wallet.coins")
    page.keyboard.press("e")
    page.wait_for_function("g.snowGoats.sculptures.length===1 && v.winter.root.getObjectByName('snow-goat-1')",
                           timeout=40000)
    assert page.evaluate("g.rules.wallet.coins") == coins+25
    page.evaluate("v.input.yaw=.30")
    profile["snowGoat"] = sample()
    shot("03-snow-goat")
    page.evaluate("""() => {
      const x=24,z=-250, hit=g.physics.raycast({x,y:150,z},{x:0,y:-1,z:0},200,
        {predicate:c=>c.handle===g.colliders.terrain.handle});
      g.teleport({x,y:hit.point.y+.05,z},0);
      g.physics.time=370;v.alignCameraForPlay();v.input.yaw=0;v.input.pitch=-.24;
    }""")
    profile["northernLights"] = sample()
    shot("04-northern-lights")
    page.keyboard.press("Escape")
    action("title")  # Explicit normal save before reloading the same tab.
    page.reload(wait_until="commit")
    boot()
    assert page.evaluate("g.season==='winter' && g.snowGoats.sculptures.length===1")
    action("season")
    page.wait_for_function("g.season==='summer' && !v.paused && !v.winter.root.visible")
    assert page.evaluate("!v.atmosphere.group.getObjectByName('island-flurries').visible")
    assert not errors,errors
    for name, row in profile.items():
        assert 1000 < row["peak"] <= row["budget"], (name,row)
    profile["movement"] = movement
    print(json.dumps(profile,indent=2),flush=True)
    (out/"winter-profile.json").write_text(json.dumps(profile,indent=2),encoding="utf-8")


if __name__ == "__main__":
    url,out=sys.argv[1],Path(sys.argv[2])
    out.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="chrome",args=["--enable-webgl","--ignore-gpu-blocklist","--enable-unsafe-swiftshader"])
        try:
            page=browser.new_page(viewport={"width":1100,"height":680})
            try:
                play(page,url,out)
            except Exception:
                print("Winter diagnostics",page.evaluate("""() => window.g && ({season:g.season,
                  at:g.goat.torso.translation(),packed:g.snowGoats.packed, note:g.snowGoats.message(g.physics.time),
                  buildings:v.world.group.getObjectByName('hoofington-library-models')?.userData, screen:session.menu.screen})"""),flush=True)
                page.screenshot(path=out/"diagnostic.jpg",type="jpeg")
                raise
        finally:
            browser.close()
