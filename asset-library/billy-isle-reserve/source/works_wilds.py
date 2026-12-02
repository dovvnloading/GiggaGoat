"""Forty original Billy Isle maintenance and backcountry prop assemblies.

Blender-native Z up; the useful/operating side faces -Y.  All measurements are
metres.  These are static art reserves, never gameplay/collider definitions.
"""
import math
from functools import wraps
import bpy
from mathutils import Vector
from common import asset, material

PI = math.pi
R = PI / 2


def at_scale(factor):
    """Scale only this builder's parts, including in multi-asset .blend scenes."""
    def decorate(fn):
        @wraps(fn)
        def build_scaled():
            before=set(bpy.data.objects)
            fn()
            for obj in set(bpy.data.objects)-before:
                if obj.type=='MESH':
                    obj.location *= factor
                    obj.scale *= factor
        return build_scaled
    return decorate


def finish(obj, name, colour, bevel=0, smooth=False):
    obj.name = name
    obj.data.materials.append(material(colour))
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = obj.modifiers.new('Soft manufactured edges', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
        mod = obj.modifiers.new('Corner normal balance', 'WEIGHTED_NORMAL')
        mod.keep_sharp = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def B(name, pos, size, colour, bevel=.025, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos, rotation=rot)
    obj = bpy.context.object
    obj.scale = size
    return finish(obj, name, colour, min(bevel, min(size) * .24), True)


def C(name, pos, radius, depth, colour, rot=(0, 0, 0), n=16, r2=None, bevel=.012):
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=radius,
        radius2=radius if r2 is None else r2, depth=depth, location=pos,
        rotation=rot)
    return finish(bpy.context.object, name, colour, min(bevel, depth*.18), True)


def S(name, pos, scale, colour, n=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=n, ring_count=8,
        radius=1, location=pos)
    bpy.context.object.scale = scale
    return finish(bpy.context.object, name, colour, smooth=True)


def T(name, pos, radius, thickness, colour, rot=(0, 0, 0), n=20):
    bpy.ops.mesh.primitive_torus_add(major_segments=n, minor_segments=6,
        location=pos, rotation=rot, major_radius=radius,
        minor_radius=thickness)
    return finish(bpy.context.object, name, colour, smooth=True)


def rod(name, a, b, radius, colour, n=10):
    a, b = Vector(a), Vector(b)
    obj = C(name, (a+b)/2, radius, (b-a).length, colour, n=n, bevel=.006)
    obj.rotation_euler = (b-a).to_track_quat('Z', 'Y').to_euler()
    return obj


def beam(name, a, b, width, colour, depth=None):
    a, b = Vector(a), Vector(b)
    obj = B(name, (a+b)/2, (width, depth or width, (b-a).length), colour)
    obj.rotation_euler = (b-a).to_track_quat('Z', 'Y').to_euler()
    return obj


def tube(name, points, radius, colour):
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.resolution_u = 1
    curve.bevel_depth = radius
    curve.bevel_resolution = 1
    curve.use_fill_caps = True
    spline = curve.splines.new('POLY')
    spline.points.add(len(points)-1)
    for p, xyz in zip(spline.points, points):
        p.co = (*xyz, 1)
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target='MESH')
    return finish(obj, name, colour, smooth=True)


def profile(name, xy, ydepth, colour, y=0):
    """Closed extrusion of a profile in X/Z; useful for bent sheet silhouettes."""
    verts = [(x,y-ydepth/2,z) for x,z in xy] + [(x,y+ydepth/2,z) for x,z in xy]
    n = len(xy)
    faces = [tuple(reversed(range(n))), tuple(range(n,n*2))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    return finish(obj,name,colour,.015,True)


def hollow_cylinder(name, pos, outer, inner, depth, colour, rot=(0,0,0), n=16):
    """Real pipe wall with annular end faces; no painted disks hiding mouths."""
    verts=[]
    for radius,z in [(outer,-depth/2),(outer,depth/2),(inner,-depth/2),(inner,depth/2)]:
        verts += [(radius*math.cos(i*2*PI/n),radius*math.sin(i*2*PI/n),z) for i in range(n)]
    faces=[]
    for i in range(n):
        j=(i+1)%n
        faces += [(i,j,n+j,n+i),(2*n+i,3*n+i,3*n+j,2*n+j),
                  (i,2*n+i,2*n+j,j),(n+i,n+j,3*n+j,3*n+i)]
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.update()
    obj=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    obj.location=pos
    obj.rotation_euler=rot
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    return finish(obj,name,colour,0,True)


def funnel(name, pos, lower, upper, depth, thickness, colour, n=16):
    verts=[]
    for radius,z in [(lower,-depth/2),(upper,depth/2),
                     (lower-thickness,-depth/2),(upper-thickness,depth/2)]:
        verts += [(radius*math.cos(i*2*PI/n),radius*math.sin(i*2*PI/n),z) for i in range(n)]
    faces=[]
    for i in range(n):
        j=(i+1)%n
        faces += [(i,j,n+j,n+i),(2*n+i,3*n+i,3*n+j,2*n+j),
                  (i,2*n+i,2*n+j,j),(n+i,n+j,3*n+j,3*n+i)]
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.update()
    obj=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    obj.location=pos
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    return finish(obj,name,colour,0,True)


def wind_cup(pos, angle):
    """Hollow hemisphere, with its open mouth tangent to the rotor circle."""
    verts=[]
    n=12
    for radius in [.13,.108]:
        verts.append((0,0,radius))
        for t in [PI/6,PI/3,PI/2]:
            verts += [(radius*math.sin(t)*math.cos(i*2*PI/n),
                       radius*math.sin(t)*math.sin(i*2*PI/n),radius*math.cos(t)) for i in range(n)]
    faces=[]
    for off in [0,37]:
        for i in range(n):
            j=(i+1)%n
            faces.append((off,off+1+i,off+1+j))
            for ring in range(2):
                a=off+1+ring*n
                faces.append((a+i,a+n+i,a+n+j,a+j))
    for i in range(n):
        j=(i+1)%n
        faces.append((25+i,25+j,62+j,62+i))
    data=bpy.data.meshes.new('Hollow anemometer cup')
    data.from_pydata(verts,[],faces)
    data.update()
    obj=bpy.data.objects.new('Hollow anemometer cup',data)
    bpy.context.collection.objects.link(obj)
    obj.location=pos
    tangent=Vector((-math.sin(angle),math.cos(angle),0))
    obj.rotation_euler=(-tangent).to_track_quat('Z','Y').to_euler()
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    return finish(obj,'Hollow anemometer cup','yellow',0,True)


def wheel(x, y, z, r=.23, width=.15, colour='yellow'):
    C('Rubber tyre', (x,y,z), r, width, 'rubber', (0,R,0), n=16, bevel=.025)
    side = 1 if x >= 0 else -1
    C('Painted wheel hub', (x+side*width*.53,y,z), r*.57, .025, colour, (0,R,0), n=12)
    C('Axle cap', (x+side*width*.65,y,z), r*.18, .035, 'steel', (0,R,0), n=10)


def gauge(x, y, z, radius=.13, needle=-.6):
    C('Gauge bezel', (x,y,z), radius, .055, 'navy', (R,0,0), n=20)
    C('Gauge porcelain dial', (x,y-.032,z), radius*.81, .015, 'cream', (R,0,0), n=20, bevel=0)
    rod('Gauge pointer', (x,y-.046,z), (x+math.sin(needle)*radius*.57,y-.046,z+math.cos(needle)*radius*.57), .012, 'red', n=6)
    for a in [-1.0,-.5,0,.5,1.0]:
        xx=x+math.sin(a)*radius*.66
        zz=z+math.cos(a)*radius*.66
        B('Gauge tick', (xx,y-.043,zz), (.012,.012,.035),'navy',0,rot=(0,0,-a))


def handle(name, x, y, z, width=.5, height=.23, colour='navy'):
    tube(name,[(x-width/2,y,z),(x-width/2,y,z+height),(x+width/2,y,z+height),(x+width/2,y,z)],.037,colour)


def vent(x,y,z,width=.42, height=.38, bars=5):
    B('Recessed vent pocket',(x,y,z),(width+.08,.035,height+.08),'navy',.015)
    for i in range(bars):
        B('Vent louver',(x,y-.025,z-height/2+(i+.5)*height/bars),(width,.035,.026),'steel',.007)


def hoof_mark(x,y,z,size=.18,colour='cream'):
    for side in [-1,1]:
        obj=S('Split hoof insignia',(x+side*size*.26,y,z),(size*.22,.018,size*.38),colour,n=8)
        obj.rotation_euler[1]=side*.18


@asset('works-air-compressor','Huff & Puff compressor',family='works',
       description='Wheeled compressed-air tank with open protective frame, twin pistons and coiled service hose.',
       tags=['crane-yard','machine','workshop'])
def air_compressor():
    C('Rounded pressure vessel',(0,0,.53),.32,1.18,'blue',(0,R,0),n=20,bevel=.08)
    for x in [-.66,.66]: wheel(x,.22,.25,.25,.16,'red')
    for x in [-.42,.42]:
        B('Front rubber foot',(x,-.34,.14),(.16,.21,.28),'rubber')
        B('Front foot stanchion',(x,-.27,.32),(.1,.12,.24),'navy')
    B('Motor platform',(0,.04,.85),(.88,.5,.08),'navy')
    for x in [-.24,.24]:
        C('Cooling piston',(x,.04,1.02),.13,.27,'metal',n=12)
        for z in [.94,1.01,1.08]: C('Cooling fin',(x,.04,z),.16,.03,'steel',n=12,bevel=0)
    B('Compressor motor',(0,.2,1.1),(.38,.35,.27),'navy',.055)
    tube('Carry frame',[(-.6,.18,.62),(-.6,.42,1.29),(.6,.42,1.29),(.6,.18,.62)],.05,'red')
    gauge(.28,-.3,.92,.12)
    for i in range(4): T('Air hose coil',(0,-.39,.54+i*.035),.21,.026,'yellow',(R,0,0),n=16)
    rod('Brass air fitting',(.44,-.2,.75),(.44,-.45,.75),.045,'brass')
    hoof_mark(0,-.315,.51,.28)


@asset('works-welding-trolley','Rolling welding station',family='works',
       description='Asymmetric welding cart with strapped gas bottle, shield, cable and dark service shelf.',
       tags=['crane-yard','workshop','cart'])
def welding_trolley():
    B('Trolley platform',(0,0,.28),(1,.72,.14),'navy')
    for x in [-.5,.5]: wheel(x,.12,.2,.2,.12,'blue')
    for x in [-.35,.35]: C('Front caster',(x,-.23,.12),.10,.10,'rubber',(0,R,0),n=10)
    C('Gas bottle',(.28,.19,.96),.2,1.12,'teal',n=16,bevel=.075)
    C('Bottle shoulder',(.28,.19,1.54),.12,.14,'teal',r2=.06)
    C('Bottle valve',(.28,.19,1.66),.045,.13,'brass',n=10)
    for z in [.67,1.26]: T('Bottle restraint',(.28,.19,z),.205,.026,'navy',n=16)
    B('Welder power pack',(-.2,-.06,.63),(.54,.57,.47),'blue',.06)
    vent(-.2,-.363,.61,.34,.22,4)
    gauge(-.35,-.367,.86,.075)
    handle('Carry handle',-.2,-.04,.89,.3,.16)
    tube('Trolley push handle',[(-.44,.3,.35),(-.44,.4,1.14),(.1,.4,1.14)],.04,'steel')
    for i in range(3): T('Welding cable',(-.55,-.02,.65+i*.04),.19,.025,'rubber',(0,R,0),n=16)
    B('Visor shield',(-.18,-.29,1.11),(.33,.12,.37),'red',.07,rot=(.15,0,.2))
    B('Visor viewing glass',(-.18,-.36,1.16),(.21,.035,.11),'navy',.015,rot=(.15,0,.2))


@asset('works-survey-tripod','Billy Isle survey tripod',family='works',
       description='Bright three-legged survey instrument with paired sighting tubes and a heavy carry handle.',
       tags=['crane-yard','survey','tripod'])
def survey_tripod():
    for a in [-PI/2,PI/6,5*PI/6]:
        foot=(math.cos(a)*.64,math.sin(a)*.64,.045)
        top=(math.cos(a)*.19,math.sin(a)*.19,1.36)
        beam('Tripod leg',foot,top,.085,'yellow')
        B('Rubber foot',foot,(.16,.19,.09),'rubber')
        brace_point=Vector(foot).lerp(Vector(top),(.58-.045)/(1.36-.045))
        rod('Tripod spreader',brace_point,(0,0,.7),.025,'navy')
    C('Levelling base',(0,0,1.4),.28,.13,'navy',n=16)
    B('Survey instrument',(0,0,1.66),(.51,.36,.39),'yellow',.06)
    C('Optical barrel',(0,-.15,1.71),.14,.45,'navy',(R,0,0),n=16)
    C('Optical lens',(0,-.38,1.71),.105,.025,'aqua',(R,0,0),n=16,bevel=0)
    B('Instrument screen',(.258,0,1.66),(.025,.22,.16),'teal',.01)
    handle('Survey carry handle',0,0,1.88,.36,.19)
    C('Focus wheel',(-.285,0,1.7),.09,.1,'navy',(0,R,0),n=12)


@asset('works-pipe-valve','Dam mainline valve',family='works',
       description='Flanged blue mainline with a large red spoked shutoff wheel and a pressure gauge.',
       tags=['dam','pipe','maintenance'])
def pipe_valve():
    for x in [-.52,.52]: B('Pipe saddle',(x,0,.18),(.22,.76,.36),'concrete')
    hollow_cylinder('Pipe body',(0,0,.61),.32,.255,1.7,'blue',(0,R,0))
    for x in [-.81,.81]:
        hollow_cylinder('Pipe flange',(x,0,.61),.43,.255,.13,'steel',(0,R,0))
        for a in [0,PI/2,PI,3*PI/2]:
            C('Flange stud',(x+(-.08 if x<0 else .08),math.sin(a)*.35,.61+math.cos(a)*.35),.045,.06,'navy',(0,R,0),n=6,bevel=0)
    C('Valve bonnet',(0,0,.99),.23,.42,'blue',n=12,r2=.14)
    C('Valve stem',(0,0,1.3),.055,.36,'brass',n=10)
    T('Red handwheel',(0,0,1.48),.38,.055,'red',n=20)
    for a in [0,2*PI/3,4*PI/3]: rod('Handwheel spoke',(0,0,1.48),(math.cos(a)*.34,math.sin(a)*.34,1.48),.035,'red')
    rod('Gauge stem',(.43,0,.86),(.43,-.18,1.05),.035,'brass')
    gauge(.43,-.2,1.08,.14)


@asset('works-generator-trailer','Towable island generator',family='works',
       description='Compact yellow tow generator with a one-sided control bay, roof exhaust and stabiliser.',
       tags=['crane-yard','dam','trailer'],tier='hero')
def generator_trailer():
    B('Trailer chassis',(0,0,.37),(1.28,1.75,.16),'navy')
    B('Generator enclosure',(0,.1,.99),(1.08,1.43,1.13),'yellow',.11)
    for x in [-.72,.72]:
        wheel(x,.25,.37,.37,.2,'navy')
        B('Wheel fender',(x,.25,.76),(.29,.85,.13),'yellow',.045)
    beam('Tow arm left',(-.5,-.7,.38),(0,-1.5,.38),.11,'steel')
    beam('Tow arm right',(.5,-.7,.38),(0,-1.5,.38),.11,'steel')
    T('Tow eye',(0,-1.62,.38),.12,.04,'steel',n=12)
    C('Park jack',(0,-1.22,.21),.05,.4,'navy',n=10)
    B('Jack foot',(0,-1.22,.025),(.23,.25,.05),'navy')
    vent(0,-.633,1.08,.7,.45,6)
    B('Control plate',(.557,0,1.14),(.035,.6,.5),'navy')
    for y in [-.15,.05,.25]: S('Control switch',(.59,y,1.15),(.025,.045,.045),'red' if y<0 else 'cream',n=8)
    C('Exhaust stack',(.33,.43,1.75),.065,.48,'navy',n=12)
    C('Exhaust cap',(.33,.43,2.0),.1,.045,'metal',n=12)
    handle('Enclosure lift loop',0,.1,1.56,.45,.16)
    hoof_mark(0,-.625,.74,.25)


@asset('works-road-compactor','Little stomper compactor',family='works',
       description='Walk-behind twin-drum compactor with a slanted control yoke and broad red engine hood.',
       tags=['crane-yard','roadworks','machine'])
def road_compactor():
    for y in [-.43,.43]:
        C('Compaction drum',(0,y,.28),.28,1.03,'steel',(0,R,0),n=20,bevel=.03)
        for x in [-.57,.57]: C('Drum end bearing',(x,y,.28),.14,.1,'navy',(0,R,0),n=12)
    B('Compactor frame',(0,0,.48),(1.1,1.1,.18),'navy')
    B('Red motor hood',(0,0,.85),(.77,.84,.61),'red',.1)
    vent(0,-.441,.85,.52,.28,4)
    C('Fuel cap',(.17,.13,1.17),.08,.055,'navy',n=12)
    for x in [-.38,.38]: rod('Control yoke',(x,.39,.74),(x,1.0,1.48),.045,'steel')
    rod('Soft control grip',(-.42,1,1.48),(.42,1,1.48),.065,'navy')
    B('Throttle housing',(.15,.99,1.49),(.19,.15,.14),'yellow')


@asset('works-concrete-test-bench','Concrete sample bench',family='works',
       description='Site quality-control bench holding sample cubes, a slump cone and a chunky measuring staff.',
       tags=['crane-yard','workbench','science'])
def concrete_test_bench():
    for x in [-.68,.68]:
        for y in [-.3,.3]: B('Bench leg',(x,y,.47),(.1,.1,.94),'blue')
    B('Worktop',(0,0,1.0),(1.7,.86,.14),'wood_light')
    B('Lower shelf',(0,0,.28),(1.5,.69,.08),'blue')
    for x,y in [(-.52,-.15),(-.2,.08)]: B('Concrete sample',(x,y,1.19),(.24,.25,.25),'concrete',.025)
    C('Slump-cone foot',(.4,.04,1.095),.27,.05,'navy',n=12)
    C('Slump cone',(.4,.04,1.34),.24,.45,'yellow',r2=.12,n=12)
    C('Slump top opening',(.4,.04,1.57),.085,.018,'navy',n=12,bevel=0)
    B('Measuring staff',(.71,.26,1.59),(.08,.05,1.05),'cream')
    for z in [1.17,1.32,1.47,1.62,1.77,1.92]: B('Staff tick',(.71,.225,z),(.055,.01,.025),'red',0)
    B('Sample tray',(0,-.35,.35),(.52,.32,.13),'red')


@asset('works-water-sampler','Reservoir sampling station',family='works',
       description='Blue sampling stand with brass taps, visible specimen bottles and a separate dial.',
       tags=['dam','science','reservoir'])
def water_sampler():
    B('Sampler plinth',(0,0,.08),(.9,.7,.16),'concrete')
    B('Sampler pedestal',(0,.15,.69),(.23,.3,1.15),'blue')
    B('Bottle shelf',(0,-.13,.92),(.97,.59,.09),'steel')
    B('Tap backboard',(0,.13,1.36),(.9,.13,.71),'blue',.05)
    for x in [-.28,0,.28]:
        tube('Sample tap',[(x,.03,1.55),(x,-.19,1.55),(x,-.19,1.42)],.035,'brass')
        C('Bottle body',(x,-.17,1.11),.09,.28,'aqua',n=12)
        C('Sample bottle cap',(x,-.17,1.27),.07,.05,'cream',n=12)
        B('Sample label',(x,-.258,1.10),(.12,.02,.1),'cream',.008)
    gauge(0,.035,1.81,.15)
    C('Incoming pipe',(0,.31,.83),.05,1.3,'steel',n=10)


@asset('works-pump-skid','Bluewater pump skid',family='works',
       description='Open skid containing a round centrifugal pump, ribbed motor and oversized red isolator.',
       tags=['dam','pump','machine'])
def pump_skid():
    for y in [-.37,.37]: B('Skid runner',(0,y,.1),(1.75,.16,.2),'navy')
    B('Pump mounting bed',(0,0,.27),(1.55,.76,.13),'steel')
    C('Centrifugal housing',(-.43,0,.72),.39,.3,'blue',(R,0,0),n=20,bevel=.045)
    hollow_cylinder('Pump inlet',(-.43,-.28,.72),.17,.12,.33,'blue',(R,0,0))
    hollow_cylinder('Inlet flange',(-.43,-.47,.72),.24,.12,.08,'steel',(R,0,0))
    C('Electric motor',(.32,0,.68),.27,.68,'blue',(0,R,0),n=16)
    for x in [.05,.19,.33,.47,.61]: C('Motor cooling rib',(x,0,.68),.3,.035,'navy',(0,R,0),n=16,bevel=0)
    B('Terminal box',(.3,0,1.0),(.29,.28,.16),'blue')
    tube('Outlet elbow',[(-.43,.05,1.03),(-.43,.05,1.27),(-.04,.05,1.27)],.12,'blue')
    hollow_cylinder('Outlet collar',(-.03,.05,1.27),.17,.085,.07,'steel',(0,R,0),n=12)
    T('Isolation handle',(-.43,.05,1.43),.19,.035,'red',n=16)
    rod('Handle bar',(-.62,.05,1.43),(-.24,.05,1.43),.025,'red')


@asset('works-cable-capstan','Cable-pull capstan',family='works',
       description='Portable cable winch with a wound drum, forked frame and visible crank handle.',
       tags=['crane-yard','dam','winch'])
def cable_capstan():
    B('Winch base',(0,0,.09),(1.0,.72,.18),'yellow')
    for x in [-.39,.39]: B('Fork upright',(x,0,.53),(.13,.43,.78),'yellow')
    C('Cable drum',(0,0,.67),.22,.67,'navy',(0,R,0),n=16)
    for x in [-.32,.32]: C('Drum cheek',(x,0,.67),.34,.075,'blue',(0,R,0),n=16)
    for x in [-.21,-.14,-.07,0,.07,.14,.21]: T('Wound cable',(x,0,.67),.226,.026,'steel',(0,R,0),n=16)
    rod('Crank shaft',(.43,0,.67),(.57,0,.67),.05,'navy')
    rod('Crank arm',(.57,0,.67),(.57,-.26,.9),.045,'navy')
    rod('Crank grip',(.57,-.26,.9),(.8,-.26,.9),.065,'red')
    tube('Leading cable',[(0,-.22,.67),(0,-.48,.63),(.1,-.65,.38)],.025,'steel')
    T('Cable eye',(.1,-.67,.31),.08,.028,'steel',(R,0,0),n=12)


@asset('works-site-radio','Hard-hat site radio',family='works',
       description='Blue twin-speaker worksite radio inside a yellow shock frame; shaped handle and bent aerial.',
       tags=['crane-yard','sound','small'],tier='small')
def site_radio():
    B('Radio housing',(0,0,.31),(.86,.32,.53),'blue',.06)
    for x in [-.27,.27]:
        C('Speaker surround',(x,-.18,.3),.17,.05,'navy',(R,0,0),n=16)
        C('Speaker cone',(x,-.211,.3),.115,.02,'metal',(R,0,0),n=16)
    B('Tuning display',(0,-.18,.44),(.17,.03,.1),'aqua',.01)
    C('Volume knob',(0,-.21,.23),.065,.06,'cream',(R,0,0),n=12)
    for x in [-.47,.47]:
        tube('Shock cage',[(x,-.2,.06),(x,-.2,.62),(x,.2,.62),(x,.2,.06)],.045,'yellow')
        B('Rubber foot',(x,0,.045),(.15,.45,.09),'rubber')
    handle('Radio handle',0,0,.58,.45,.18,'yellow')
    tube('Aerial',[(.29,.1,.59),(.29,.1,.85),(.52,.13,1.18)],.018,'steel')


@asset('works-wheel-chocks','Linked wheel chocks',family='works',
       description='Two hollow-profile wheel wedges linked by a carry cord, with chunky tread ribs.',
       tags=['crane-yard','safety','small'],tier='small')
def wheel_chocks():
    for xoff in [-.34,.34]:
        xy=[(xoff-.23,.025),(xoff+.23,.025),(xoff+.23,.31),(xoff+.12,.35),(xoff-.23,.12)]
        profile('Wheel wedge',xy,.39,'yellow')
        for i in range(4):
            x=xoff-.16+i*.09
            z=.12+(x-(xoff-.23))*(.23/.35)+.018
            B('Chock tread',(x,0,z),(.035,.43,.025),'navy',.006,rot=(0,-math.atan(.23/.35),0))
    tube('Chock carry rope',[(-.11,.21,.15),(-.1,.42,.13),(0,.49,.09),(.1,.42,.13),(.11,.21,.15)],.025,'navy')


@asset('works-lifting-spreader','Forked lifting spreader',family='works',
       description='Yellow beam with raised lift eye and two separated hooks, resting on a timber maintenance cradle.',
       tags=['crane-yard','lifting','rigging'])
def lifting_spreader():
    B('Spreader web',(0,0,.87),(1.95,.18,.28),'yellow')
    for z in [.72,1.02]: B('Spreader flange',(0,0,z),(2.05,.4,.07),'yellow')
    for x in [-.84,.84]:
        rod('Suspension stay',(x,0,1.04),(0,0,1.68),.035,'steel')
        tube('End hook',[(x,0,.72),(x,0,.42),(x+.13,0,.31),(x+.25,0,.43),(x+.25,0,.55)],.055,'navy')
        B('Spreader stiffener',(x,0,.86),(.075,.37,.25),'yellow')
    T('Lift eye',(0,0,1.75),.14,.047,'navy',(R,0,0),n=16)
    for x in [-.53,.53]:
        B('Cradle foot',(x,0,.07),(.16,.65,.14),'wood_dark')
        B('Cradle upright',(x,0,.37),(.14,.16,.64),'wood_dark')
        B('Cradle saddle',(x,0,.66),(.26,.5,.12),'wood')
    for x in [-.6,.6]: B('Beam end safety patch',(x,-.103,.87),(.18,.02,.2),'navy',.005,rot=(0,.25,0))


@asset('works-inspection-hatch','Raised inspection hatch',family='works',
       description='Low concrete access curb with hinged blue hatch, latch and distinct raised stiffeners.',
       tags=['dam','infrastructure','hatch'])
def inspection_hatch():
    B('Concrete curb',(0,0,.16),(1.26,1.0,.32),'concrete',.07)
    B('Hatch gasket',(0,0,.34),(1.1,.85,.055),'navy')
    B('Hatch lid',(0,0,.39),(1.05,.81,.08),'blue')
    for x in [-.3,0,.3]: B('Raised hatch rib',(x,0,.445),(.055,.65,.045),'blue')
    for x in [-.33,.33]: C('Hatch hinge',(x,.43,.4),.055,.2,'steel',(0,R,0),n=12)
    handle('Hatch handle',0,-.2,.45,.27,.11,'steel')
    B('Hasp',(0,-.46,.34),(.12,.09,.2),'steel')
    B('Hasp lock',(0,-.52,.3),(.12,.07,.13),'yellow')


@asset('works-hoist-control','Hoist control perch',family='works',
       description='Freestanding mushroom-head emergency-stop control with hanging yellow pendant and cable.',
       tags=['crane-yard','control','safety'])
def hoist_control():
    B('Control base',(0,0,.055),(.6,.53,.11),'navy')
    C('Control stanchion',(0,.08,.75),.075,1.42,'blue',n=12)
    B('Top control enclosure',(0,.04,1.51),(.42,.32,.31),'blue',.045)
    C('Red emergency mushroom',(-.08,-.16,1.54),.105,.08,'red',(R,0,0),n=16)
    B('Pendant body',(.34,-.03,.88),(.21,.15,.5),'yellow',.045)
    for z,col in [(.75,'red'),(.9,'green'),(1.04,'navy')]: C('Pendant button',(.34,-.12,z),.045,.025,col,(R,0,0),n=10)
    tube('Pendant cable',[(.1,.15,1.63),(.24,.21,1.84),(.48,.19,1.8),(.57,.05,1.5),(.34,-.03,1.13)],.028,'rubber')


@asset('works-service-jack','Long-reach service jack',family='works',
       description='Low red wheeled service jack with forked chassis, raised lift saddle and long handle.',
       tags=['crane-yard','workshop','mechanic'])
def service_jack():
    for x in [-.25,.25]:
        B('Jack chassis rail',(x,0,.19),(.13,1.13,.22),'red')
        C('Front jack wheel',(x,-.45,.14),.14,.13,'steel',(0,R,0),n=12)
        C('Rear swivel wheel',(x,.43,.09),.09,.12,'navy',(0,R,0),n=10)
    B('Hydraulic ram',(0,.12,.26),(.26,.63,.16),'navy')
    beam('Lift arm', (0,.25,.25),(0,-.35,.52),.18,'red',.3)
    C('Lift saddle',(0,-.35,.56),.18,.08,'navy',n=12)
    rod('Pump handle',(0,.47,.25),(0,1.05,1.19),.038,'steel')
    rod('Handle grip',(0,.99,1.09),(0,1.12,1.3),.057,'navy')


@asset('works-dam-gauge','Reservoir level pedestal',family='works',
       description='Large cream pressure dial over a blue pedestal with red operating lever and clear tall sight strip.',
       tags=['dam','measurement','control'])
def dam_gauge():
    B('Gauge footing',(0,0,.07),(.72,.65,.14),'concrete')
    B('Gauge column',(0,.06,.84),(.32,.31,1.45),'blue')
    gauge(0,-.15,1.6,.39,.7)
    B('Level sight surround',(.3,.02,1.0),(.16,.16,.94),'navy')
    B('Sight glass',(.3,-.07,1.0),(.095,.025,.8),'aqua')
    B('Water line',(.3,-.088,.88),(.09,.012,.52),'blue',0)
    for z in [.65,.8,.95,1.1,1.25,1.4]: B('Sight gauge tick',(.39,-.09,z),(.06,.02,.025),'cream',0)
    rod('Operating lever',(-.16,-.05,.71),(-.48,-.05,1.01),.032,'steel')
    S('Lever grip',(-.48,-.05,1.01),(.075,.075,.075),'red')


@asset('works-spillway-actuator','Spillway gate actuator',family='works',
       description='Braced yellow gate lift with exposed screw, travelling blue block and red handwheel.',
       tags=['dam','mechanism','gate'])
def spillway_actuator():
    for x in [-.45,.45]:
        B('Actuator foot',(x,0,.07),(.4,.61,.14),'concrete')
        B('Upright frame',(x,0,.92),(.14,.26,1.7),'yellow')
    B('Actuator crosshead',(0,0,1.77),(1.15,.45,.21),'yellow')
    C('Screw shaft',(0,0,.9),.065,1.7,'steel',n=12)
    for z in [.29,.44,.59,.74,.89,1.04,1.19,1.34,1.49]: T('Screw thread',(0,0,z),.076,.017,'navy',n=12)
    B('Travelling carriage',(0,0,.6),(.65,.32,.26),'blue')
    B('Gate pushrod',(0,0,.24),(.14,.18,.45),'steel')
    T('Gate handwheel',(0,0,2.02),.33,.045,'red',n=20)
    for a in [0,PI/2,PI,3*PI/2]: rod('Wheel spoke',(0,0,2.02),(math.cos(a)*.3,math.sin(a)*.3,2.02),.028,'red')
    C('Wheel hub',(0,0,1.95),.075,.2,'navy',n=12)


@asset('works-stoplog-rack','Stoplog storage rack',family='works',
       description='Removable blue spillway boards carried on a yellow storage cradle, with exposed lift eyes.',
       tags=['dam','storage','infrastructure'])
def stoplog_rack():
    for x in [-.72,.72]:
        B('Rack ground skid',(x,0,.09),(.18,.92,.18),'yellow')
        B('Rack upright',(x,.31,.57),(.14,.14,1.04),'yellow')
    for i in range(3):
        y=-.28+i*.28
        B('Stoplog plank',(0,y,.6),(1.85,.17,.78),'blue')
        B('Stoplog seal',(0,y-.09,.26),(1.8,.035,.1),'rubber')
        for x in [-.61,.61]: T('Stoplog lift eye',(x,y,1.03),.08,.025,'steel',(R,0,0),n=12)
        for x in [-.8,.8]: B('Stoplog end shoe',(x,y,.6),(.13,.22,.81),'steel')


@asset('works-hose-cart','Maintenance hose cart',family='works',
       description='Blue side-cheek hose reel on a yellow push cart, with a deliberately loose nozzle tail.',
       tags=['dam','crane-yard','cart'])
def hose_cart():
    for x in [-.49,.49]:
        wheel(x,.12,.23,.23,.13,'yellow')
        rod('Frame leg',(x,-.35,.04),(x,.14,.76),.045,'yellow')
        rod('Handle upright',(x,.14,.55),(x,.45,1.19),.045,'yellow')
    rod('Push handle',(-.49,.45,1.19),(.49,.45,1.19),.06,'navy')
    C('Hose core',(0,0,.72),.23,.7,'navy',(0,R,0),n=16)
    for x in [-.36,.36]: C('Blue reel cheek',(x,0,.72),.4,.065,'blue',(0,R,0),n=20)
    for x in [-.24,-.12,0,.12,.24]: T('Yellow hose wrap',(x,0,.72),.29,.052,'yellow',(0,R,0),n=14)
    tube('Loose hose tail',[(0,-.31,.72),(0,-.55,.48),(.28,-.64,.17),(.56,-.6,.12)],.043,'yellow')
    rod('Brass hose nozzle',(.56,-.6,.12),(.8,-.62,.12),.058,'brass')
    rod('Reel crank',(.4,0,.72),(.53,0,.72),.04,'navy')
    rod('Crank arm',(.53,0,.72),(.53,.18,.86),.035,'navy')


@asset('wilds-ranger-cabinet','Pines ranger cabinet',family='wilds',
       description='Weather-roofed green trail cabinet with a relief map, leaf pockets and stout timber feet.',
       tags=['whispering-pines','ranger','trail'],tier='hero')
def ranger_cabinet():
    for x in [-.58,.58]: B('Timber cabinet post',(x,.13,1.0),(.17,.19,2.0),'wood_dark')
    B('Ranger cabinet',(0,0,1.38),(1.34,.45,1.15),'green',.06)
    B('Cream map board',(-.15,-.244,1.53),(.78,.045,.73),'cream')
    for x,z,r in [(-.39,1.42,.18),(-.16,1.68,.16),(.02,1.52,.14)]:
        profile('Map mountain relief',[(x-r,z-.12),(x+r,z-.12),(x,z+.13)],.022,'moss',y=-.278)
    tube('Map river',[(-.46,-.303,1.72),(-.25,-.303,1.62),(-.32,-.303,1.49),(-.14,-.303,1.27)],.022,'aqua')
    for z in [1.15,1.39,1.63]:
        B('Leaflet pocket',(.45,-.29,z),(.24,.17,.17),'wood_light')
        B('Trail leaflet',(.45,-.31,z+.07),(.16,.025,.17),'cream',.005,rot=(.12,0,-.05))
    for s in [-1,1]:
        B('Cabinet pitched roof',(s*.38,0,2.07),(.87,.82,.11),'wood_dark',.025,rot=(0,s*.27,0))
    B('Cabinet header',(0,-.26,1.97),(1.08,.08,.18),'wood_light')
    hoof_mark(0,-.308,1.97,.17,'green')


@asset('wilds-trail-backpack','Long-walk backpack',family='wilds',
       description='Pine-green loaded rucksack with golden bedroll, deep front pocket and visible shoulder straps.',
       tags=['mount-gigga','camping','hiking'])
@at_scale(.57)
def trail_backpack():
    B('Backpack body',(0,0,.51),(.68,.43,.92),'green',.14)
    B('Top flap',(0,-.03,1.0),(.73,.49,.21),'moss',.08)
    B('Front pocket',(0,-.28,.49),(.5,.2,.43),'moss',.08)
    for x in [-.22,.22]:
        B('Pocket webbing',(x,-.4,.49),(.065,.025,.43),'wood_dark',.009)
        B('Upper pack webbing',(x,-.238,.84),(.065,.025,.26),'wood_dark',.009)
        B('Front clasp',(x,-.424,.69),(.1,.035,.12),'brass',.01)
        tube('Shoulder strap',[(x,.24,.91),(x,.43,.86),(x,.46,.37),(x,.25,.19)],.055,'wood_dark')
    for x in [-.42,.42]: B('Side pocket',(x,0,.44),(.19,.36,.38),'green',.065)
    C('Rolled sleep mat',(0,.0,1.24),.19,.93,'yellow',(0,R,0),n=16,bevel=.03)
    for x in [-.3,.3]: T('Bedroll binding',(x,0,1.24),.193,.025,'wood_dark',(0,R,0),n=16)
    C('Bedroll end spiral',(.48,0,1.24),.11,.016,'hay',(0,R,0),n=12,bevel=0)
    handle('Pack lifting loop',0,.1,1.03,.19,.13,'wood_dark')


@asset('wilds-camp-stove','Two-burner trail kitchen',family='wilds',
       description='Open red camping stove with two dark burner grates, folding windscreen and a little kettle.',
       tags=['whispering-pines','camping','cooking'])
@at_scale(.6)
def camp_stove():
    for x in [-.43,.43]:
        for y in [-.21,.21]: B('Stove rubber foot',(x,y,.045),(.13,.12,.09),'rubber')
    B('Stove case',(0,0,.17),(1.04,.61,.2),'red',.05)
    B('Enamel cooktop',(0,0,.285),(.91,.5,.035),'cream')
    for x in [-.25,.25]:
        C('Burner well',(x,0,.31),.17,.035,'navy',n=16)
        for a in [0,PI/2]: B('Pot grate',(x,0,.35),(.39,.035,.035),'steel',.006,rot=(0,0,a))
        C('Flame knob',(x,-.32,.17),.065,.045,'navy',(R,0,0),n=12)
    B('Upright stove lid',(0,.29,.67),(1.04,.055,.79),'red',.03,rot=(.08,0,0))
    for x in [-.49,.49]: B('Windshield',(x,.1,.53),(.035,.41,.43),'metal',.02)
    C('Kettle belly',(-.25,0,.52),.17,.31,'teal',n=16,bevel=.055)
    C('Kettle lid',(-.25,0,.7),.17,.045,'navy',n=16)
    C('Kettle knob',(-.25,0,.75),.05,.06,'wood_dark',n=10)
    tube('Kettle handle',[(-.4,0,.65),(-.42,0,.89),(-.08,0,.89),(-.1,0,.65)],.028,'navy')
    tube('Kettle spout',[(-.08,-.03,.54),(.05,-.03,.61),(.09,-.03,.71)],.045,'teal')


@asset('wilds-folding-chair','Pines folding chair',family='wilds',
       description='Red canvas camp chair with crossed metal legs, wood armrests and a useful relaxed back angle.',
       tags=['whispering-pines','camping','seat'])
def folding_chair():
    for x in [-.35,.35]:
        rod('Crossed chair leg',(x,-.37,.035),(x,.28,.77),.035,'steel')
        rod('Crossed chair leg',(x,.4,.035),(x,-.29,.77),.035,'steel')
        for y in [-.37,.4]: B('Chair foot',(x,y,.045),(.12,.15,.09),'navy')
        rod('Backrest upright',(x,.27,.52),(x,.43,1.15),.035,'steel')
        B('Wood armrest',(x,-.02,.79),(.12,.62,.065),'wood_light')
    B('Canvas seat',(0,0,.53),(.71,.6,.055),'red',.015,rot=(.04,0,0))
    B('Canvas back',(0,.36,.9),(.72,.045,.46),'red',.015,rot=(.24,0,0))
    for x in [-.3,.3]: B('Canvas side seam',(x,.334,.9),(.034,.02,.43),'cream',.005,rot=(.24,0,0))
    hoof_mark(0,.327,.92,.2,'cream')


@asset('wilds-storm-lantern','Copper trail lantern',family='wilds',
       description='Squat orange storm lantern with a protected warm globe, wide hat and arched handle.',
       tags=['whispering-pines','camping','light'],tier='small')
@at_scale(.46)
def storm_lantern():
    C('Fuel reservoir',(0,0,.13),.24,.25,'orange',n=16,r2=.2,bevel=.025)
    C('Warm glass globe',(0,0,.4),.16,.33,'cream',n=16,r2=.13,bevel=.04)
    for a in [0,PI/2,PI,3*PI/2]: rod('Lantern cage',(math.cos(a)*.2,math.sin(a)*.2,.2),(math.cos(a)*.2,math.sin(a)*.2,.59),.021,'navy')
    C('Ventilator hat',(0,0,.62),.25,.15,'orange',r2=.12,n=16)
    C('Lantern top cap',(0,0,.73),.12,.07,'navy',n=12)
    tube('Arched carry wire',[(-.2,0,.51),(-.3,0,.76),(-.18,0,.97),(.18,0,.97),(.3,0,.76),(.2,0,.51)],.025,'navy')
    C('Fuel knob',(.21,-.07,.18),.04,.06,'brass',(0,R,0),n=10)


@asset('wilds-ridge-weather-mast','Ridge weather mast',family='wilds',
       description='Portable alpine weather mast with three-cup anemometer, orange wind vane and striped support legs.',
       tags=['mount-gigga','weather','science'])
def ridge_weather_mast():
    for a in [-PI/2,PI/6,5*PI/6]:
        rod('Mast tripod',(math.cos(a)*.52,math.sin(a)*.52,.04),(0,0,.82),.045,'yellow')
    C('Weather mast',(0,0,1.08),.065,2.1,'cream',n=12)
    for z in [.4,.9,1.4]: C('Mast visibility band',(0,0,z),.068,.15,'red',n=12,bevel=0)
    B('Data recorder',(0,-.16,.84),(.36,.25,.38),'navy')
    B('Recorder screen',(0,-.293,.9),(.23,.02,.12),'aqua')
    C('Anemometer spindle',(0,0,2.28),.035,.32,'navy',n=10)
    for a in [0,2*PI/3,4*PI/3]:
        x,y=math.cos(a)*.39,math.sin(a)*.39
        rod('Anemometer arm',(0,0,2.34),(x,y,2.34),.023,'navy')
        wind_cup((x,y,2.34),a)
    rod('Wind vane axle',(-.53,0,1.95),(.57,0,1.95),.027,'steel')
    profile('Wind vane tail',[(-.56,1.76),(-.23,1.87),(-.23,2.05),(-.56,2.14)],.045,'orange')
    profile('Wind arrow',[(.34,1.84),(.65,1.95),(.34,2.06)],.05,'orange')


@asset('wilds-summit-register','Summit register capsule',family='wilds',
       description='Red watertight summit register on a stone plinth with a cream identification band and tiny book shelf.',
       tags=['mount-gigga','summit','discovery'])
def summit_register():
    C('Summit cairn foot',(0,0,.16),.48,.32,'stone',n=7,r2=.39,bevel=.04)
    C('Summit plinth',(0,0,.47),.31,.36,'stone',n=7,r2=.27,bevel=.03)
    C('Register capsule',(0,0,.98),.22,.74,'red',n=16,bevel=.06)
    C('Register cream band',(0,0,1.02),.223,.23,'cream',n=16,bevel=.005)
    C('Register screw lid',(0,0,1.39),.25,.12,'navy',n=12)
    handle('Capsule handle',0,0,1.45,.22,.12,'navy')
    B('Register shelf',(0,-.3,.7),(.49,.43,.055),'wood_dark')
    B('Visitor log',(0,-.34,.755),(.33,.24,.045),'yellow',.01,rot=(0,0,-.12))
    B('Log page edge',(.012,-.34,.784),(.29,.2,.014),'cream',.002,rot=(0,0,-.12))
    tube('Register tether',[(.22,0,.81),(.36,-.2,.68),(.25,-.49,.7),(.08,-.44,.78)],.015,'navy')
    hoof_mark(0,-.225,1.02,.2,'red')


@asset('wilds-rescue-stretcher','Mountain rescue rack',family='wilds',
       description='High-visibility rescue stretcher stored upright on an A-frame, with broad straps and a first-aid case.',
       tags=['mount-gigga','ranger','rescue'],tier='hero')
def rescue_stretcher():
    for x in [-.46,.46]:
        beam('Rack front leg',(x,-.25,.035),(x,.06,1.65),.09,'wood_dark')
        beam('Rack rear leg',(x,.49,.035),(x,.06,1.65),.09,'wood_dark')
    B('Rack ground shelf',(0,.05,.16),(1.05,.7,.12),'wood_dark')
    B('Stretcher canvas',(0,-.13,1.03),(.64,.08,1.56),'orange',.12)
    for x in [-.4,.4]:
        rod('Stretcher side pole',(x,-.13,.22),(x,-.13,1.88),.04,'steel')
        for z in [.27,1.83]: C('Stretcher hand grip',(x,-.13,z),.053,.25,'navy',n=10)
    for z in [.51,.95,1.42]:
        B('Rescue strap',(0,-.19,z),(.7,.035,.11),'navy')
        B('Strap buckle',(0,-.217,z),(.13,.025,.14),'cream')
    B('First aid case',(.72,.03,.34),(.44,.36,.57),'red',.06)
    handle('Medical case handle',.72,.03,.64,.23,.1,'navy')
    B('Medical cross upright',(.72,-.163,.36),(.065,.025,.22),'cream',.006)
    B('Medical cross bar',(.72,-.163,.36),(.22,.025,.065),'cream',.006)


@asset('wilds-bird-feeder','Ranger bird feeding station',family='wilds',
       description='Timber feeder with open sheltered tray, fat seed hopper, perches and a red pitched roof.',
       tags=['whispering-pines','wildlife','ranger'])
def bird_feeder():
    for a in [0,PI/2]: B('Feeder cross foot',(0,0,.06),(.81,.13,.12),'wood_dark',rot=(0,0,a))
    B('Feeder post',(0,0,.78),(.14,.14,1.47),'wood')
    B('Seed tray',(0,0,1.39),(.81,.63,.1),'wood_light')
    for x in [-.36,.36]: B('Tray side rim',(x,0,1.46),(.07,.63,.1),'wood_dark')
    for y in [-.28,.28]: B('Tray end rim',(0,y,1.46),(.8,.07,.1),'wood_dark')
    C('Seed hopper',(0,0,1.7),.19,.48,'hay',n=8,r2=.14)
    for x in [-.29,.29]: B('Roof support',(x,0,1.77),(.065,.065,.6),'wood_dark')
    for s in [-1,1]: B('Feeder pitched roof',(s*.23,0,2.1),(.56,.81,.08),'red',.02,rot=(0,s*.37,0))
    for y in [-.42,.42]: rod('Bird perch',(-.48,y,1.38),(.48,y,1.38),.025,'wood_dark')
    for x,y in [(-.23,-.13),(.17,-.15),(.25,.12),(-.19,.15)]: S('Seed heap',(x,y,1.46),(.1,.07,.045),'hay',n=8)


@asset('wilds-gnawed-stump','Beaver breakfast stump',family='wilds',
       description='Beaver-felled waterside stump: bark trunk with root flares, an off-centre pale pencil-point gnaw, the felled log and scattered wood chips.',
       tags=['whispering-pines','wildlife','river'])
def gnawed_stump():
    # A straight bark trunk with a cut lip, then a pale off-centre pencil point.
    # The first version tapered from the ground up and read as a snowy peak.
    verts=[]
    n=10
    rings=[(.50,0,0),(.41,.10,0),(.36,.26,0),(.35,.56,0),(.30,.60,.01),(.19,.80,.05),(.06,1.02,.10)]
    for ring,(radius,z,shift) in enumerate(rings):
        for i in range(n):
            a=i*2*PI/n
            rr=radius*(1+.07*math.sin(i*2.4))
            zz=z+(.04*math.sin(i*1.9) if ring>=4 else 0)
            verts.append((rr*math.cos(a)+shift,rr*math.sin(a),zz))
    k=len(rings)
    faces=[tuple(reversed(range(n)))]
    for j in range(k-1):
        faces += [(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for i in range(n)]
    faces.append(tuple(range((k-1)*n,k*n)))
    data=bpy.data.meshes.new('Asymmetric beaver gnaw')
    data.from_pydata(verts,[],faces)
    data.materials.append(material('wood_dark'))
    data.materials.append(material('wood_light'))
    for p in data.polygons: p.material_index=1 if p.index>=1+3*n else 0
    obj=bpy.data.objects.new('Asymmetric beaver gnaw',data)
    bpy.context.collection.objects.link(obj)
    for a in [0,PI*.4,PI*.8,PI*1.2,PI*1.6]:
        x,y=math.cos(a),math.sin(a)
        beam('Flared tree root',(x*.1,y*.1,.22),(x*.66,y*.66,.06),.13,'wood_dark')
    for i,(x,y,zrot) in enumerate([(.65,-.33,.2),(-.56,-.46,-.8),(.05,-.66,.6),(-.76,.11,-.3)]):
        B('Chewed wood chip',(x,y,.04),(.21,.12,.07),'wood_light',.015,rot=(0,.1,zrot))
    # The felled top: a short log lying beside the stump with its own gnawed point.
    d=Vector((math.cos(.5),math.sin(.5),0))
    mid=Vector((.30,.62,.15))
    C('Felled log',tuple(mid),.15,.86,'wood_dark',rot=(0,R,.5),n=10)
    C('Felled log gnaw',tuple(mid+d*.53),.15,.20,'wood_light',rot=(0,R,.5),n=10,r2=.03)
    C('Felled log cut end',tuple(mid-d*.435),.14,.012,'wood_light',rot=(0,R,.5),n=10)


@asset('wilds-trail-camera','Wildlife camera post',family='wilds',
       description='Green weatherproof trail camera with deep lens hood, sensor window, solar cap and strapped post.',
       tags=['whispering-pines','wildlife','camera'])
def trail_camera():
    B('Camera post',(0,.09,.79),(.19,.2,1.58),'wood_dark')
    B('Trail camera body',(0,-.08,1.31),(.41,.27,.49),'green',.045)
    C('Camera lens hood',(0,-.252,1.36),.105,.12,'navy',(R,0,0),n=16)
    C('Camera lens',(0,-.32,1.36),.069,.018,'aqua',(R,0,0),n=16,bevel=0)
    B('Motion sensor',(0,-.225,1.15),(.22,.026,.13),'cream',.025)
    for x in [-.13,.13]: S('IR lamp',(x,-.232,1.49),(.035,.018,.035),'red',n=8)
    for z in [1.13,1.5]: B('Post strap',(0,.21,z),(.26,.04,.07),'navy')
    B('Solar sun cap',(0,-.08,1.63),(.56,.46,.065),'navy',.02,rot=(.2,0,0))
    for x in [-.15,0,.15]: B('Solar panel cell',(x,-.093,1.67),(.12,.34,.012),'blue',.003,rot=(.2,0,0))
    B('Post footing',(0,.09,.045),(.33,.33,.09),'stone')


@asset('wilds-rope-rack','Climbing rope drying rack',family='wilds',
       description='A-frame drying rack carrying two broad rope coils, a helmet and a chunky carabiner.',
       tags=['mount-gigga','climbing','ranger'])
def rope_rack():
    for x in [-.54,.54]:
        beam('Drying rack front',(x,-.35,.04),(x,0,1.57),.09,'wood')
        beam('Drying rack rear',(x,.35,.04),(x,0,1.57),.09,'wood')
    rod('Rope rack crossbar',(-.7,0,1.52),(.7,0,1.52),.065,'wood_dark')
    for x,col in [(-.27,'orange'),(.28,'yellow')]:
        for i in range(4):
            obj=T('Climbing rope loop',(x,-.1-i*.055,1.08),.3,.026,col,(R,0,0),n=20)
            obj.scale.y=1.25
        B('Rope coil tie',(x,-.23,1.39),(.13,.27,.1),'navy')
    T('Carabiner',(.63,-.01,1.3),.12,.025,'steel',(R,0,0),n=12)
    S('Climbing helmet',(-.65,0,.22),(.23,.25,.18),'red')
    B('Helmet dark rim',(-.65,-.02,.12),(.42,.45,.05),'navy')


@asset('wilds-boot-brush','Muddy-hoof boot brush',family='wilds',
       description='Low three-sided trail brush with an upright balance rail and a muddy hoof-mark plate.',
       tags=['whispering-pines','trail','utility'])
def boot_brush():
    B('Brush base',(0,0,.07),(.69,.49,.14),'wood_dark')
    B('Floor bristles',(0,0,.17),(.46,.34,.12),'hay')
    for x in [-.27,.27]:
        B('Side brush timber',(x,0,.23),(.1,.43,.28),'wood')
        B('Side bristles',(x+(.06 if x<0 else -.06),0,.25),(.1,.31,.18),'hay')
    tube('Balance handle',[(.38,.13,.04),(.38,.13,1.07),(.15,.13,1.07)],.04,'green')
    B('Trail-use badge',(.38,.08,.83),(.19,.055,.24),'green')
    hoof_mark(.38,.047,.83,.16,'cream')
    for x in [-.16,-.08,0,.08,.16]:
        for y in [-.12,-.04,.04,.12]:
            C('Floor bristle tuft',(x,y,.265),.026,.09,'wood_light',n=6,r2=.018,bevel=0)
    for x in [-.21,.21]:
        for y in [-.12,-.04,.04,.12]:
            for z in [.22,.29]:
                C('Side bristle tuft',(x,y,z),.025,.09,'wood_light',(0,R,0),n=6,bevel=0)


@asset('wilds-food-locker','Camp food locker',family='wilds',
       description='Raised green wildlife-proof food locker with a recessed latch, pale trim and a shallow drip cap.',
       tags=['whispering-pines','camping','storage'])
def food_locker():
    for x in [-.52,.52]:
        for y in [-.28,.28]: B('Locker leg',(x,y,.2),(.11,.11,.4),'navy')
    B('Locker body',(0,0,.87),(1.24,.73,1.16),'green',.055)
    B('Locker door',(0,-.389,.89),(1.08,.055,.98),'moss')
    for x in [-.48,.48]: B('Door upright trim',(x,-.423,.89),(.055,.022,.96),'cream')
    B('Recessed latch plate',(.28,-.433,.89),(.23,.035,.28),'navy')
    C('Recessed twist latch',(.28,-.461,.89),.07,.025,'steel',(R,0,0),n=12)
    B('Latch tab',(.28,-.482,.89),(.12,.025,.035),'cream')
    for z in [.52,1.24]: C('Heavy hinge',(-.52,-.42,z),.035,.17,'navy',n=10)
    B('Drip cap',(0,0,1.48),(1.36,.85,.08),'navy')
    hoof_mark(-.14,-.429,1.06,.23,'cream')


@asset('wilds-rain-collector','Ranger rain collector',family='wilds',
       description='Tripod rain gauge with broad catch funnel, cream measuring tube and small recording box.',
       tags=['whispering-pines','weather','science'])
def rain_collector():
    for a in [-PI/2,PI/6,5*PI/6]: rod('Rain gauge tripod',(math.cos(a)*.4,math.sin(a)*.4,.03),(0,0,.67),.035,'green')
    C('Gauge column',(0,0,.91),.12,1.18,'cream',n=16)
    funnel('Collector funnel',(0,0,1.64),.13,.37,.31,.035,'teal')
    T('Catch rim',(0,0,1.81),.35,.026,'teal',n=20)
    B('Gauge level strip',(0,-.13,.99),(.12,.018,.76),'aqua',.005)
    for z in [.69,.83,.97,1.11,1.25,1.39]: B('Gauge tick',(.1,-.133,z),(.06,.018,.025),'navy',0)
    B('Recording box',(.24,0,.61),(.26,.22,.31),'green')
    B('Recorder label',(.24,-.12,.64),(.16,.02,.13),'cream')


@asset('wilds-river-gauge','River measuring staff',family='wilds',
       description='Braced graduated river staff on a rock footing with a red flood marker and compact flow float.',
       tags=['whispering-pines','dam','river'])
def river_gauge():
    C('River staff stone',(0,0,.14),.35,.28,'stone',n=7,r2=.3,bevel=.035)
    B('Staff backing',(0,.04,1.08),(.22,.13,1.95),'wood_dark')
    B('Cream measuring staff',(0,-.04,1.12),(.17,.025,1.85),'cream',.005)
    for i in range(12):
        z=.27+i*.145
        B('Water depth graduation',(.035 if i%2 else 0,-.06,z),(.07 if i%2 else .14,.015,.027),'navy',0)
    B('Flood level marker',(.13,-.08,1.62),(.38,.05,.09),'red')
    beam('River staff brace',(0,.06,1.21),(0,.49,.11),.065,'wood_dark')
    C('Sample float',(.41,-.13,.23),.13,.36,'yellow',n=12,r2=.1)
    C('Float stem',(.41,-.13,.55),.027,.33,'navy',n=8)
    tube('Float tether',[(.1,.02,.4),(.3,.14,.29),(.41,-.13,.37)],.017,'wood_dark')


@asset('wilds-hiking-poles','Summit walking-pole bundle',family='wilds',
       description='Pair of stout adjustable hiking poles, held in an angled timber trail rack with wrist loops.',
       tags=['mount-gigga','hiking','small'])
def hiking_poles():
    B('Walking pole rack',(0,0,.07),(.6,.42,.14),'wood_dark')
    for i,x in enumerate([-.15,.15]):
        top=(x+(-.13 if i==0 else .13),.05,1.3)
        bottom=(x,-.03,.1)
        rod('Walking pole shaft',bottom,top,.027,'steel')
        rod('Coloured upper shaft',(x+(-.07 if i==0 else .07),.01,.76),top,.033,'red' if i==0 else 'yellow')
        rod('Pole foam grip',(top[0],top[1],1.18),(top[0],top[1],1.46),.055,'navy')
        T('Wrist loop',(top[0]+(.1 if i else -.1),top[1],1.35),.1,.018,'navy',(R,0,0),n=12)
        C('Pole basket',(x,-.03,.25),.09,.025,'navy',n=12,bevel=.005)
        C('Pole height collar',(x+(-.05 if i==0 else .05),0,.66),.041,.08,'navy',n=10)
    B('Pole rack brace',(0,.12,.22),(.45,.1,.25),'wood')


@asset('wilds-belay-bollard','Mount Gigga belay anchor',family='wilds',
       description='Rounded alpine anchor with two bolt plates and a loop of climbing rope gathered at its foot.',
       tags=['mount-gigga','climbing','anchor'])
def belay_bollard():
    C('Rock anchor foot',(0,0,.17),.49,.34,'stone',n=8,r2=.39,bevel=.04)
    C('Anchor bollard',(0,0,.61),.14,.71,'yellow',n=16,bevel=.03)
    C('Bollard cap',(0,0,.98),.22,.1,'yellow',n=16)
    for x in [-.26,.26]:
        B('Bolt plate',(x,-.02,.36),(.18,.24,.045),'steel')
        C('Anchor bolt',(x,-.02,.41),.05,.06,'navy',n=6,bevel=.005)
    for z in [.53,.6,.67]: T('Wrapped climbing rope',(0,0,z),.16,.026,'red',n=20)
    tube('Rope tail',[(.14,-.08,.54),(.35,-.3,.32),(.53,-.38,.12)],.026,'red')
    for r in [.17,.23,.29]: T('Rope resting coil',(.55,-.4,.05),r,.026,'red',n=20)


@asset('wilds-trail-gong','Pines trail gong',family='wilds',
       description='Small timber trail arch carrying a broad brass gong, hanging mallet and orange blaze.',
       tags=['whispering-pines','sound','discovery'])
def trail_gong():
    for x in [-.54,.54]:
        B('Gong upright',(x,0,.92),(.16,.18,1.84),'wood_dark')
        B('Gong ground foot',(x,0,.07),(.31,.54,.14),'stone')
    B('Gong lintel',(0,0,1.88),(1.45,.24,.17),'wood')
    for x in [-.28,.28]: tube('Gong hanging cord',[(x,0,1.87),(x,0,1.6),(x*.8,0,1.5)],.022,'wood_dark')
    C('Brass gong',(0,0,1.13),.44,.06,'brass',(R,0,0),n=24,bevel=.025)
    C('Raised gong boss',(0,-.05,1.13),.15,.08,'yellow',(R,0,0),n=16,bevel=.025)
    T('Gong edge',(0,-.03,1.13),.414,.021,'wood_light',(R,0,0),n=24)
    rod('Gong mallet',(.64,-.04,.54),(.64,-.04,1.11),.025,'wood_light')
    C('Mallet head',(.64,-.04,1.13),.08,.17,'navy',(0,R,0),n=12)
    tube('Mallet tether',[(.56,0,1.45),(.72,.05,1.29),(.64,-.04,1.08)],.016,'wood_dark')
    B('Orange trail blaze',(-.54,-.104,1.3),(.12,.026,.24),'orange')


@asset('wilds-map-table','Fold-out expedition table',family='wilds',
       description='Folding timber map table with raised ridge relief, blue river route, compass and strapped field case.',
       tags=['mount-gigga','ranger','camping'])
def map_table():
    for x in [-.55,.55]:
        beam('Table cross leg',(x,-.37,.03),(x,.31,.86),.065,'green')
        beam('Table cross leg',(x,.37,.03),(x,-.31,.86),.065,'green')
    B('Map tabletop',(0,0,.9),(1.47,.88,.1),'wood')
    B('Expedition map',(0,-.02,.96),(1.08,.63,.023),'cream',.006)
    for x,y in [(-.32,.09),(-.1,.12),(.1,.13)]:
        C('Relief map summit',(x,y,1.0),.15,.1,'moss',n=5,r2=.035,bevel=.005)
    tube('Map river',[(-.42,-.13,.981),(-.2,-.07,.982),(-.04,-.22,.982),(.23,-.19,.982)],.015,'aqua')
    C('Field compass',(.41,-.16,1.015),.105,.06,'brass',n=16)
    C('Compass face',(.41,-.16,1.05),.082,.012,'cream',n=16,bevel=0)
    rod('Compass pointer',(.37,-.19,1.06),(.45,-.13,1.06),.012,'red',n=6)
    B('Field case',(.35,.23,1.09),(.43,.26,.24),'green',.04)
    B('Case strap',(.35,.083,1.1),(.07,.02,.19),'wood_dark')
    handle('Field case handle',.35,.23,1.21,.2,.1,'wood_dark')
