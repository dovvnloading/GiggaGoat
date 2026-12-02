"""Original Baa-ardwalk and keeper/harbour reserve props.
Metres, Blender Z up, front -Y. Authored solid assemblies; no game hooks.
"""
import math
import bpy
from mathutils import Vector
from common import asset, material


def _finish(o,n,m,bevel=0):
    o.name=n; o.data.materials.append(material("#F7DB99" if m == "sand" else m))
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active=o
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        mod=o.modifiers.new('Soft manufactured edges','BEVEL')
        mod.width=bevel; mod.segments=2
        mod=o.modifiers.new('Weighted corner normals','WEIGHTED_NORMAL')
        mod.keep_sharp=True
    return o

def B(n,p,s,m='wood',rot=(0,0,0),b=.025):
    bpy.ops.mesh.primitive_cube_add(size=1,location=p,rotation=rot)
    o=bpy.context.object; o.dimensions=s
    return _finish(o,n,m,min(b,min(s)*.21))

def C(n,p,r,d,m='metal',axis='Z',r2=None,verts=16):
    rot={'Z':(0,0,0),'X':(0,math.pi/2,0),'Y':(math.pi/2,0,0)}[axis]
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r,depth=d,location=p,rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts,radius1=r,radius2=r2,depth=d,location=p,rotation=rot)
    return _finish(bpy.context.object,n,m,min(.015,r*.12,d*.08))

def S(n,p,s,m='white'):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,radius=1,location=p)
    o=bpy.context.object; o.scale=s
    o=_finish(o,n,m)
    for face in o.data.polygons: face.use_smooth=True
    return o

def T(n,p,r,t,m='wood',axis='Z'):
    rot={'Z':(0,0,0),'X':(0,math.pi/2,0),'Y':(math.pi/2,0,0)}[axis]
    bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=t,major_segments=20,minor_segments=6,location=p,rotation=rot)
    o=_finish(bpy.context.object,n,m)
    for face in o.data.polygons: face.use_smooth=True
    return o

def E(n,a,b,w,m='wood'):
    a,b=Vector(a),Vector(b)
    o=C(n,(a+b)*.5,w,(b-a).length,m,verts=10)
    o.rotation_mode='QUATERNION'; o.rotation_quaternion=(b-a).to_track_quat('Z','Y')
    return o

def P(n,outline,depth,m='teal',loc=(0,0,0)):
    N=len(outline)
    v=[(x,y,z) for y in (-depth/2,depth/2) for x,z in outline]
    f=[tuple(reversed(range(N))),tuple(range(N,2*N))]
    f += [(i,(i+1)%N,(i+1)%N+N,i+N) for i in range(N)]
    mesh=bpy.data.meshes.new(n); mesh.from_pydata(v,[],f); mesh.update()
    o=bpy.data.objects.new(n,mesh); bpy.context.collection.objects.link(o)
    o.location=loc
    return _finish(o,n,m,.018)

def hoof_icon(x,y,z,size=.18,m='cream'):
    S('Split hoof left',(x-size*.29,y,z),(size*.23,.022,size*.40),m)
    S('Split hoof right',(x+size*.29,y,z),(size*.23,.022,size*.40),m)

def face_disc(n,p,r,m,axis='Y'):
    return C(n,p,r,.045,m,axis=axis,verts=24)

def wheels(width=1.25,y=0,z=.30,r=.30):
    for x in (-width/2,width/2):
        C('Rubber wheel',(x,y,z),r,.16,'rubber','X')
        C('Painted hub',(x+(.09 if x>0 else -.09),y,z),r*.48,.04,'cream','X')

def slats(n,p,w,d,count=6,m='wood'):
    for i in range(count):
        B(n,(p[0]-w/2+(i+.5)*w/count,p[1],p[2]),(w/count-.018,d,.09),m,b=.012)

def cart_body(m='teal',w=1.5,d=.85,z=.85):
    B('Rounded cart body',(0,0,z),(w,d,.78),m,b=.06)
    B('Cream rim',(0,0,z+.41),(w+.08,d+.07,.10),'cream')
    wheels(w+.08,z=.32)
    for x in (-w*.33,w*.33): E('Parking leg',(x,.25,.06),(x,.25,z-.28),.045,'dark')
    E('Push handle left',(-w*.45,.35,z+.2),(-w*.45,.75,z+.37),.035,'metal')
    E('Push handle right',(w*.45,.35,z+.2),(w*.45,.75,z+.37),.035,'metal')
    E('Push bar',(-w*.45,.75,z+.37),(w*.45,.75,z+.37),.045,'wood_dark')
    hoof_icon(0,-d/2-.02,z,.28)

def table(w=1.6,d=.8,h=.9,m='wood'):
    slats('Top plank',(0,0,h),w,d,6,m)
    for x in (-w*.40,w*.40):
        for y in (-d*.35,d*.35): B('Table leg',(x,y,h*.5),(.09,.09,h), 'wood_dark')
    B('Low stretcher',(0,.15,.24),(w*.82,.10,.09),'wood_dark')

def fish(n,p,s=.4,m='metal'):
    x,y,z=p
    S(n+' body',p,(s*.65,s*.19,s*.27),m)
    P(n+' tail',[(-s*.68,0),(-s*.98,s*.26),(-s*.98,-s*.26)],s*.19,m,loc=p)
    S(n+' eye',(x+s*.37,y-s*.17,z+s*.08),(s*.055,.018,s*.055),'dark')

@asset('fair-strength-tester','Hoof-powered high striker','boardwalk','A tall bell target, sliding striker and stomp pad make an instantly readable fairground challenge.',tags=['amusement','hero','goat'],tier='hero')
def strength_tester():
    B('Stable splayed base',(0,0,.13),(1.35,1.25,.26),'navy',b=.08)
    P('Scalloped score tower',[(-.40,0),(.40,0),(.40,2.85),(.25,3.15),(-.25,3.15),(-.40,2.85)],.22,'red',loc=(0,.28,.25))
    B('Cream score lane',(0,.145,1.80),(.20,.055,2.72),'cream')
    for i in range(8): B('Score tick',(.20,.11,.62+i*.30),(.22,.05,.045),'yellow',b=.008)
    B('Sliding weight',(0,.02,.62),(.31,.20,.24),'navy')
    E('Bell bracket',(-.38,.22,3.05),(.38,.22,3.05),.045,'brass')
    C('Bell flare',(0,.18,3.12),.29,.22,'brass',r2=.14)
    S('Bell crown',(0,.18,3.25),(.15,.15,.12),'brass')
    B('Stomp lever',(0,-.37,.40),(.33,.90,.14),'wood_dark',rot=(math.radians(-9),0,0))
    B('Stomp pad',(0,-.69,.50),(.70,.56,.20),'yellow',b=.07)
    hoof_icon(0,-.985,.52,.30,'red')
    E('Rear brace',(.40,.42,.25),(.25,.40,2.2),.055,'navy')

@asset('fair-ring-toss','Ring toss trestle','boardwalk','Six chunky pegs, scored rings and a scalloped fascia; open legs keep the silhouette light.',tags=['amusement','table'])
def ring_toss():
    table(1.8,1.05,.85)
    B('Painted play field',(0,0,.94),(1.87,1.10,.13),'teal')
    for x in (-.60,0,.60):
        for y in (-.25,.25):
            C('Peg base',(x,y,1.03),.12,.06,'cream')
            C('Toss peg',(x,y,1.22),.055,.38,'red')
    for i,(x,y) in enumerate(((-.6,-.25),(0,.25),(.44,-.31))): T('Scored ring',(x,y,1.08),.18,.025,'yellow')
    B('Front fascia',(0,-.58,.79),(1.9,.09,.30),'red')
    for x in (-.67,-.33,0,.33,.67): face_disc('Fascia scallop',(x,-.59,.65),.16,'cream')

@asset('fair-coconut-shy','Coconut shy target rack','boardwalk','Raised coconut cups on three unequal pedestals with a robust catch board and striped canopy.',tags=['amusement','target'],tier='hero')
def coconut_shy():
    table(2.0,1.05,.82)
    B('Catch board',(0,.45,1.38),(2.1,.12,1.2),'teal')
    # Keep the centre target clear of the roof in the three-quarter review view.
    for x,z in ((-.64,1.30),(0,1.54),(.64,1.30)):
        C('Target pedestal',(x,0,(.89+z)/2),.07,z-.89,'cream')
        C('Coconut cup',(x,0,z),.17,.10,'brass')
        S('Coconut',(x,0,z+.19),(.18,.16,.21),'wood_dark')
    for x in (-1.0,1.0): B('Canopy post',(x,.35,1.65),(.10,.10,1.77),'cream')
    for i in range(7): B('Striped canopy',(-.99+i*.33,0,2.56),(.33,1.25,.12),'red' if i%2 else 'cream',rot=(math.radians(6),0,0))
    for x in (-.5,0,.5): S('Ready ball',(x,-.35,1.02),(.10,.10,.10),'yellow')

@asset('fair-duck-pond','Hook-a-duck pond','boardwalk','Oval blue trough with three toy ducks, hooked fishing rod and buoyant-looking side rails.',tags=['amusement','water'])
def duck_pond():
    B('Oval pond stand',(0,0,.52),(1.9,1.15,.95),'red',b=.15)
    # A raised perimeter rather than a solid slab makes this read as a basin.
    for x in (-.96,.96): B('Pond end rim',(x,0,1.09),(.16,1.25,.20),'cream',b=.07)
    for y in (-.545,.545): B('Pond side rim',(0,y,1.09),(1.86,.16,.20),'cream',b=.07)
    B('Recessed stylised water',(0,0,1.025),(1.83,1.02,.045),'aqua',b=.08)
    for x,y in ((-.55,-.18),(0,.19),(.54,-.12)):
        S('Toy duck body',(x,y,1.155),(.21,.14,.13),'yellow')
        S('Toy duck head',(x+.14,y,1.295),(.11,.10,.11),'yellow')
        B('Toy duck beak',(x+.24,y,1.275),(.14,.11,.055),'orange')
        T('Hook eye',(x,y,1.295),.055,.017,'brass','X')
    E('Fishing rod',(1.03,.35,.18),(.83,.35,1.85),.028,'wood')
    E('Short fishing line',(.83,.35,1.85),(.25,.30,1.45),.012,'cream')
    hoof_icon(0,-.59,.57,.35)

@asset('fair-skeeball','Cud coin roll-a-ball','boardwalk','An inclined return lane feeds three recessed score cups under a warm bulb-lit header.',tags=['amusement','arcade'],tier='hero')
def skeeball():
    P('Arcade side left',[(-.9,0),(.95,0),(.95,1.95),(.48,1.95),(-.9,.58)],.09,'red',loc=(-.61,0,0)).rotation_euler[2]=math.pi/2
    P('Arcade side right',[(-.9,0),(.95,0),(.95,1.95),(.48,1.95),(-.9,.58)],.09,'red',loc=(.61,0,0)).rotation_euler[2]=math.pi/2
    B('Rising ball lane',(0,-.22,.50),(1.15,1.75,.15),'wood_light',rot=(math.radians(14),0,0))
    B('Score backboard',(0,.78,1.30),(1.15,.16,1.31),'navy')
    for x,z,r in ((0,1.18,.25),(-.31,1.75,.15),(.31,1.75,.15)):
        T('Score cup rim',(x,.66,z),r,.04,'cream','Y')
        face_disc('Score cup shadow',(x,.715,z),r-.015,'dark')
    B('Header',(0,.80,2.06),(1.40,.30,.20),'yellow')
    for x in (-.42,0,.42): face_disc('Header bulb',(x,.63,2.06),.07,'cream')
    B('Ball return floor',(0,-1.12,.18),(.98,.38,.08),'navy')
    B('Ball return lip',(0,-1.28,.285),(.98,.07,.17),'navy')
    for x in (-.47,.47): B('Ball return cheek',(x,-1.11,.29),(.07,.33,.20),'navy')
    for x in (-.30,0,.30): S('Return ball',(x,-1.11,.34),(.12,.12,.12),'yellow')

@asset('fair-claw-cabinet','Little bleat claw cabinet','boardwalk','Open-front toy cabinet with a mechanical three-prong claw, plush prizes and an oversized control deck.',tags=['amusement','arcade'],tier='hero')
def claw_cabinet():
    B('Cabinet plinth',(0,0,.38),(1.25,.95,.76),'teal',b=.07)
    B('Prize bay back',(0,.43,1.38),(1.15,.09,1.24),'navy')
    for x in (-.56,.56):
        for y in (-.40,.40): B('Cream uprights',(x,y,1.41),(.09,.09,1.32),'cream')
    B('Marquee',(0,0,2.12),(1.38,1.03,.27),'red',b=.06)
    hoof_icon(0,-.54,2.12,.28)
    B('Control deck',(0,-.50,.91),(1.25,.35,.16),'yellow')
    B('Prize hatch frame',(0,-.487,.39),(.66,.065,.35),'cream',b=.04)
    B('Prize hatch shadow',(0,-.526,.40),(.53,.025,.24),'navy',b=.035)
    B('Prize hatch sill',(0,-.553,.255),(.65,.17,.065),'cream',b=.02)
    C('Joystick stick',(-.22,-.53,1.06),.025,.16,'metal')
    S('Joystick grip',(-.22,-.53,1.16),(.07,.07,.07),'red')
    C('Button',(.24,-.55,1.02),.085,.055,'red')
    E('Claw cable',(0,0,2.00),(0,0,1.70),.022,'dark')
    S('Claw hub',(0,0,1.65),(.08,.08,.08),'metal')
    for a in (0,2.094,4.188):
        x,y=.18*math.cos(a),.18*math.sin(a)
        E('Claw finger',(0,0,1.67),(x,y,1.48),.025,'metal')
        E('Claw tip',(x,y,1.48),(x*.60,y*.60,1.41),.025,'metal')
    for x,y,m in ((-.29,.06,'pink'),(.29,.12,'yellow'),(0,-.18,'lavender')):
        S('Plush belly',(x,y,.88),(.16,.12,.18),m)
        S('Plush head',(x,y,1.08),(.13,.11,.12),m)
        for dx in (-.08,.08): C('Soft horn',(x+dx,y,1.21),.035,.13,'cream',r2=.015)

@asset('fair-prize-plinth','Champion prize display','boardwalk','Three staggered display drums crowned by a horned trophy; a useful prize-table centrepiece.',tags=['amusement','display','trophy'])
def prize_plinth():
    for x,z,r,m in ((-.65,.36,.36,'teal'),(0,.62,.47,'red'),(.69,.29,.32,'blue')):
        C('Prize drum',(x,0,z),r,z*2,m)
        C('Cream display top',(x,0,z*2+.035),r+.025,.07,'cream')
        hoof_icon(x,-r-.02,z,.25)
    C('Trophy stem',(0,0,1.47),.09,.35,'brass')
    C('Trophy bowl',(0,0,1.73),.19,.28,'brass',r2=.32)
    T('Left trophy handle',(-.31,0,1.72),.17,.035,'brass','Y')
    T('Right trophy handle',(.31,0,1.72),.17,.035,'brass','Y')
    for x,m in ((-.65,'yellow'),(.69,'lavender')): S('Prize ball',(x,0,.91 if x<0 else .79),(.24,.24,.24),m)

@asset('fair-ticket-turnstile','Boardwalk ticket turnstile','boardwalk','A waist-height entrance turnstile with thick rounded arms and a small coin reader.',tags=['entrance','machine'])
def ticket_turnstile():
    B('Weighted base',(0,0,.10),(1.1,.85,.2),'navy',b=.08)
    B('Reader column',(.26,0,.73),(.48,.54,1.3),'teal',b=.07)
    B('Cream reader cap',(.26,0,1.43),(.57,.61,.12),'cream')
    B('Ticket slot',(.26,-.29,1.22),(.25,.025,.055),'dark',b=.007)
    face_disc('Ready light',(.26,-.305,1.05),.065,'green')
    C('Turnstile axle',(-.09,0,1.0),.15,.40,'metal','X')
    for a in (0,2.094,4.188):
        E('Three-arm rotor',(-.32,0,1.0),(-.32,.62*math.cos(a),1+.62*math.sin(a)),.055,'cream')
    hoof_icon(.26,-.292,.70,.26)

@asset('fair-ticket-dispenser','Cud ticket vending machine','boardwalk','A narrow round-shouldered ticket machine with a perforated ticket ribbon and obvious coin slot.',tags=['entrance','machine'])
def ticket_dispenser():
    B('Foot',(0,0,.10),(.75,.67,.20),'navy',b=.08)
    B('Cabinet',(0,0,.88),(.65,.50,1.55),'red',b=.13)
    B('Machine face',(0,-.27,1.08),(.47,.055,.87),'cream',b=.06)
    B('Display',(0,-.307,1.30),(.31,.03,.23),'navy')
    for x in (-.10,.04): B('Score digit',(x,-.329,1.30),(.06,.02,.12),'yellow',b=.008)
    B('Ticket slit',(0,-.315,.82),(.30,.03,.06),'dark',b=.008)
    B('Ticket ribbon',(0,-.35,.66),(.23,.04,.28),'yellow',rot=(math.radians(-12),0,0))
    for x in (-.07,.07): B('Ticket print',(x,-.38,.64),(.025,.015,.14),'red',b=.003)
    face_disc('Header medallion',(0,-.265,1.70),.23,'yellow')
    hoof_icon(0,-.295,1.70,.26,'red')

@asset('fair-popcorn-trolley','Popcorn parade trolley','boardwalk','A wheeled kettle cart with a red scalloped roof, visible popcorn pile and brass kettle.',tags=['food','cart'],tier='hero')
def popcorn_trolley():
    cart_body('red')
    for x in (-.65,.65):
        for y in (-.32,.32): B('Window mullion',(x,y,1.65),(.065,.065,.85),'cream')
    B('Back glazing',(0,.34,1.63),(1.28,.035,.73),'aqua')
    B('Canopy',(0,0,2.12),(1.69,1.02,.17),'red',b=.05)
    for x in (-.67,-.33,0,.33,.67): face_disc('Canopy scallop',(x,-.51,2.04),.16,'cream')
    C('Brass kettle',(0,0,1.75),.23,.28,'brass')
    E('Kettle hanger',(0,0,1.89),(0,0,2.06),.035,'metal')
    for x,y,z in ((-.45,-.18,1.31),(-.18,-.18,1.32),(.12,-.18,1.34),(.39,-.18,1.30),(-.31,.08,1.36),(.16,.10,1.38)):
        S('Popcorn heap',(x,y,z),(.22,.15,.12),'cream')

@asset('fair-candyfloss-cart','Cloud candy cart','boardwalk','A wide spinning sugar bowl with soft candy clouds and a leaning menu paddle.',tags=['food','cart'])
def candyfloss():
    cart_body('pink',w=1.4,d=.8,z=.78)
    C('Spinning bowl',(0,0,1.35),.51,.27,'cream',r2=.65)
    C('Sugar well',(0,0,1.50),.56,.035,'pink')
    C('Spinner head',(0,0,1.56),.13,.10,'metal')
    for x,y,z,m in ((-.53,.27,2.00,'pink'),(.49,.27,2.17,'lavender')):
        E('Candy stick',(x,y,1.25),(x,y,z-.22),.022,'wood_light')
        S('Candy cloud',(x,y,z),(.20,.18,.29),m)
    B('Menu paddle',(.80,.27,1.68),(.36,.07,.65),'teal',rot=(0,math.radians(-9),0))
    hoof_icon(.80,.22,1.68,.24)

@asset('fair-lemonade-station','Sunshine lemonade station','boardwalk','Twin glass-coloured drink barrels with chunky taps on a folding yellow counter.',tags=['food','drink'])
def lemonade():
    table(1.65,.85,.92)
    B('Sunshine counter',(0,0,1.0),(1.75,.95,.12),'yellow')
    B('Front banner',(0,-.46,.70),(1.50,.07,.38),'teal')
    for x in (-.43,.43):
        C('Drink vessel',(x,.06,1.35),.25,.56,'aqua')
        C('Vessel lid',(x,.06,1.66),.27,.07,'cream')
        C('Tap spigot',(x,-.24,1.18),.05,.18,'brass','Y')
        B('Tap handle',(x,-.25,1.28),(.08,.04,.12),'red')
        C('Waiting cup',(x,-.30,1.075),.075,.13,'cream',r2=.09)
        face_disc('Lemon badge',(x,-.199,1.42),.13,'yellow')
    C('Lemon basket',(.69,.22,1.12),.18,.18,'wood')
    for x,y in ((.61,.17),(.76,.22),(.67,.29)): S('Lemon',(x,y,1.25),(.08,.06,.06),'yellow')

@asset('fair-icebox-trike','Icebox delivery tricycle','boardwalk','An insulated striped icebox on two front wheels and a clearly visible cycle frame.',tags=['food','vehicle'],tier='hero')
def icebox_trike():
    B('Insulated icebox',(0,-.43,.86),(1.35,.98,.82),'teal',b=.10)
    B('Icebox lid',(0,-.43,1.30),(1.41,1.04,.10),'cream',b=.04)
    for x in (-.42,0,.42): B('Box stripe',(x,-.935,.85),(.15,.025,.68),'cream')
    wheels(1.50,y=-.43,z=.35,r=.35)
    C('Rear tyre',(0,1.20,.37),.37,.15,'rubber','X')
    C('Rear cream rim',(-.085,1.20,.37),.25,.035,'cream','X')
    for a,b in (((0,.05,.35),(0,.90,.35)),((0,.05,.35),(0,.54,.95)),((0,.54,.95),(0,1.2,.37)),((0,.90,.35),(0,.54,.95))): E('Cycle frame',a,b,.045,'red')
    B('Saddle',(0,.66,1.03),(.30,.36,.10),'wood_dark',b=.06)
    E('Handle stem',(0,.18,.75),(0,.12,1.32),.035,'metal')
    E('Handlebar',(-.34,.12,1.32),(.34,.12,1.32),.035,'metal')
    for x in (-.32,.32): B('Handle grip',(x,.14,1.32),(.14,.12,.07),'rubber')

@asset('fair-coin-telescope','Pier coin telescope','boardwalk','A tapered binocular head on a cast pedestal with an eye-catching brass coin box.',tags=['viewpoint','machine'])
def telescope():
    C('Pedestal base',(0,0,.10),.43,.20,'navy')
    C('Pedestal column',(0,0,.85),.13,1.50,'teal',r2=.10)
    B('Swivel fork',(0,0,1.60),(.58,.16,.34),'navy')
    for x in (-.18,.18):
        E('Binocular barrel',(x,-.32,1.73),(x,.24,1.84),.15,'cream')
        C('Dark objective lens',(x,-.32,1.73),.125,.04,'navy','Y')
        C('Eyepiece',(x,.26,1.84),.075,.12,'rubber','Y')
    B('Coin housing',(.35,-.02,1.46),(.20,.25,.30),'brass')
    B('Coin slot',(.35,-.15,1.50),(.08,.025,.025),'dark',b=.003)
    E('Handle left',(-.31,-.03,1.65),(-.47,-.13,1.40),.035,'teal')
    E('Handle right',(.31,-.03,1.65),(.47,-.13,1.40),.035,'teal')

@asset('fair-lifeguard-chair','Baa-watch lookout chair','boardwalk','A tall splayed lookout chair with ladder, striped sunshade and rescue float.',tags=['beach','furniture'],tier='hero')
def lifeguard_chair():
    for x in (-.52,.52):
        for y in (-.48,.48): E('Splayed tower leg',(x*1.35,y*1.35,.05),(x,y,1.85),.065,'cream')
    slats('Seat',(0,0,1.85),1.15,.98,5,'wood')
    for z in (2.02,2.25): B('Chair back',(0,.48,z),(1.15,.09,.15),'teal')
    for x in (-.53,.53):
        B('Back post',(x,.48,2.10),(.08,.08,.70),'cream')
        B('Armrest',(x,.02,2.12),(.11,.83,.09),'cream')
    for x in (-.32,.32): E('Ladder rail',(x,-1.03,.05),(x,-.45,1.84),.045,'wood')
    for i in range(5):
        t=(i+1)/6; E('Ladder rung',(-.32,-1.03+.58*t,1.84*t),(.32,-1.03+.58*t,1.84*t),.045,'wood')
    E('Shade mast',(.50,.43,2.0),(.50,.43,3.05),.04,'cream')
    for i in range(6): B('Shade stripe',(-.65+i*.26,.03,3.0),(.26,1.38,.07),'red' if i%2 else 'cream',rot=(math.radians(5),0,0))
    S('Rescue float',(-.75,.1,1.18),(.12,.20,.55),'red')
    E('Float strap',(-.75,.1,1.55),(-.55,.1,2.05),.022,'cream')

@asset('fair-surfboard-rack','Three-board surf rental rack','boardwalk','Three differently shaped surfboards with strong stripes in a freestanding timber rack.',tags=['beach','rental'],tier='hero')
def surfboard_rack():
    for x in (-.72,.72):
        B('Rack foot',(x,.08,.07),(.12,.95,.14),'wood_dark')
        B('Rack post',(x,.28,1.05),(.12,.12,2.05),'wood')
    for z in (.40,1.36): B('Rack rail',(0,.26,z),(1.6,.11,.13),'wood')
    for i,(x,h,w,m) in enumerate(((-.52,2.2,.40,'teal'),(0,2.45,.43,'red'),(.52,1.9,.43,'yellow'))):
        out=[(-w*.40,0),(w*.40,0),(w*.52,.25),(w*.55,h*.55),(w*.35,h*.88),(0,h),(-w*.35,h*.88),(-w*.55,h*.55),(-w*.52,.25)]
        P('Shaped surfboard',out,.105,m,loc=(x,-.04,.12))
        B('Long deck stripe',(x,-.102,.12+h*.50),(.07,.02,h*.74),'cream',b=.008)
        hoof_icon(x,-.121,.12+h*.73,.18,'navy')

@asset('fair-rescue-trolley','Shore rescue trolley','boardwalk','A wheeled rescue board with big beach tyres, a throw bag and a rolled blanket.',tags=['beach','equipment'])
def rescue_trolley():
    B('Rescue board',(0,0,.55),(.78,1.85,.14),'yellow',b=.12)
    for y in (-.60,.60): B('Board strap',(0,y,.64),(.70,.09,.04),'red')
    wheels(1.0,y=.32,z=.29,r=.29)
    E('Pull handle left',(-.32,-.80,.48),(-.32,-1.50,.95),.035,'metal')
    E('Pull handle right',(.32,-.80,.48),(.32,-1.50,.95),.035,'metal')
    E('Pull handle grip',(-.32,-1.50,.95),(.32,-1.50,.95),.05,'red')
    C('Rolled rescue blanket',(0,.59,.79),.13,.65,'teal','X')
    B('Throw rope bag',(0,-.15,.82),(.43,.36,.28),'red',b=.09)
    B('Medical stripe',(0,-.34,.84),(.26,.025,.07),'cream')
    B('Medical upright',(0,-.342,.84),(.075,.03,.22),'cream')

@asset('fair-beach-shower','Sandy-hooves rinse station','boardwalk','A curved shower pipe, broad water-saving head, hoof tap and duckboard.',tags=['beach','utility'])
def beach_shower():
    slats('Duckboard',(0,0,.08),1.05,1.05,7,'wood')
    E('Riser',(0,.30,.12),(0,.30,2.22),.075,'teal')
    E('Shower arch',(0,.30,2.22),(0,-.23,2.47),.075,'teal')
    E('Shower neck',(0,-.23,2.47),(0,-.43,2.32),.075,'teal')
    C('Broad shower head',(0,-.43,2.28),.24,.09,'cream')
    C('Shower underside',(0,-.43,2.225),.20,.035,'navy')
    E('Foot wash spout',(0,.28,.50),(0,-.10,.50),.045,'brass')
    T('Turn valve',(0,.18,1.19),.13,.03,'red','Y')
    B('Tap plate',(0,.205,1.19),(.28,.10,.28),'cream')

@asset('fair-sandcastle','Goat kingdom sandcastle','boardwalk','A squat four-turret sandcastle with a sculpted gate, crenellations, shell and miniature flag.',tags=['beach','play'],tier='hero')
def sandcastle():
    C('Sand island',(0,0,.07),.93,.14,'sand',verts=24)
    B('Castle keep',(0,0,.37),(.94,.73,.60),'sand',b=.045)
    for x in (-.49,.49):
        for y in (-.38,.38):
            C('Turret',(x,y,.44),.22,.75,'sand',r2=.19)
            C('Turret crown',(x,y,.84),.25,.11,'sand')
            for a in range(4):
                th=a*math.pi/2
                B('Turret merlon',(x+.18*math.cos(th),y+.18*math.sin(th),.94),(.10,.10,.12),'sand',b=.015)
    P('Dark arched gate',[(-.18,0),(.18,0),(.18,.28),(.10,.40),(-.10,.40),(-.18,.28)],.025,'wood_dark',loc=(0,-.38,.12))
    E('Flag pole',(0,.06,.65),(0,.06,1.34),.018,'wood')
    P('Tiny flag',[(0,0),(.34,.05),(.27,.13),(.34,.22),(0,.22)],.018,'red',loc=(0,.06,1.10))
    C('Abandoned bucket',(.92,.1,.22),.20,.36,'teal',r2=.16)
    T('Bucket handle',(.92,.1,.47),.16,.016,'cream','Y')

@asset('fair-deckchair','Striped lazy-day deckchair','boardwalk','A folding crossed frame, striped fabric sling and low drink table.',tags=['beach','furniture'])
def deckchair():
    for x in (-.38,.38):
        E('Crossed chair frame',(x,-.55,.05),(x,.43,1.10),.045,'wood')
        E('Crossed chair frame',(x,.55,.05),(x,-.40,.52),.045,'wood')
        C('Folding pivot',(x,0,.56),.065,.11,'brass','X')
    for y,z in ((-.41,.52),(.43,1.10),(.53,.06)): E('Chair crossbar',(-.40,y,z),(.40,y,z),.045,'wood')
    for i in range(6):
        x=-.325+i*.13
        B('Canvas sling seat',(x,-.20,.43),(.13,.50,.045),'cream' if i%2 else 'teal',rot=(math.radians(-13),0,0),b=.008)
        B('Canvas sling back',(x,.19,.77),(.13,.73,.045),'cream' if i%2 else 'teal',rot=(math.radians(53),0,0),b=.008)
    C('Drink table',(0.89,-.15,.50),.30,.07,'cream')
    C('Drink table pedestal',(0.89,-.15,.28),.05,.42,'teal')
    C('Drink table foot',(0.89,-.15,.055),.21,.08,'teal')
    C('Cup',(0.89,-.15,.62),.075,.17,'yellow',r2=.09)
    E('Drinking straw',(.89,-.15,.66),(.92,-.15,.82),.012,'red')

@asset('harbor-lobster-pot','Harbour lobster pot','harbor','A slatted barrel trap with inward-tapering entrance funnels at both ends, cross lashings and painted float.',tags=['fishing','container'])
def lobster_pot():
    def trap_rib(name,a,b,r,m):
        obj=E(name,a,b,r,m)
        # These 18-27 mm ropes/slats do not benefit from bevel rings at play distance.
        for modifier in list(obj.modifiers):
            if modifier.type=='BEVEL': obj.modifiers.remove(modifier)
        return obj
    # Long axis X; open ends deliberately show the trap construction.
    for x in (-.57,.57): T('Pot end hoop',(x,0,.39),.34,.045,'wood_dark','X')
    for a in range(12):
        th=2*math.pi*a/12
        trap_rib('Bent basket rib',(-.58,.34*math.sin(th),.39+.34*math.cos(th)),(.58,.34*math.sin(th),.39+.34*math.cos(th)),.027,'wood')
    for side in (-1,1):
        T('Recessed funnel throat',(side*.27,0,.39),.12,.025,'wood_dark','X')
        for a in range(10):
            th=2*math.pi*a/10
            trap_rib('Tapered entrance rib',(side*.57,.33*math.sin(th),.39+.33*math.cos(th)),
              (side*.27,.12*math.sin(th),.39+.12*math.cos(th)),.018,'wood_light')
    for x in (-.30,0,.30): T('Cross lashings',(x,0,.39),.342,.018,'wood_dark','X')
    E('Float line',(.58,.18,.44),(.92,.32,.15),.025,'wood_light')
    S('Red trap float',(.98,.33,.16),(.14,.14,.16),'red')
    B('Trap name plate',(0,-.36,.40),(.43,.035,.15),'teal')

@asset('harbor-fish-drying-rack','Salt fish drying rack','harbor','Fish hang below a broad timber crossbar; a sunshade and seasoning shelf give the rack a useful story.',tags=['fishing','rack'])
def fish_drying():
    for x in (-.83,.83):
        B('A-frame foot',(x,0,.075),(.14,.85,.15),'wood_dark')
        E('Rack upright',(x,0,.10),(x,0,1.82),.07,'wood')
    E('Hanging beam',(-1.0,0,1.80),(1.0,0,1.80),.075,'wood')
    for x,z in ((-.54,1.34),(0,1.18),(.54,1.38)):
        E('Fish string',(x,0,1.79),(x,0,z+.20),.016,'cream')
        o=fish('Drying fish',(x,0,z),.43,'metal')
    slats('Lower drying shelf',(0,0,.45),1.6,.66,6,'wood_light')
    C('Salt crock',(.54,.12,.65),.15,.30,'cream',r2=.17)
    for i in range(5): B('Roof board',(-.84+i*.42,0,1.99),(.42,.80,.07),'teal',rot=(math.radians(7),0,0),b=.015)

@asset('harbor-bait-table','Fishermans bait preparation table','harbor','A trough-backed cutting bench with a hanging bucket, knife, bright bait tin and a solid fish.',tags=['fishing','table'])
def bait_table():
    table(1.65,.85,.94,'wood_light')
    B('Back splash',(0,.39,1.13),(1.68,.08,.34),'teal')
    B('Cutting board',(-.32,-.08,1.025),(.73,.48,.05),'cream')
    fish('Fresh catch',(-.33,-.12,1.13),.44,'metal')
    B('Knife blade',(.22,-.25,1.09),(.29,.075,.025),'metal')
    B('Knife handle',(.44,-.25,1.09),(.15,.09,.055),'red')
    C('Bait tin',(.57,.13,1.14),.16,.30,'red')
    C('Bait tin lid',(.57,.13,1.30),.18,.04,'cream')
    C('Hanging bucket',(.95,.13,.58),.18,.34,'teal',r2=.23)
    T('Bucket handle',(.95,.13,.87),.20,.025,'metal','Y')

@asset('harbor-keeper-workbench','Lighthouse keepers workbench','harbor','A maintenance bench with a bench vise, spare lamp, drawers and a framed pegboard of hung tools.',tags=['keeper','workbench'],tier='hero')
def keeper_workbench():
    table(1.9,.83,.94,'wood')
    B('Tool backboard',(0,.39,1.39),(1.92,.07,.89),'cream')
    B('Drawer bank',(.50,.0,.63),(.72,.62,.47),'teal')
    for z in (.53,.75):
        B('Drawer face',(.50,-.33,z),(.67,.05,.18),'teal')
        E('Drawer pull',(.37,-.38,z),(.63,-.38,z),.023,'brass')
    B('Vise base',(-.62,-.20,1.04),(.40,.34,.12),'navy')
    for x in (-.78,-.49): B('Vise jaw',(x,-.20,1.19),(.10,.34,.22),'metal')
    E('Vise spindle',(-.96,-.20,1.10),(-.42,-.20,1.10),.035,'metal')
    E('Vise crank',(-.99,-.20,.94),(-.99,-.20,1.27),.025,'brass')
    E('Hanging wrench',(-.08,.33,1.20),(-.08,.33,1.70),.04,'metal')
    T('Wrench ring',(-.08,.33,1.72),.09,.028,'metal','Y')
    # The bare cream slab read as a wall panel. Frame it as a pegboard and
    # hang a few more tools so it explains itself from across the room.
    B('Pegboard top rail',(0,.39,1.86),(1.98,.11,.07),'teal')
    for x in (-.96,.96): B('Pegboard side rail',(x,.39,1.39),(.07,.11,.89),'teal')
    for z in (1.06,1.76):
        # Plain six-sided studs: bevelled micro-cylinders cost ~150 tris each.
        from common import cylinder
        for k in range(9): cylinder('Peg hole',(-.84+k*.21,.353,z),.017,.01,'navy',6,rot=(90,0,0),bevel=0)
    E('Hammer handle',(-.55,.33,1.13),(-.55,.33,1.52),.028,'wood')
    B('Hammer head',(-.55,.33,1.55),(.24,.07,.08),'metal')
    E('Screwdriver shaft',(.22,.33,1.17),(.22,.33,1.41),.013,'metal')
    C('Screwdriver grip',(.22,.33,1.49),.036,.17,'red')
    T('Hanging rope coil',(.62,.32,1.45),.15,.035,'wood_light','Y')
    E('Coil peg',(.62,.36,1.60),(.62,.27,1.60),.015,'metal')
    C('Spare lamp base',(.55,.09,1.07),.14,.15,'brass')
    S('Spare lamp globe',(.55,.09,1.28),(.15,.15,.20),'yellow')

@asset('harbor-lens-service-stand','Fresnel lens service stand','harbor','Stepped glass-coloured lens rings sit in a hinged brass cradle on a sturdy service stand.',tags=['keeper','hero','machine'],tier='hero')
def lens_stand():
    B('Service base',(0,0,.12),(1.0,.8,.24),'navy',b=.07)
    C('Stand shaft',(0,0,.69),.12,1.15,'teal')
    for x in (-.48,.48): E('Brass cradle upright',(x,0,1.0),(x,0,1.95),.055,'brass')
    for z,r in ((1.15,.30),(1.31,.39),(1.48,.44),(1.65,.39),(1.81,.30)):
        C('Fresnel lens step',(0,0,z),r,.14,'aqua',verts=24)
        T('Lens bevel ring',(0,0,z+.06),r,.025,'cream')
    for z in (1.04,1.94): C('Lens support ring',(0,0,z),.39,.08,'brass')
    for x in (-.51,.51): C('Cradle pivot',(x,0,1.49),.09,.13,'brass','X')

@asset('harbor-semaphore','Keepers semaphore signal','harbor','Twin pivoting signal paddles and an obvious control lever on a braced mast.',tags=['keeper','signal'])
def semaphore():
    B('Signal foot',(0,0,.09),(.8,.7,.18),'concrete')
    E('Signal mast',(0,0,.13),(0,0,2.70),.075,'cream')
    for x in (-.34,.34): E('Mast brace',(x,.20,.12),(0,0,1.25),.045,'navy')
    C('Paddle hub',(0,-.05,2.28),.15,.24,'brass','Y')
    for side in (-1,1):
        E('Signal arm',(0,-.08,2.28),(side*.76,-.08,2.73 if side>0 else 1.86),.06,'red')
        B('Signal paddle',(side*.80,-.08,2.75 if side>0 else 1.83),(.50,.09,.25),'red',rot=(0,side*math.radians(-27),0))
        B('Paddle pale tip',(side*1.00,-.08,2.86 if side>0 else 1.72),(.12,.11,.25),'cream',rot=(0,side*math.radians(-27),0))
    E('Control linkage',(.12,.02,.63),(.12,.02,2.22),.020,'metal')
    E('Control lever',(.10,-.04,.73),(.40,-.29,1.06),.035,'navy')
    S('Lever grip',(.40,-.29,1.06),(.06,.06,.06),'red')

@asset('harbor-capstan-winch','Hand-cranked dock capstan','harbor','A waisted rope drum and four-spoke handwheel on a bolted triangular dock base.',tags=['dock','machine'])
def capstan():
    C('Capstan base',(0,0,.10),.64,.20,'navy',verts=8)
    C('Drum lower flange',(0,0,.30),.43,.14,'teal')
    C('Rope drum',(0,0,.62),.27,.54,'wood_dark')
    for z in (.42,.52,.62,.72,.82): T('Rope winding',(0,0,z),.28,.043,'wood_light')
    C('Drum top flange',(0,0,.94),.43,.13,'teal')
    C('Axle cap',(0,0,1.08),.14,.20,'brass')
    for a in range(4):
        th=a*math.pi/2
        E('Handwheel spoke',(0,0,1.18),(.62*math.cos(th),.62*math.sin(th),1.18),.04,'wood')
    T('Handwheel',(0,0,1.18),.62,.045,'wood')
    for a in range(4):
        th=a*math.pi/2+math.pi/4
        C('Base bolt',(.47*math.cos(th),.47*math.sin(th),.22),.055,.06,'brass',verts=6)

@asset('harbor-net-frame','Net mending frame','harbor','A wide working net with a coarse readable grid, floats and a low yarn basket.',tags=['fishing','rack'],tier='hero')
def net_frame():
    def net_cord(name,a,b,r):
        obj=E(name,a,b,r,'wood_dark')
        for modifier in list(obj.modifiers):
            if modifier.type=='BEVEL': obj.modifiers.remove(modifier)
        return obj
    for x in (-.90,.90):
        B('Frame foot',(x,0,.08),(.14,.80,.16),'wood_dark')
        B('Frame upright',(x,0,1.03),(.11,.11,1.93),'wood')
    E('Net top beam',(-1,0,2.03),(1,0,2.03),.065,'wood')
    for x in (-.72,-.36,0,.36,.72): net_cord('Net warp',(x,-.03,.52),(x,-.03,1.87),.022)
    for z in (.53,.80,1.07,1.34,1.61,1.88): net_cord('Net weft',(-.73,-.03,z),(.73,-.03,z),.022)
    for side in (-1,1):
        for z in (.53,1.88): net_cord('Net frame tie',(side*.73,-.03,z),(side*.90,0,z),.019)
    for x,m in ((-.72,'red'),(-.36,'cream'),(0,'red'),(.36,'cream'),(.72,'red')):
        S('Net float',(x,-.03,1.91),(.09,.07,.12),m)
    C('Mending basket',(.53,.20,.20),.25,.32,'wood',r2=.32)
    for x,y in ((.40,.14),(.62,.18),(.52,.30)): S('Yarn ball',(x,y,.42),(.11,.11,.11),'cream')

@asset('harbor-tide-gauge','Painted harbour tide gauge','harbor','Bold segmented depth marks on a braced tide post, with an oversized pointer float.',tags=['dock','measurement'])
def tide_gauge():
    B('Stone socket',(0,0,.12),(.56,.52,.24),'stone')
    B('Gauge post',(0,0,1.22),(.23,.20,2.2),'teal')
    B('Gauge face',(0,-.12,1.25),(.28,.06,2.0),'cream')
    for i in range(10): B('Depth marker',(-.025,-.16,.38+i*.18),(.23 if i%2==0 else .14,.025,.05),'navy',b=.004)
    C('Top cap',(0,0,2.38),.20,.10,'red')
    E('Float guide',(.34,0,.28),(.34,0,2.19),.025,'brass')
    C('Tide float',(.34,0,.88),.13,.34,'red',r2=.10)
    P('Float pointer',[(0,-.07),(-.20,0),(0,.07)],.055,'red',loc=(.34,-.13,.92))
    E('Rear support',(0,.02,1.15),(0,.48,.12),.045,'wood')

@asset('harbor-hinged-gangway','Hinged service gangway','harbor','A narrow metal-framed dock bridge with hinge barrels and side grab rails; no giant landmark geometry.',tags=['dock','modular'],tier='hero')
def gangway():
    for i in range(9): B('Deck board',(0,-1.12+i*.28,.23),(1.10,.26,.10),'wood')
    for x in (-.59,.59):
        B('Metal edge beam',(x,0,.20),(.10,2.58,.19),'teal')
        for y in (-1.04,0,1.04): E('Railing stanchion',(x,y,.28),(x,y,1.15),.04,'cream')
        E('Continuous handrail',(x,-1.2,1.15),(x,1.2,1.15),.05,'cream')
    for x in (-.42,0,.42): C('Hinge knuckle',(x,1.34,.22),.12,.25,'brass','X')
    for x in (-.50,.50): C('Landing roller',(x,-1.20,.10),.10,.14,'rubber','X')

@asset('harbor-foghorn-compressor','Keepers foghorn compressor','harbor','A horizontal air tank supports two unequal flared horns and a readable pressure gauge.',tags=['keeper','machine'],tier='hero')
def foghorn():
    for x in (-.46,.46): B('Tank cradle',(x,0,.22),(.16,.76,.44),'navy')
    C('Air receiver',(0,0,.60),.35,1.40,'teal','X')
    for x in (-.72,.72): S('Tank domed end',(x,0,.60),(.16,.35,.35),'teal')
    for x in (-.36,.36):
        E('Horn bracket',(x,0,.85),(x,0,1.19),.055,'brass')
        C('Horn throat',(x,.15,1.29),.09,.35,'brass','Y')
        C('Flared trumpet',(x,-.24,1.29),.09,.50,'brass','Y',r2=.32 if x<0 else .25)
        C('Horn dark mouth',(x,-.50,1.29),.265 if x<0 else .20,.035,'navy','Y')
    face_disc('Pressure gauge',(.66,-.26,.94),.16,'cream')
    E('Pressure needle',(.66,-.29,.94),(.73,-.29,1.02),.012,'red')
    E('Air feed',(-.15,.17,.87),(-.15,.17,1.28),.035,'metal')

@asset('harbor-dock-pump','Saltwater hand pump','harbor','A broad curved spout and long lever over a slatted draining basin.',tags=['dock','utility'])
def dock_pump():
    B('Drip basin',(0,-.18,.10),(.92,.95,.20),'concrete',b=.08)
    for x in (-.30,-.15,0,.15,.30): B('Drain grate',(x,-.28,.21),(.055,.65,.04),'navy',b=.005)
    C('Pump pedestal',(0,.20,.30),.24,.22,'navy')
    C('Pump cylinder',(0,.20,.85),.16,.94,'teal')
    C('Pump top',(0,.20,1.37),.22,.12,'teal')
    E('Spout root',(0,.20,1.18),(0,-.23,1.18),.085,'teal')
    E('Downturned spout',(0,-.23,1.18),(0,-.39,1.03),.085,'teal')
    E('Pump lever',(0,.18,1.48),(0,.74,.91),.045,'navy')
    E('Hand grip',(-.13,.76,.89),(.13,.76,.89),.055,'wood')
    C('Lever pivot',(0,.18,1.47),.09,.23,'brass','X')

@asset('harbor-chart-table','Coastal chart desk','harbor','A sloped navigation table with an inset island chart, brass dividers and weighted map corners.',tags=['keeper','furniture'],tier='hero')
def chart_table():
    table(1.65,1.05,.88)
    B('Sloped desktop',(0,0,1.04),(1.75,1.13,.12),'teal',rot=(math.radians(11),0,0))
    B('Sea chart',(0,-.01,1.125),(1.42,.85,.025),'aqua',rot=(math.radians(11),0,0),b=.008)
    # Raised, graphic map islands: deliberately legible without text or textures.
    S('Central island',(-.14,0,1.17),(.25,.23,.035),'green')
    S('Outer island',(.39,-.18,1.13),(.12,.09,.035),'sand')
    B('Chart border',(0,-.53,1.01),(1.72,.06,.08),'brass')
    for x in (-.62,.62):
        for y in (-.33,.33): S('Map corner weight',(x,y,1.12+y*.20),(.055,.055,.03),'brass')
    E('Dividers arm one',(.30,.13,1.23),(.50,.35,1.29),.018,'brass')
    E('Dividers arm two',(.30,.13,1.23),(.18,.38,1.29),.018,'brass')
    C('Rolled chart',(-.70,0,1.20),.065,.86,'cream','Y')

@asset('harbor-diving-helmet','Old brass diving helmet','harbor','A stout collector helmet with ribbed faceport, side ports, shoulder flange and hose fitting.',tags=['keeper','heritage'],tier='hero')
def diving_helmet():
    C('Shoulder flange',(0,0,.14),.48,.20,'brass',r2=.39)
    S('Copper helmet dome',(0,0,.55),(.40,.36,.44),'brass')
    C('Faceport collar',(0,-.34,.56),.27,.13,'brass','Y',verts=24)
    C('Faceport glass',(0,-.42,.56),.22,.035,'navy','Y',verts=24)
    T('Faceport rim',(0,-.45,.56),.24,.035,'metal','Y')
    for x in (-.12,0,.12): E('Face grille',(x,-.47,.38),(x,-.47,.74),.017,'brass')
    E('Face crossbar',(-.19,-.47,.56),(.19,-.47,.56),.020,'brass')
    for x in (-.38,.38):
        C('Side window collar',(x,0,.57),.16,.10,'brass','X')
        C('Side port glass',(x*1.15,0,.57),.115,.025,'navy','X')
    C('Hose fitting',(.26,.25,.79),.08,.19,'metal')
    for a in range(6):
        th=2*math.pi*a/6
        C('Shoulder bolt',(.40*math.cos(th),.40*math.sin(th),.25),.035,.04,'metal',verts=6)

@asset('harbor-wheel-pedestal','Ships wheel display pedestal','harbor','An eight-spoke timber helm on a painted pedestal with a brass hub and projecting handgrips.',tags=['dock','heritage'])
def ship_wheel():
    B('Pedestal base',(0,0,.10),(.80,.70,.20),'navy')
    C('Pedestal trunk',(0,.11,.70),.16,1.2,'teal',r2=.12)
    C('Helm axle',(0,-.08,1.18),.12,.45,'brass','Y')
    T('Helm outer ring',(0,-.32,1.25),.53,.045,'wood','Y')
    for a in range(8):
        th=2*math.pi*a/8
        x,z=math.sin(th),math.cos(th)
        E('Helm spoke',(0,-.32,1.25),(x*.67,-.32,1.25+z*.67),.035,'wood')
        S('Turned handgrip',(x*.66,-.32,1.25+z*.66),(.055,.055,.075),'wood_dark')
    C('Helm brass hub',(0,-.37,1.25),.14,.12,'brass','Y')
    hoof_icon(0,-.44,1.25,.15,'navy')

@asset('harbor-mooring-bollards','Twin dock mooring bollards','harbor','A paired cast bollard set with thick crossheads, painted tops and a mooring loop draped to a deck coil.',tags=['dock','utility'])
def bollards():
    B('Shared cast foot',(0,0,.08),(1.15,.55,.16),'navy',b=.06)
    for x in (-.34,.34):
        C('Bollard stem',(x,0,.39),.13,.53,'teal')
        C('Bollard crosshead',(x,0,.68),.16,.58,'teal','Y')
        C('Bright end cap',(x,-.30,.68),.165,.05,'cream','Y')
        for y in (-.16,.16): C('Foot bolt',(x,y,.19),.04,.04,'brass',verts=6)
    T('Loose mooring loop',(-.34,0,.38),.18,.035,'wood_light')
    # The lead used to be one straight stiff rod hanging in mid-air. Let it
    # sag off the foot onto the dock and finish in a flat coil.
    from common import pipe
    pipe('Mooring lead',[(-.42,-.16,.38),(-.55,-.27,.33),(-.63,-.33,.22),(-.68,-.38,.06),
                         (-.72,-.45,.035),(-.80,-.58,.035),(-.93,-.62,.035)],.035,'wood_light')
    for r in (.17,.11): T('Coiled lead',(-1.02,-.50,.035),r,.035,'wood_light')

@asset('harbor-weather-station','Keepers wind and weather mast','harbor','An arrow vane, cup anemometer, rain gauge and small instrument enclosure on one braced pole.',tags=['keeper','instrument'],tier='hero')
def weather_station():
    B('Instrument base',(0,0,.10),(.70,.70,.20),'stone')
    E('Weather mast',(0,0,.20),(0,0,2.70),.06,'cream')
    B('Instrument box',(0,-.08,1.14),(.42,.30,.48),'teal')
    for z in (.98,1.09,1.20,1.31): B('Weatherbox vent',(0,-.245,z),(.33,.025,.035),'navy',b=.004)
    E('Anemometer boom',(0,0,2.15),(.55,0,2.15),.025,'metal')
    for a in range(3):
        th=a*math.pi*2/3
        x,y=.55+.24*math.cos(th),.24*math.sin(th)
        E('Cup arm',(.55,0,2.27),(x,y,2.27),.015,'brass')
        S('Wind cup',(x,y,2.29),(.08,.08,.06),'navy')
    E('Wind arrow',(-.42,0,2.76),(.55,0,2.76),.025,'brass')
    P('Arrowhead',[(0,0),(-.22,.12),(-.22,-.12)],.045,'red',loc=(.57,0,2.76))
    B('Arrow tail',(-.38,0,2.76),(.20,.04,.24),'red')
    C('Rain gauge',(-.37,.12,1.82),.13,.45,'aqua')
    E('Rain gauge bracket',(-.37,.12,1.60),(0,.12,1.60),.025,'metal')

@asset('harbor-fish-scale','Harbourside hanging fish scale','harbor','A red dial scale and shallow weighing pan suspended from a bent dockside arm.',tags=['fishing','instrument'])
def fish_scale():
    B('Scale foot',(0,.12,.10),(.60,.60,.20),'navy')
    E('Scale stand',(0,.12,.20),(0,.12,1.95),.07,'teal')
    E('Hanging arm',(0,.12,1.95),(0,-.43,1.95),.07,'teal')
    T('Scale hanger',(0,-.43,1.82),.10,.025,'brass','Y')
    C('Red scale housing',(0,-.43,1.53),.25,.17,'red','Y')
    face_disc('Cream scale dial',(0,-.53,1.53),.20,'cream')
    for a in range(7):
        th=math.radians(-120+a*40)
        E('Dial tick',(.15*math.sin(th),-.56,1.53+.15*math.cos(th)),(.18*math.sin(th),-.56,1.53+.18*math.cos(th)),.009,'navy')
    E('Scale pointer',(0,-.57,1.53),(.10,-.57,1.63),.014,'red')
    for x in (-.24,.24): E('Pan suspension',(0,-.43,1.28),(x,-.43,.86),.014,'metal')
    C('Weighing pan',(0,-.43,.83),.31,.08,'metal',r2=.38)
    fish('Weighed catch',(0,-.43,.92),.36,'teal')

@asset('harbor-buoy-rack','Working buoy storage rack','harbor','A purpose-built rack with three differently shaped working floats and clearly looped hangers.',tags=['fishing','rack'],tier='hero')
def buoy_rack():
    for x in (-.85,.85):
        B('Rack foot',(x,0,.06),(.12,.65,.12),'wood_dark')
        B('Rack upright',(x,0,.88),(.10,.10,1.65),'wood')
    E('Storage beam',(-.99,0,1.73),(.99,0,1.73),.065,'wood')
    for x,tip in ((-.55,1.32),(0,1.35),(.55,1.30)):
        T('Hanging rope',(x,0,1.50),.12,.025,'wood_light','Y')
        E('Rope tail',(x,0,1.40),(x,0,tip),.022,'wood_light')
    S('Round white float',(-.55,0,1.08),(.22,.22,.25),'cream')
    C('Round float stripe',(-.55,0,1.08),.224,.11,'red')
    C('Long red float',(0,0,1.02),.17,.51,'red',r2=.12)
    C('Long float pale cap',(0,0,1.31),.12,.09,'cream')
    C('Conical marker float',(.55,0,1.10),.24,.40,'yellow',r2=.08)
    C('Marker lower foot',(.55,0,.87),.17,.06,'navy')
    B('Bottom crossbrace',(0,.04,.35),(1.72,.09,.11),'wood')

@asset('harbor-storm-hatch','Keepers storm hatch','harbor','A raised coaming, thick hinged lid, wheel latch and two dog handles for a lighthouse service hatch.',tags=['keeper','modular'])
def storm_hatch():
    B('Coaming plinth',(0,0,.14),(1.28,1.05,.28),'concrete',b=.06)
    B('Raised dark seal',(0,0,.31),(1.15,.93,.10),'navy',b=.08)
    B('Heavy hatch lid',(0,0,.40),(1.10,.88,.14),'teal',b=.08)
    for x in (-.35,.35): C('Hinge barrel',(x,.47,.38),.08,.23,'brass','X')
    C('Latch stem',(0,0,.55),.06,.18,'brass')
    T('Wheel latch',(0,0,.66),.23,.035,'red')
    for a in range(3):
        th=a*math.pi*2/3
        E('Latch spoke',(0,0,.66),(.23*math.cos(th),.23*math.sin(th),.66),.024,'red')
    for x in (-.39,.39):
        E('Dog handle leg',(x,-.24,.48),(x,-.24,.60),.022,'brass')
        E('Dog handle grip',(x,-.24,.60),(x,-.05,.60),.025,'brass')
