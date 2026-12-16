"""Review the actual WebGL player at gameplay distance and in close-up, locally or on Pages."""
import base64
import hashlib
import json
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

url, folder = sys.argv[1:3]
out = Path(folder)
out.mkdir(exist_ok=True, parents=True)


def review(page):
    errors, models = [], {}
    page.on("pageerror", lambda e: errors.append(str(e)[:500]))
    page.on("console", lambda m: errors.append(m.text[:500]) if m.type == "error" and
            ("Shader Error" in m.text or "VALIDATE_STATUS" in m.text) else None)
    def model(response):
        for name in ("goat_hero", "roman"):
            if response.url.split("?")[0].endswith("/"+name+".glb"):
                models[name] = response
    page.on("response", model)
    # The same session hook as the public winter playtest. No debug API in the shipped game.
    page.add_init_script("""(()=>{const old=Promise.prototype.catch;Promise.prototype.catch=function(h){
      this.then(s=>{if(s?.view?.game && s.menu && s.dispose){window.session=s;Promise.prototype.catch=old}},()=>{});
      return old.call(this,h)}})()""")
    page.goto(url, wait_until="commit")
    wait = lambda expr: page.wait_for_function(expr, timeout=120000)
    wait("window.session?.game && session.view")
    page.evaluate("""() => {
      window.g=session.game;window.v=session.view;window.player=v.characters.player;
      v.renderer.debug.checkShaderErrors=true;
      window.calls=[];
      const engine=session.audio, play=engine.play.bind(engine);
      engine.play=(sound,opts)=>{const ok=play(sound,opts);
        if(ok)calls.push([g.form,sound,opts?.actor]);return ok};
    }""")
    def photo(name):
        page.screenshot(path=out/(name+".jpg"), type="jpeg", quality=97, timeout=60000)
        print(name, page.evaluate("v.perfStats.playerRig"), flush=True)

    def closeup(name, angle, height, distance):
        data = page.evaluate("""([angle,height,distance])=>{
          const camera=v.camera.clone(), model=player.roman.model;
          const point=(x,y,z)=>model.localToWorld(model.position.clone().set(x,y,z));
          camera.position.copy(point(distance*Math.sin(angle),height+.07,distance*Math.cos(angle)));
          camera.lookAt(point(0,height,0)); camera.fov=32; camera.updateProjectionMatrix();
          const r=v.renderer, dims=[r.domElement.width,r.domElement.height], ratio=r.getPixelRatio();
          r.setPixelRatio(1); r.setSize(1920,1080,false); camera.aspect=1920/1080;
          camera.updateProjectionMatrix();
          r.render(v.scene,camera);
          const jpg=r.domElement.toDataURL('image/jpeg',.98);
          r.setPixelRatio(ratio);r.setSize(dims[0]/ratio,dims[1]/ratio,false);return jpg;
        }""", [angle,height,distance])
        (out/(name+".jpg")).write_bytes(base64.b64decode(data.split(",")[1]))

    page.locator('[data-action="play"]').press("Enter", timeout=90000)
    wait("player.isReady && player.variant==='hero' && !v.paused && player.rig.mixer.time>0")
    assert page.evaluate("!!v.renderer.isWebGLRenderer && !player.isRoman")
    def check_hud(roman):
        art = page.locator(".gg-stamina img")
        assert art.count() == 1 and art.is_visible()
        assert art.get_attribute("data-sprite") == ("player/flying-shoe" if roman else "player/hoof_emblem")
        assert page.locator(".gg-meter-stage img").evaluate_all(
            "images=>images.map(i=>i.src.split('/').pop())") == [
                "goat_kid.png","goat_billy.png","goat_big.png","goat_gigga.png"]
        pouch=page.locator(".wd-chip")
        if pouch.is_visible():
            box=pouch.bounding_box()
            assert box["y"]+box["height"] < page.locator(".gg-stamina").bounding_box()["y"]
    photo("01-goat")
    check_hud(False)
    if page.evaluate("g.season!=='winter'"):
        page.keyboard.press("Escape")
        page.get_by_role("tab", name="Modes").click()
        page.locator('[data-action="season"]').press("Enter")
    wait("g.season==='winter' && !v.paused && v.winter.root.visible")
    # Use an exposed, flat strip away from pavement and static scenery.
    page.evaluate("""() => {
      const ground=(x,z)=>g.physics.raycast({x,y:150,z},{x:0,y:-1,z:0},200,
          {predicate:c=>c.handle===g.colliders.terrain.handle})?.point.y;
      for(let x=74;x<225;x+=6)for(let z=136;z<236;z+=6){
        const y=ground(x,z);
        if(!(y>g.island.seaLevel+2))continue;
        let open=true;
        for(let d=-3;d<=24 && open;d+=1.5)for(const dx of [-2,0,2]){
          const p={x:x+dx,z:z-d,y:ground(x+dx,z-d)};
          if(!(Math.abs(p.y-y)<1.1) || g.snowGoats.paved(p.x,p.z) || !g.snowExposed(p)
              || g.island.roads.some(r=>r.points.some(t=>Math.hypot(t.x-p.x,t.z-p.z)<r.width+4))){
            open=false;break;
          }
        }
        if(!open)continue;
        g.teleport({x,y:y+.05,z},0);v.alignCameraForPlay();v.input.yaw=0;
        for(let i=0;i<45;i++)g.step();
        return;
      }
      throw Error('No open snow lane');
    }""")
    page.keyboard.press("h")
    wait("player.isRoman && g.form==='roman' && player.roman.mixer.time>.8")
    photo("02-roman")
    check_hud(True)
    closeup("03-front", 2.86, 1.42, 2.42)
    closeup("04-back", .18, 1.37, 2.62)
    # Capture the game mix on the remote test page only, after the limiter.
    page.evaluate("""()=>{
      const audio=session.audio, stream=audio.context.createMediaStreamDestination();
      audio.limiter.connect(stream);
      const recorder=new MediaRecorder(stream.stream,{mimeType:'audio/webm;codecs=opus'});
      window.sound=new Promise(resolve=>{
        recorder.ondataavailable=e=>{const reader=new FileReader();
          reader.onload=()=>resolve(reader.result);reader.readAsDataURL(e.data)};
      });
      recorder.start();
      setTimeout(()=>{recorder.stop();audio.limiter.disconnect(stream)},5500);
    }""")
    page.keyboard.press("e")
    page.keyboard.down("w")
    try:
        wait("v.winter.root.getObjectByName('sneaker-trail').count>=4")
        photo("05-stride")
    finally:
        page.keyboard.up("w")
    audio=page.evaluate("window.sound")
    (out/"roman-mix.webm").write_bytes(base64.b64decode(audio.split(",")[1]))
    closeup("06-jacket", -.56, 1.25, 1.65)
    page.evaluate("v.input.pitch=.52")
    page.set_viewport_size({"width":1920,"height":1080})
    photo("07-tracks")
    page.evaluate("g.keepsakes.winLandShark(g.physics.time-10)")
    wait("player.mounts.back.getObjectByName('land-shark')?.visible")
    closeup("shark", 2.65, 1.10, 4.45)
    page.evaluate("g.keepsakes.toggle('land-shark')")
    wait("!player.mounts.back.getObjectByName('land-shark')")
    page.keyboard.press("h")
    wait("!player.isRoman && g.form==='goat'")
    page.keyboard.down("w")
    try:
        wait("v.winter.root.getObjectByName('split-hoof-trail').count>1")
        page.keyboard.up("w")
        photo("08-both-trails")
        check_hud(False)
    finally:
        page.keyboard.up("w")
    result = page.evaluate("""()=>({calls,graphics:v.currentSettings.graphics, hero:player.variant,
        shoes:v.winter.root.getObjectByName('sneaker-trail').count,
        hooves:v.winter.root.getObjectByName('split-hoof-trail').count})""")
    result["errors"] = errors
    result["models"] = {}
    for name, directory in [("roman","roman"),("goat_hero","goat")]:
        data = models[name].body()
        result["models"][name] = hashlib.sha256(data).hexdigest()
        assert data == Path("public/assets/characters",directory,name+".glb").read_bytes()
    (out/"review.json").write_text(json.dumps(result, indent=2))
    print(result,flush=True)
    assert not errors and result["shoes"] and result["hooves"]
    cues = [sound for form,sound,_ in result["calls"] if form=="roman"]
    assert "roman-whistle" in cues and "footstep-sneaker" in cues and "bleat" not in cues, cues


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome",headless=True,
        args=["--enable-webgl","--ignore-gpu-blocklist","--enable-unsafe-swiftshader"])
    try:
        page=browser.new_page(viewport={"width":1280,"height":720})
        try:
            review(page)
        except Exception:
            page.screenshot(path=out/"diagnostic.jpg",type="jpeg")
            print(page.evaluate("window.calls?.slice(-15)"),flush=True)
            raise
    finally:
        browser.close()
