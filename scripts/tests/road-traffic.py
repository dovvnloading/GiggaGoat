"""Play Free Roam in Chrome, crossing a live lane and checking the installed fleet."""
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright


from island_crew import visit_crew


def play(page, url, evidence):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("response", lambda response: errors.append(f"{response.status} {response.url}")
            if response.status >= 400 else None)
    page.goto(url, wait_until="commit")
    page.wait_for_function("window.session?.view?.renderer?.isWebGLRenderer", timeout=120000)
    page.evaluate("""() => {
      window.g = session.game;
      window.v = session.view;
      window.peak = 0;
      window.trafficVisit = {phase:'fleet', startedAt:g.physics.time, renderFrame:v.renderer.info.render.frame};
      window.trafficPeakDetails = null;
      window.trafficSettledPeak = null;
      let previousFrame = null, previousPeak = null;
      function sample() {
        if (!v.paused) {
          // Keep every frame in the gate, including teleports and shadow refreshes.
          // Snapshot values now: inspecting the camera after the tour loses the peak's view.
          const visit = window.trafficVisit;
          const frame = {
            triangles:v.perfStats.triangles, budget:v.perfStats.triangleBudget,
            drawCalls:v.perfStats.drawCalls, physicsTime:g.physics.time,
            renderFrame:v.renderer.info.render.frame, teleportVersion:g.teleportVersion,
            visit:{...visit}, framesSinceVisit:v.renderer.info.render.frame-visit.renderFrame,
            location:g.location, goat:{...g.goat.torso.translation()},
            camera:{position:v.camera.position.toArray(), quaternion:v.camera.quaternion.toArray(),
              target:v.cameraTarget.toArray(), yaw:v.input.yaw, pitch:v.input.pitch,
              fov:v.camera.fov, aspect:v.camera.aspect},
            quality:v.currentSettings.graphics, pixelRatio:v.perfStats.pixelRatio,
            nearDetailScale:v.perfStats.nearDetailScale,
            forecast:{...v.frameTriangleBudget.estimate}, sceneryBudgetBoost:v.sceneryBudgetBoost,
            // GameView resets this timer when scheduling a shadow refresh; needsUpdate
            // itself has already been consumed by WebGLRenderer by the time we sample.
            shadow:{enabled:v.renderer.shadowMap.enabled, timer:v.shadowTimer,
              refreshScheduled:v.renderer.shadowMap.enabled && v.shadowTimer===0}
          };
          const oldPeak = window.peak;
          window.peak = Math.max(window.peak, frame.triangles);
          if (frame.triangles > oldPeak) {
            window.trafficPeakDetails = {frame, previousFrame, previousPeak,
              previousSettledPeak:window.trafficSettledPeak};
            previousPeak = frame;
          }
          if (visit.settled && frame.triangles > (window.trafficSettledPeak?.triangles ?? 0)) {
            window.trafficSettledPeak = frame;
          }
          previousFrame = frame;
        }
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }""")
    page.locator('[data-action="play"]').press("Enter", timeout=60000)
    page.wait_for_function("v.traffic.root.userData.ready && !v.paused", timeout=100000)
    fleet = page.evaluate("""() => ({
      vehicles: v.traffic.rigs.length,
      ordinary: g.traffic.vehicles.filter(c => !c.service.specialty && !c.service.companions).length,
      specialties: g.traffic.vehicles.filter(c => c.service.specialty).length,
      companions: g.traffic.vehicles.filter(c => c.service.companions).length,
      activeSpecialties: g.traffic.vehicles.filter(c => c.service.specialty && c.active).length,
      models: new Set(g.traffic.vehicles.map(c => c.service.model)).size,
      liveries: v.traffic.rigs.filter(r => r.root.getObjectByName('painted-service-panels')).length,
      rolling: v.traffic.rigs.every(r => r.wheels.length === (r.car.service.specialty === 'lawnmageddon' ? 6 : 4)),
      serviceDoors: v.traffic.rigs.filter(r => r.hatch).length
    })""")
    assert fleet["vehicles"] == 22 and fleet["ordinary"] == 16, fleet
    assert fleet["specialties"] == 5 and fleet["companions"] == 1, fleet
    assert fleet["activeSpecialties"] <= 2 and fleet["models"] == 11 and fleet["liveries"] == 4, fleet
    assert fleet["rolling"] and fleet["serviceDoors"] >= 3, fleet
    # Measure the actual animated tire vertices. Counting mounts alone lets a
    # wheel spin beside its axle or disappear into a bank and still pass.
    clearance = page.evaluate("""() => {
      const point = v.camera.position.clone(), eye = point.clone(), result = {};
      for (const rig of v.traffic.rigs) {
        const car = rig.car, current = {...car.pose}, previous = {...car.previous}, active = car.active;
        const samples = ['pitch','roll','curvature'].map(key => car.lane.poses.reduce(
          (a,b) => Math.abs(a[key]) > Math.abs(b[key]) ? a : b));
        let error = 0;
        try {
          car.active = true;
          for (const pose of [current, ...samples]) {
            Object.assign(car.pose, pose);
            Object.assign(car.previous, pose);
            eye.set(pose.x + 5, pose.y + 2, pose.z);
            v.traffic.update(g.physics.time, 1, eye, 'high', false);
            rig.root.updateWorldMatrix(true, true);
            for (const wheel of rig.wheels) {
              let lowest = Infinity;
              wheel.node.traverse(part => {
                if (!part.isMesh) return;
                const positions = part.geometry.attributes.position;
                for (let i = 0; i < positions.count; i++) {
                  point.fromBufferAttribute(positions, i).applyMatrix4(part.matrixWorld);
                  lowest = Math.min(lowest, point.y - car.lane.ground(point.x, point.z));
                }
              });
              error = Math.max(error, Math.abs(lowest));
            }
          }
        } finally {
          Object.assign(car.pose, current);
          Object.assign(car.previous, previous);
          car.active = active;
        }
        result[car.service.name] = error;
      }
      v.traffic.update(g.physics.time, 1, v.camera.position, 'high', false);
      return result;
    }""")
    assert all(gap is not None and gap < 0.025 for gap in clearance.values()), clearance
    fleet["maxTireErrorMetres"] = max(clearance.values())

    def advance(seconds):
        goal = page.evaluate("g.physics.time") + seconds
        page.wait_for_function("goal => g.physics.time >= goal", arg=goal, timeout=120000)

    page.evaluate("""() => {
      window.car = g.traffic.vehicles.find(c => c.service.name === 'Harbour GT');
      window.crossing = car.lane.sample(car.distance + 14, {...car.pose});
      g.teleport({x:crossing.x, y:crossing.y+.05, z:crossing.z});
      v.alignCameraForPlay();
      window.trafficVisit = {phase:'crossing-stop', startedAt:g.physics.time, renderFrame:v.renderer.info.render.frame};
    }""")
    advance(3.6)
    stopped = page.evaluate("""() => {
      window.trafficVisit.settled = true;
      const goat = g.goat.torso.translation();
      return {speed:car.speed, separation:Math.hypot(goat.x-car.pose.x,goat.z-car.pose.z),
        collider:car.body?.isEnabled(), odometer:car.odometer};
    }""")
    assert stopped["collider"] and stopped["speed"] < .2 and 1.7 < stopped["separation"] < 9, stopped
    page.keyboard.press("e")
    advance(.25)
    answered = page.evaluate("g.traffic.time-car.answeredAt")
    assert 0 <= answered < 1.5, answered
    page.evaluate("""() => {
      g.teleport({x:crossing.x+Math.cos(crossing.yaw)*9,
        y:crossing.y+1,z:crossing.z-Math.sin(crossing.yaw)*9});
      window.trafficVisit = {phase:'crossing-resume', startedAt:g.physics.time, renderFrame:v.renderer.info.render.frame};
    }""")
    # End the observation as soon as the vehicle has covered the required distance.
    # Retain the six-second simulation deadline when the renderer runs slowly.
    start = page.evaluate("g.physics.time")
    page.wait_for_function("p => car.odometer-p.distance>2 || g.physics.time>=p.deadline",
                           arg={"distance": stopped["odometer"], "deadline": start + 6}, timeout=120000)
    moved = page.evaluate("car.odometer") - stopped["odometer"]
    assert moved > 2, moved
    page.screenshot(path=evidence / "crossing.jpg", type="jpeg", quality=85)
    report = {"fleet": fleet, "stopped": stopped, "resumedMetres": moved,
              "hornSecondsAgo": answered, "peakTriangles": page.evaluate("peak"), "budget": page.evaluate("v.perfStats.triangleBudget"),
              "peakDiagnostics": page.evaluate("trafficPeakDetails"), "errors": errors}
    (evidence / "road-traffic.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(report, flush=True)
    assert 1000 < report["peakTriangles"] <= report["budget"], report
    try:
        visit_crew(page, evidence)
    finally:
        tour = page.evaluate("""() => ({residentTourPeak:peak, peakDiagnostics:trafficPeakDetails,
          settledPeak:trafficSettledPeak})""")
        report["residentTour"] = tour
        (evidence / "road-traffic.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        print("Resident tour peak", tour, flush=True)
    assert 1000 < tour["residentTourPeak"] <= report["budget"], {**tour, "budget": report["budget"]}
    assert not errors, errors


if __name__ == "__main__":
    output = Path(sys.argv[2])
    output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", args=["--enable-webgl", "--ignore-gpu-blocklist",
                                     "--enable-unsafe-swiftshader"])
        try:
            play(browser.new_page(viewport={"width": 1152, "height": 680}), sys.argv[1], output)
        finally:
            browser.close()
