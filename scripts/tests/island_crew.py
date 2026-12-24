"""Visit the islanders in one Free Roam session and sample their rendered skeletons."""
import json
from pathlib import Path
import sys


def visit_crew(page, evidence):
    # Inspect the companions together before the remote tour gives their outing time to begin.
    ids = ["beth", "skyler", "sailor", "noni", "pip", "vesper", "marlo", "lux", "tavi", "erin", "max", "matt"]
    assert sorted(page.evaluate("g.crew.members.map(m => m.id)")) == sorted(ids)
    notes = {}
    page.evaluate("""() => {
      window.visitWorker = (id, range) => {
        const worker = g.crew.members.find(a => a.id === id);
        const p=worker.position, k=g.crew.scale;
        const friend=g.crew.members.find(a=>a.id===worker.socialTarget);
        // Friends face each other only two metres apart. Approach from the outside
        // so the intended speaker stays nearest, rather than teleporting into their friend.
        const preferred=friend ? Math.atan2(p.x-friend.position.x,p.z-friend.position.z) : worker.yaw+.2;
        let spot;
        approach: for(const reach of range<6 ? [range,2.1,1.65,3.2] : [range])
        for(const turn of [0,.5,-.5,1,-1,Math.PI/2,-Math.PI/2,Math.PI]) {
          const yaw=preferred+turn, x=p.x+Math.sin(yaw)*reach*k, z=p.z+Math.cos(yaw)*reach*k;
          let y=id==='marlo' ? p.y : g.life.plan.navigation.surfaceAt(x,z);
          if(id==='tavi') {
            const origin={x,y:y+4*k,z},hit=g.physics.raycast(origin,{x:0,y:-1,z:0},8*k,
              {predicate:c=>c===g.colliders.terrain || g.colliders.paths.some(path=>path.handle===c.handle)});
            if(hit)y=hit.point.y;
          }
          if(range<6 && (Math.abs(y-p.y)>1.2*k || g.crew.members.some(a=>a!==worker &&
            Math.abs(a.position.y-y)<2.6*k && Math.hypot(a.position.x-x,a.position.z-z)<(reach+.2)*k))) continue;
          if(friend && range<6 && [[.45,0],[-.45,0],[0,.45],[0,-.45]].some(([dx,dz])=>
            Math.abs(g.life.plan.navigation.surfaceAt(x+dx*k,z+dz*k)-y)>.22*k)) continue;
          let blocked=false;
          g.physics.raw.intersectionsWithShape({x,y:y+.99*g.goat.size,z},
            {x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)},g.goat.torso.collider(0).shape,c=>{
              if(!c.isSensor() && !g.goat.bodies.some(body=>body.handle===c.parent()?.handle)) blocked=true;
              return !blocked;
            });
          if(!blocked) {spot={x,y,z};break approach;}
        }
        if(!spot) throw new Error('No clear approach to '+id+' at '+range+'m');
        const {x,y,z}=spot;
        const angle=Math.atan2(p.x-x,z-p.z);
        g.teleport({x,y:y+.07*k,z},-angle);
        v.alignCameraForPlay();v.input.yaw=angle-.25;v.input.pitch=.075;
        window.trafficVisit = {phase:range<6 ? 'resident-close' : 'resident-street', worker:id,
          range, actualRange:Math.hypot(p.x-x,p.z-z)/k, settled:false,
          startedAt:g.physics.time, renderFrame:v.renderer.info.render.frame};
        window.worker=worker;
        window.fig=v.crew.figures.find(f=>f.actor===worker);
      };
    }""")
    for id in ids:
        try:
            page.evaluate("id => visitWorker(id,2.6)", id)
            page.wait_for_function("worker.onDuty && worker.near && fig.root.visible && fig.close?.visible", timeout=65000)
            page.wait_for_function("id => document.querySelector('.gg-crew-caption')?.dataset.speaker===id && !document.querySelector('.gg-crew-caption').hidden", arg=id, timeout=20000)
            if id in ("pip", "vesper", "marlo", "lux", "tavi"):
                page.wait_for_function("document.querySelector('.gg-crew-caption img')?.naturalWidth>0")
            else:
                assert page.locator(".gg-crew-caption img").count() == 0, id
            page.wait_for_function("g.goat.locomotion.grounded && !g.goat.isRagdoll",timeout=25000)
            first = page.evaluate("""() => {
              window.trafficVisit.settled = true;
              return [fig.rig.armL.rotation.z,fig.rig.head.rotation.x];
            }""")
            page.screenshot(path=evidence/f"{id}-at-work.jpg",type="jpeg",quality=90)
            page.wait_for_function("p => Math.abs(fig.rig.armL.rotation.z-p[0])+Math.abs(fig.rig.head.rotation.x-p[1])>.013",arg=first,timeout=25000)
            close = page.evaluate("""() => ({name:fig.root.name, bones:fig.close.skeleton.bones.length,
                faces:fig.close.geometry.index.count/3,streetFaces:fig.street.geometry.index.count/3,
                grounded:Math.abs(fig.root.position.y-worker.position.y)<.04,
                collision:worker.collider?.isEnabled(), triangles:v.perfStats.triangles, budget:v.perfStats.triangleBudget})""")
            # The seven real people carry a full skeleton and their original detail.
            person = id not in ("pip", "vesper", "marlo", "lux", "tavi")
            assert (close["bones"]>=27 if person else close["bones"]==11) and close["grounded"] and close["collision"], (id, close)
            if person: assert 40000<close["faces"]<=48100 and 15000<close["streetFaces"]<=24100, (id, close)
            else: assert 5000<close["faces"]<=8100 and 100<close["streetFaces"]<=850, (id, close)
            assert 1000 < close["triangles"] <= close["budget"], (id,close)
            # Only camera distance drives detail selection. Leave the physical wharf intact.
            page.evaluate("id => visitWorker(id,17)", id)
            page.wait_for_function("""() => {
              const ready=fig.street.visible && !fig.close.visible;
              if(ready) window.trafficVisit.settled=true;
              return ready;
            }""",timeout=30000)
            notes[id]=close
        except Exception:
            print("Visit diagnostics",id,page.evaluate("""() => ({
                at:g.goat.torso.translation(),worker:worker.position,range:worker.near,
                camera:v.camera.position.toArray(),caption:v.crew.point.toArray(),
                heading:worker.heading,age:g.physics.time-worker.greetedAt,
                visible:fig.root.visible,close:fig.close?.visible,street:fig.street?.visible,
                captionId:v.crew.bubble.dataset.speaker})"""),flush=True)
            if page.evaluate("v.perfStats.triangles > v.perfStats.triangleBudget"):
                print("Resident budget composition", id, page.evaluate("""() => {
                  const sun=v.renderer.shadowMap.enabled ? v.world.sun : undefined;
                  const measure=()=>({...v.frameTriangleBudget.measure(v.scene,v.camera,sun)});
                  const forecast=measure(), parts=[];
                  // Diagnose the real loaded scene without drawing a different
                  // frame or changing the production gate. Restore every root.
                  for(const root of [...v.world.group.children,v.festivalVisuals?.group,v.wonderVisuals?.group]) {
                    if(!root?.visible || root.isLight) continue;
                    root.visible=false;
                    try {
                      const without=measure();
                      const triangles=forecast.total-without.total;
                      if(triangles>0) parts.push({name:root.name,triangles,
                        colour:forecast.colour-without.colour,shadow:forecast.shadow-without.shadow});
                    } finally { root.visible=true; }
                  }
                  measure();
                  return {forecast,nearScale:v.perfStats.nearDetailScale,
                    festivalActive:g.winterlight?.active,
                    largest:parts.sort((a,b)=>b.triangles-a.triangles).slice(0,12)};
                }"""), flush=True)
            page.screenshot(path=evidence/f"{id}-diagnostic.jpg",type="jpeg",quality=88)
            raise
    print("Working island residents",notes,flush=True)
    (evidence/"island-crew.json").write_text(json.dumps(notes,indent=2),encoding="utf-8")


if __name__=="__main__":
    from playwright.sync_api import sync_playwright
    url, out=sys.argv[1],Path(sys.argv[2])
    out.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="chrome",args=["--enable-webgl","--ignore-gpu-blocklist","--enable-unsafe-swiftshader"])
        try:
            page=browser.new_page(viewport={"width":1152,"height":680})
            errors=[]
            page.on("pageerror",lambda e: errors.append(str(e)))
            # Capture the normal public boot promise without changing the shipping entry point.
            page.add_init_script("""(()=>{const old=Promise.prototype.catch;Promise.prototype.catch=function(h){
              this.then(s=>{if(s?.view?.game && s.menu && s.dispose){window.g=s.game;window.v=s.view;Promise.prototype.catch=old}},()=>{});
              return old.call(this,h)}})()""")
            page.goto(url,wait_until="commit")
            page.locator('[data-action="play"]').press("Enter",timeout=120000)
            page.wait_for_function("window.g && !v.paused",timeout=120000)
            visit_crew(page,out)
            assert not errors,errors
        finally:
            browser.close()
