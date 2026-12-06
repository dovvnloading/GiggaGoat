"""Measure the production WebGL triangle counter, including sun-shadow refreshes."""
import argparse
import base64
import json
from pathlib import Path

from playwright.sync_api import sync_playwright


def sample_view(page, settle=12):
    return page.evaluate("""async settle => {
      const frames=[], intervals=[], draws=[];
      let previous;
      for (let i=0; i<settle+24; i++) {
        const now=await new Promise(requestAnimationFrame);
        if (i>=settle) {frames.push(v.perfStats.triangles);intervals.push(now-previous);draws.push(v.perfStats.drawCalls);}
        previous=now;
      }
      const sorted=[...frames].sort((a,b)=>a-b);
      const position=g.travel.active ? g.travel.craft[g.travel.active].position : g.goat.torso.translation();
      return {budget:v.perfStats.triangleBudget,nearScale:v.perfStats.nearDetailScale,
        p95FrameMs:intervals.sort((a,b)=>a-b)[22],peakDrawCalls:Math.max(...draws),median:sorted[12],peak:sorted[23],frames,quality:v.currentSettings.graphics,
        fov:v.camera.fov,aspect:v.camera.aspect,position:{...position}};
    }""", settle)


def check_views(page, url, evidence, section):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("response", lambda r: errors.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    page.goto(url, wait_until="commit")
    page.wait_for_function("!!window.session", timeout=90000)
    page.evaluate("void(window.g = session.game)")
    page.evaluate("void(window.v = session.view)")
    assert page.evaluate("!!v.renderer.isWebGLRenderer && v.currentSettings.graphics === 'high'")
    for district in ["hoofington", "downtown"]:
        page.wait_for_function(f"v.world.group.getObjectByName('{district}-library-models')?.userData.ready", timeout=90000)

    def click(action):
        page.locator(f'[data-action="{action}"]').click(timeout=45000)

    profile = drive_rides(page, click, evidence) if section in ("all", "rides") else {}
    streets, comparisons = {}, {}
    if section != "rides":
        click("resume" if profile else "play")
        enter_downtown(page)
        if section in ("all", "downtown", "skyline"):
            streets, comparisons = check_skyline(page, evidence)
        if section in ("all", "downtown", "ultrawide"):
            streets.update(check_ultrawide(page, click))
    (evidence / "ride-budgets.json").write_text(json.dumps({"rides":profile,"downtown":streets,
        "sameCamera":comparisons,"errors":errors},indent=2), encoding="utf-8")
    assert not errors, errors
    for view, stats in {**profile, **streets}.items():
        assert 1000 < stats["peak"] <= stats["budget"], (view, stats)


def drive_rides(page, click, evidence):
    profile = {}
    for ride, district, keys in [
        ("boat", "baa-ardwalk", ["w"]), ("plane", "baa-ardwalk", ["w", "Space"]),
        ("balloon", "hoofington", ["Space"]), ("tram", "mt-gigga", []),
    ]:
        click("travel")
        click("ride-" + ride)
        disembark = page.locator("[data-board-hint]").filter(has_text="DISEMBARK")
        if ride == "boat":
            disembark.wait_for(state="visible")
        for key in keys:
            page.keyboard.down(key)
        start = page.evaluate("g.physics.time")
        page.wait_for_function(f"g.physics.time > {start + 3.8}", timeout=90000)
        for key in keys:
            page.keyboard.up(key)
        if ride in ("boat", "plane", "balloon"):
            disembark.wait_for(state="hidden")
            controls = page.locator("[data-gig-task]").inner_text()
            assert "leave" not in controls.lower() and "dock" not in controls.lower(), (ride, controls)
        page.evaluate("""district => {
          const p=g.travel.craft[g.travel.active].position, to=g.island.pois.find(s=>s.id===district).center;
          v.input.yaw=Math.atan2(to.x-p.x,p.z-to.z); v.input.pitch=.24;
        }""", district)
        stats = sample_view(page)
        profile[ride] = stats
        print(ride, "median", stats["median"], "peak", stats["peak"], flush=True)
        page.screenshot(path=evidence / (ride + "-view.jpg"), type="jpeg", quality=83)
        page.keyboard.press("Escape")
        click("return-station")
        page.keyboard.press("Escape")
    return profile


def enter_downtown(page):
    # From this Downtown crossing, the camera can see the Hoofington skyline
    # beyond the arcade. The northwest turn exceeded budget on shadow refreshes.
    page.set_viewport_size({"width":1152,"height":680})
    start = page.evaluate("""() => {
      g.teleport({x:145,y:5.92,z:155},0);
      v.alignCameraForPlay(); v.input.yaw=0; v.input.pitch=.12;
      return g.physics.time;
    }""")
    page.keyboard.down("w")
    page.wait_for_function(f"g.physics.time > {start+.75}", timeout=45000)
    page.keyboard.up("w")


def check_skyline(page, evidence):
    streets, comparisons = {}, {}
    for name, angle in [("north",0), ("northwest",-45), ("northeast",45)]:
        page.evaluate("degrees => {v.input.yaw=degrees*Math.PI/180}",angle)
        streets[name] = sample_view(page,settle=24)
        print("Downtown",name,"peak",streets[name]["peak"],flush=True)
        if name in ("north", "northwest"):
            # Draw the very same actors, lens, lighting and shadow pass both ways.
            # A fixed camera separates mesh detail from traffic and weather changes.
            pair = page.evaluate("""() => {
              const r=v.renderer, c=v.camera, gl=r.getContext(), restored=v.perfStats.nearDetailScale;
              const {GRAPHICS_PRESETS,nearSceneryBoost,sceneryDetailScale}=window.sceneryTestSettings;
              const range=GRAPHICS_PRESETS.high.drawDistance, lens=sceneryDetailScale(c.fov,c.aspect);
              const draw=boost=>{
                v.world.updateCulling(c,true,range,lens,boost);
                v.crew.update(g.physics.time,c,false,true,boost);
                v.refreshShadowCasters();
                r.shadowMap.needsUpdate=true;
                r.render(v.scene,c);
              };
              const result={};
              try {
                for (const [tag,boost] of [['previous',1],['high',nearSceneryBoost('high',1,1)]]) {
                  draw(boost);gl.finish();
                  const start=performance.now();draw(boost);gl.finish();
                  result[tag]={triangles:r.info.render.triangles,calls:r.info.render.calls,
                    elapsedMs:performance.now()-start,image:r.domElement.toDataURL('image/jpeg',.85)};
                }
              } finally {draw(restored);}
              return result;
            }""")
            for tier, stats in pair.items():
                image = stats.pop("image").split(",", 1)[1]
                (evidence / f"downtown-{name}-{tier}.jpg").write_bytes(base64.b64decode(image))
            comparisons[name] = pair
    assert any(p["high"]["triangles"] > p["previous"]["triangles"] for p in comparisons.values()), comparisons
    # These raw LOD captures deliberately bypass GameView's render forecast.
    # Keep their fidelity comparison; enforce the unchanged budget on actual
    # production frames, including the shadow-refresh frames sampled above.
    assert all(street["peak"] <= street["budget"] for street in streets.values()), streets
    return streets, comparisons


def check_ultrawide(page, click):
    streets = {}
    # The northwest skyline also has to fit when the player opens the lens on an ultrawide display.
    page.set_viewport_size({"width":1260,"height":540})
    for lens in (60, 95):
        page.keyboard.press("Escape")
        click("settings")
        # This tab updates the menu in place. Verify its selected state rather
        # than waiting for a page navigation that the control never initiates.
        page.locator('[data-tab="video"]').click(no_wait_after=True)
        page.locator('[data-tab="video"][aria-selected="true"]').wait_for(state="visible")
        slider = page.locator("#gg-setting-fov")
        slider.press("End" if lens == 95 else "Home")
        if lens == 60:
            for _ in range(5):
                slider.press("ArrowRight")
        click("back")
        click("resume")
        page.evaluate("v.input.yaw=-Math.PI/4")
        page.wait_for_function("lens=>Math.abs(v.camera.fov-lens)<.15",arg=lens,timeout=45000)
        name = f"northwest-ultrawide-{lens}"
        streets[name] = sample_view(page,settle=24)
        print("Downtown",name,"peak",streets[name]["peak"],flush=True)
    return streets


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("output", type=Path)
    sections = parser.add_mutually_exclusive_group()
    sections.add_argument("--section", choices=("all", "rides", "downtown", "skyline", "ultrawide"), default="all")
    for flag, section in (("--render", "all"), ("--render-rides", "rides"), ("--render-downtown", "downtown")):
        sections.add_argument(flag, dest="section", action="store_const", const=section, help=argparse.SUPPRESS)
    args = parser.parse_args()
    output = args.output
    output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
        try:
            check_views(browser.new_page(viewport={"width":896,"height":504}), args.url, output, args.section)
        finally:
            browser.close()
