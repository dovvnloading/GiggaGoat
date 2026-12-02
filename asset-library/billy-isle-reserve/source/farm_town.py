"""Original working-life props. Blender Z-up metres; principal face is -Y.

Forty distinct assemblies, rather than count-inflating colour variations.
"""
import math
from common import asset, box, cylinder, cone, sphere, rod, torus, pipe, mesh_obj, lathe, wheel as common_wheel

WOOD='wood'; LIGHT_WOOD='wood_light'; DARK_WOOD='wood_dark'
CREAM='cream'; RED='red'; CORAL='pink'; YELLOW='hay'; GREEN='green'
LEAF='moss'; MINT='mint'; BLUE='#599CC0'; SKY='#9FD0F0'; NAVY='navy'
METAL='metal'; DARK='dark'; RUBBER='rubber'; BRASS='brass'
LAVENDER='lavender'; PURPLE='purple'; SOIL='soil'

def degrees(rot): return tuple(math.degrees(a) for a in rot)
def B(name,p,size,color,bevel=.025,rot=(0,0,0)):
    return box(name,p,size,color,bevel,rot=degrees(rot))
def C(name,p,r,h,color,vertices=16,r2=None,rot=(0,0,0),bevel=.012):
    return cone(name,p,r,r if r2 is None else r2,h,color,vertices,rot=degrees(rot),bevel=bevel)
def E(name,p,scale,color,segments=12,rings=6): return sphere(name,p,scale,color,segments,rings)
def R(name,a,b,r,color,vertices=10): return rod(name,a,b,r,color,vertices)
def T(name,p,major,minor,color,rot=(0,0,0),seg=20):
    return torus(name,p,major,minor,color,rot=degrees(rot),major_segments=seg,minor_segments=6)
def M(name,vertices,faces,color,bevel=0): return mesh_obj(name,vertices,faces,color,bevel)
def path(name,pts,radius,color): return pipe(name,pts,radius,color)
def wheel(name,x,y,z,radius=.2,width=.12,hub=CREAM):
    return common_wheel(name,(x,y,z),radius,width,hub=hub)

def handle(name,x,y,z,width,height,color):
    path(name,[(x-width/2,y,z),(x-width/2,y,z+height),(x+width/2,y,z+height),(x+width/2,y,z)],.035,color)

def pot(name,x,y,z,r=.14,h=.22,color=RED):
    # Actual hollow wall/lip; a capped cone used to conceal the soil surface.
    profile=[(r*.72,0),(r*.99,h*.86),(r*1.07,h*.88),(r*1.07,h),
             (r*.86,h),(r*.84,h*.84),(r*.62,.04)]
    lathe(name,profile,color,segments=16,loc=(x,y,z))
    C(name+'_soil',(x,y,z+h*.95),r*.83,.01,SOIL,16,bevel=0)

def plant(name,x,y,z,scale=.3,flowers=False):
    R(name+'_stem',(x,y,z-.02),(x,y,z+scale),.018,GREEN,6)
    for j in range(3):
        a=j*2.094+.4
        obj=E(name+'_leaf',(x+math.cos(a)*scale*.22,y+math.sin(a)*scale*.22,z+scale*(.35+j*.16)),
              (scale*.28,scale*.11,scale*.09),LEAF,8,4)
        obj.rotation_euler[2]=a
    if flowers:
        E(name+'_flower',(x,y,z+scale),(scale*.2,scale*.2,scale*.12),CORAL,10,5)
        E(name+'_flower_centre',(x,y,z+scale*1.08),(scale*.085,scale*.085,scale*.065),YELLOW,8,4)

def slat_box(name,p,size,color=WOOD,count=5):
    x,y,z=p; w,d,h=size
    B(name+'_floor',(x,y,z+.035),(w,d,.07),color)
    for j in range(count):
        xx=x-w/2+(j+.5)*w/count
        for yy in (y-d/2,y+d/2):
            B(name+'_slat',(xx,yy,z+h/2),(w/count*.90,.055,h),color,.012)
    for xx in (x-w/2,x+w/2): B(name+'_end',(xx,y,z+h/2),(.065,d,h),color,.02)
    for yy in (y-d/2-.016,y+d/2+.016):
        for zz in (z+.1,z+h-.09): B(name+'_rail',(x,yy,zz),(w+.08,.045,.065),DARK_WOOD,.008)

def gauge(name,x,y,z,r=.13):
    C(name+'_rim',(x,y,z),r,.06,BRASS,16,rot=(math.pi/2,0,0),bevel=.006)
    C(name+'_dial',(x,y-.035,z),r*.79,.012,CREAM,16,rot=(math.pi/2,0,0),bevel=0)
    R(name+'_needle',(x,y-.045,z),(x+r*.42,y-.045,z+r*.42),.012,RED,6)

def roof(name,x,y,z,w,d,rise,color=RED):
    length=math.sqrt((w/2)**2+rise**2); angle=math.atan2(rise,w/2)
    for s in (-1,1):
        B(name+'_slope',(x+s*w/4,y,z+rise/2),(length,d,.10),color,.022,rot=(0,s*angle,0))
    R(name+'_ridge',(x,y-d/2,z+rise+.025),(x,y+d/2,z+rise+.025),.065,color,10)

@asset('farm-wheelbarrow','Orchard wheelbarrow',family='hoofington',description='Deep green tray, one rubber wheel, tubular underframe and wooden grips.',tags=['garden','wheeled'])
def wheelbarrow():
    # One continuous, thick tray: the earlier independent boards left open corner seams.
    rings=[(.29,.41,.47),(.415,.535,.87),(.365,.485,.87),(.245,.365,.54)]
    verts=[(x*hw,-.12+y*hd,z) for hw,hd,z in rings for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    faces=[(3,2,1,0),(12,13,14,15)]
    for ring in range(3):
        for i in range(4):
            j=(i+1)%4; a=ring*4; b=(ring+1)*4
            faces.append((a+i,a+j,b+j,b+i))
    M('continuous_pressed_tray',verts,faces,GREEN,.015)
    for s in (-1,1):
        path('frame',[(s*.28,-.55,.33),(s*.28,-.16,.43),(s*.32,.42,.41),(s*.37,.95,.72)],.036,DARK)
        R('wood_grip',(s*.37,.83,.65),(s*.39,1.13,.79),.05,WOOD)
        path('parking_leg',[(s*.28,.17,.42),(s*.30,.31,.04),(s*.30,.60,.04),(s*.29,.48,.46)],.03,DARK)
    wheel('front_wheel',0,-.62,.26,.26,.16,CREAM)
    R('axle',(-.4,-.62,.26),(.4,-.62,.26),.035,DARK)

@asset('farm-watering-can','Rose-head watering can',family='hoofington',description='Galvanised can with open fill, loop handle and long flared sprinkler rose.',tags=['garden','handheld'])
def watering_can():
    C('body',(0,0,.25),.24,.44,METAL,20,r2=.21,bevel=.02)
    C('lid',(0,0,.48),.22,.045,METAL,20)
    T('open_fill_rim',(0,-.025,.51),.094,.024,CREAM)
    C('fill_recess',(0,-.025,.507),.087,.01,DARK,16,bevel=0)
    T('rear_handle',(0,.27,.28),.21,.032,METAL,rot=(0,math.pi/2,0))
    path('spout',[(.15,-.03,.19),(.34,-.06,.27),(.60,-.12,.52)],.052,METAL)
    rose=C('sprinkler_rose',(.63,-.12,.55),.115,.11,CREAM,16,r2=.075)
    rose.rotation_euler[1]=-.72
    handle('carry_handle',0,0,.46,.28,.22,METAL)

@asset('farm-hand-pump','Village garden pump',family='hoofington',description='Cast green hand pump on an octagonal stone footing, with bent lever and brass outlet.',tags=['water','fixture'])
def hand_pump():
    C('stone_foot',(0,0,.065),.36,.13,CREAM,8,bevel=.025)
    C('flanged_base',(0,0,.16),.20,.09,GREEN,12)
    C('pump_body',(0,0,.64),.13,.92,GREEN,16,r2=.11,bevel=.02)
    C('head',(0,0,1.13),.17,.13,GREEN,16)
    path('spout',[(0,-.07,.94),(0,-.30,.94),(0,-.36,.83)],.067,BRASS)
    path('pump_lever',[(0,.02,1.19),(0,.29,1.28),(0,.45,1.12),(0,.47,.82)],.034,DARK)
    E('handle_grip',(0,.47,.80),(.065,.065,.14),WOOD)
    for x in (-.13,.13): C('pivot_boss',(x,.015,1.18),.065,.06,BRASS,12,rot=(0,math.pi/2,0))

@asset('farm-feed-trough','Split feeding trough',family='hoofington',description='Long open wooden trough with splayed trestle legs and three cross dividers.',tags=['feeding','livestock'])
def feed_trough():
    B('trough_floor',(0,0,.38),(1.65,.36,.08),WOOD)
    for y in (-.25,.25):
        # Outward taper meets both the floor and the rim; reversed tilt left the rim unsupported.
        B('sloping_side',(0,y,.56),(1.78,.07,.42),WOOD,.022,rot=(.32 if y<0 else -.32,0,0))
        B('rim',(0,y*1.25,.76),(1.83,.10,.07),LIGHT_WOOD)
    for x in (-.85,.85): B('end',(x,0,.56),(.08,.57,.42),DARK_WOOD)
    for x in (-.61,.61):
        for y in (-.17,.17): R('trestle',(x,y*1.8,.04),(x,y,.47),.055,DARK_WOOD,8)
    for x in (-.4,0,.4): R('divider',(x,-.30,.71),(x,.30,.71),.027,DARK_WOOD,8)

@asset('farm-beehive','Orchard beehive',family='hoofington',description='Stacked cream hive boxes, lifting grips, pitched red lid and dark landing slot.',tags=['orchard','apiary'])
def beehive():
    for x in (-.28,.28):
        for y in (-.25,.25): B('leg',(x,y,.16),(.10,.10,.32),DARK_WOOD)
    B('landing_base',(0,-.06,.34),(.80,.80,.09),WOOD)
    for i in range(3):
        B('hive_box',(0,0,.50+i*.24),(.65,.64,.22),CREAM,.022)
        B('front_grip',(0,-.337,.54+i*.24),(.24,.04,.045),BRASS,.009)
    B('entrance',(0,-.329,.405),(.32,.018,.055),DARK,.004)
    B('landing_board',(0,-.45,.375),(.49,.27,.045),LIGHT_WOOD)
    roof('hive_lid',0,0,1.10,.85,.82,.15,RED)

@asset('farm-chicken-feeder','Poultry hopper feeder',family='hoofington',description='Red hopper above an open cream feed tray, with three raised feet and a carrying bail.',tags=['feeding','poultry'])
def chicken_feeder():
    for i in range(3):
        a=i*2.094
        B('foot',(math.cos(a)*.22,math.sin(a)*.22,.06),(.1,.1,.12),DARK)
    C('feed_tray',(0,0,.16),.37,.11,CREAM,20)
    C('feed_recess',(0,0,.22),.31,.015,YELLOW,20,bevel=0)
    C('hopper',(0,0,.49),.22,.52,RED,16,r2=.27,bevel=.02)
    C('lid',(0,0,.79),.29,.07,CREAM,16)
    handle('carrying_bail',0,0,.81,.21,.16,DARK)
    for i in range(8):
        a=i*math.pi/4
        R('feeding_guard',(math.cos(a)*.23,math.sin(a)*.23,.28),(math.cos(a)*.34,math.sin(a)*.34,.23),.016,DARK,6)

@asset('farm-cold-frame','Garden cold frame',family='hoofington',description='Low timber propagation box with a blue glazed lid and white framing; greenhouse extension piece.',tags=['garden','glasshouse'])
def cold_frame():
    B('soil',(0,0,.08),(1.28,.80,.16),SOIL)
    # The timber sides follow the same slope as the shut glazing; no floating lid.
    for x in (-.70,.70):
        v=[(xx,y,z) for xx in (x-.05,x+.05) for y,z in [(-.48,0),(.48,0),(.48,.66),(-.48,.34)]]
        M('sloped_timber_side',v,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],WOOD,.012)
    B('front_board',(0,-.45,.17),(1.42,.1,.34),WOOD)
    B('back_board',(0,.45,.33),(1.42,.1,.66),WOOD)
    angle=math.atan2(.32,.96); lid_z=.535; depth=1.03/math.cos(angle)
    B('glazing',(0,0,lid_z),(1.42,depth,.055),SKY,.012,rot=(angle,0,0))
    for x in (-.72,0,.72): B('lid_stile',(x,0,lid_z+.024),(.06,depth,.065),CREAM,.012,rot=(angle,0,0))
    for y in (-.515,.515): B('lid_rail',(0,y,lid_z+.024+y*math.tan(angle)),(1.48,.065,.065),CREAM,.012,rot=(angle,0,0))
    for x in (-.48,.48): C('rear_hinge',(x,.515,lid_z+.515*math.tan(angle)),.035,.18,BRASS,10,rot=(0,math.pi/2,0),bevel=.005)
    path('lid_handle',[(-.13,-.52,.39),(-.13,-.59,.41),(.13,-.59,.41),(.13,-.52,.39)],.018,BRASS)

@asset('farm-raised-bed','Kitchen garden bed',family='hoofington',description='Timber vegetable bed with distinct cabbage heads and carrot greens, and substantial corner posts.',tags=['garden','vegetables'])
def raised_bed():
    B('soil',(0,0,.24),(1.7,.85,.30),SOIL)
    for z in (.12,.31):
        for y in (-.5,.5): B('long_board',(0,y,z),(1.94,.08,.17),WOOD)
        for x in (-.92,.92): B('end_board',(x,0,z),(.08,1.03,.17),LIGHT_WOOD)
    for x in (-.97,.97):
        for y in (-.53,.53): B('corner_post',(x,y,.24),(.12,.12,.48),DARK_WOOD)
    for x in (-.55,0,.55):
        E('cabbage_head',(x,.18,.47),(.21,.19,.18),LEAF,12,6)
        for dx in (-.13,.13): E('cabbage_leaf',(x+dx,.18,.43),(.13,.19,.075),GREEN,8,4)
        C('carrot_shoulder',(x,-.22,.405),.055,.07,'orange',8,r2=.08,bevel=0)
        plant('carrot_greens',x,-.22,.43,.23)

@asset('farm-potting-bench','Potting workbench',family='hoofington',description='Double-shelf garden workbench with high backboard, terracotta pots and shallow soil tray.',tags=['garden','workbench'])
def potting_bench():
    for x in (-.60,.60):
        for y in (-.27,.27): B('leg',(x,y,.47),(.10,.10,.94),DARK_WOOD)
    B('worktop',(0,0,.92),(1.4,.77,.10),WOOD)
    B('lower_shelf',(0,0,.25),(1.3,.64,.07),LIGHT_WOOD)
    B('backboard',(0,.33,1.13),(1.38,.07,.43),WOOD)
    B('back_ledge',(0,.31,1.35),(1.46,.19,.06),LIGHT_WOOD)
    slat_box('soil_tray',(-.26,-.02,.97),(.65,.51,.15),WOOD,4)
    B('tray_soil',(-.26,-.02,1.04),(.53,.39,.045),SOIL)
    pot('large_pot',.43,0,.98,.18,.27)
    pot('small_pot',-.45,0,.29,.13,.2)
    pot('small_pot',-.12,0,.29,.13,.2)
    B('seed_packet',(.34,.28,1.22),(.15,.02,.20),CREAM,.008)
    E('packet_leaf',(.34,.264,1.23),(.045,.014,.07),GREEN,8,4)

@asset('farm-hose-reel','Garden hose trolley',family='hoofington',description='Green hose wound on a cream reel, with side crank, push handle and rubber wheels.',tags=['garden','wheeled'])
def hose_reel():
    for x in (-.32,.32):
        path('frame',[(x,.25,.10),(x,-.20,.10),(x,-.12,.57),(x,.12,.74),(x,.31,.99)],.035,GREEN)
        wheel('wheel',x,.18,.15,.15,.09,CREAM)
    R('push_bar',(-.32,.31,.99),(.32,.31,.99),.05,DARK)
    for x in (-.27,.27): C('reel_flange',(x,0,.55),.30,.045,CREAM,20,rot=(0,math.pi/2,0))
    C('hose_drum',(0,0,.55),.24,.48,GREEN,20,rot=(0,math.pi/2,0))
    for x in (-.16,-.08,0,.08,.16): T('wound_hose',(x,0,.55),.235,.028,LEAF,rot=(0,math.pi/2,0),seg=16)
    path('crank',[(.31,0,.55),(.43,0,.55),(.43,.12,.55),(.53,.12,.55)],.027,BRASS)
    path('loose_nozzle',[(-.12,-.24,.51),(-.15,-.39,.29),(-.13,-.36,.17)],.03,GREEN)
    C('nozzle',(-.13,-.36,.18),.05,.16,BRASS,10)

@asset('farm-milk-churn','Creamery milk churn',family='hoofington',description='Broad-shouldered cream churn, rolled base, fitted lid and substantial lifting grips.',tags=['creamery','container'])
def milk_churn():
    C('base',(0,0,.055),.25,.11,METAL,20,bevel=.018)
    C('body',(0,0,.37),.25,.58,CREAM,20,r2=.23,bevel=.02)
    C('shoulder',(0,0,.71),.23,.13,CREAM,20,r2=.15,bevel=.01)
    C('neck',(0,0,.81),.15,.13,METAL,16)
    C('lid',(0,0,.89),.18,.055,METAL,16)
    handle('lid_handle',0,0,.92,.13,.07,DARK)
    for x in (-.25,.25): path('lifting_grip',[(x,0,.68),(x*1.35,0,.70),(x*1.35,0,.53),(x,0,.51)],.03,METAL)
    B('creamery_badge',(0,-.239,.43),(.21,.025,.20),BLUE,.022)
    C('badge_sun',(0,-.261,.43),.064,.01,CREAM,12,rot=(math.pi/2,0,0),bevel=0)

@asset('farm-apple-press','Orchard cider press',family='hoofington',description='Fruit press with slatted basket, brass screw, crank and a proper juice drain spout.',tags=['orchard','working'],tier='hero')
def apple_press():
    for x in (-.43,.43):
        B('upright',(x,.07,.86),(.12,.16,1.72),DARK_WOOD)
        B('foot',(x,0,.08),(.23,.85,.16),WOOD)
    B('crossbeam',(0,.07,1.62),(1.03,.20,.17),WOOD)
    C('drain_pan',(0,0,.47),.46,.08,CREAM,24)
    for i in range(16):
        a=i*2*math.pi/16
        B('basket_stave',(math.cos(a)*.34,math.sin(a)*.34,.79),(.095,.055,.55),WOOD,.012,rot=(0,0,a+math.pi/2))
    for z in (.57,.98): T('basket_band',(0,0,z),.365,.023,METAL,seg=20)
    C('press_disc',(0,0,1.08),.32,.09,DARK_WOOD,20)
    C('screw_shaft',(0,0,1.36),.045,.52,BRASS,12,bevel=0)
    for z in (1.15,1.23,1.31,1.39,1.47): T('screw_thread',(0,0,z),.054,.011,BRASS,seg=12)
    R('crank',(-.30,0,1.72),(.30,0,1.72),.036,DARK)
    E('crank_grip',(.30,0,1.72),(.065,.065,.065),RED)
    path('juice_spout',[(0,-.37,.47),(0,-.57,.46),(0,-.61,.39)],.035,BRASS)

@asset('farm-harvest-basket','Apple harvest trug',family='hoofington',description='Low open slatted trug with arched carry handle and a heap of eight individually shaped apples.',tags=['orchard','produce'])
def harvest_basket():
    slat_box('trug',(0,0,0),(.70,.43,.25),LIGHT_WOOD,6)
    path('basket_handle',[(-.33,0,.21),(-.30,0,.53),(-.15,0,.62),(.15,0,.62),(.30,0,.53),(.33,0,.21)],.028,DARK_WOOD)
    # Apples at about 15 cm, heaped two deep. The earlier 22 cm spheres read
    # as melons or pumpkins beside the goat.
    heap=[(-.21,-.08,.24),(0,-.08,.24),(.21,-.08,.24),(-.21,.08,.24),(0,.08,.24),(.21,.08,.24),
          (-.105,0,.355),(.105,0,.355)]
    for i,(x,y,z) in enumerate(heap):
        E('apple',(x,y,z),(.076,.076,.068),RED if i%3 else YELLOW)
        R('apple_stem',(x,y,z+.05),(x+.012,y,z+.09),.01,DARK_WOOD,6)

@asset('farm-scarecrow','Orchard scarecrow',family='hoofington',description='Friendly stuffed shirt with drooping sleeves, straw cuffs, broad sunhat and one support stake.',tags=['orchard','characterful'])
def scarecrow():
    B('support_stake',(0,0,.80),(.10,.10,1.60),DARK_WOOD)
    B('shirt_body',(0,-.005,1.08),(.44,.24,.52),BLUE,.08,rot=(0,-.08,0))
    for s in (-1,1):
        B('shirt_sleeve',(s*.41,0,1.19),(.46,.22,.24),BLUE,.055,rot=(0,s*.20,0))
        for j in range(3): R('straw_cuff',(s*.58,j*.04-.04,1.14),(s*(.75+j*.03),j*.06-.06,1.09-j*.035),.022,YELLOW,6)
    E('cloth_head',(0,0,1.55),(.21,.18,.22),CREAM)
    C('hat_brim',(0,0,1.72),.34,.055,YELLOW,16,bevel=.016)
    C('hat_crown',(0,0,1.82),.20,.19,YELLOW,16,r2=.14,bevel=.018)
    C('hat_band',(0,0,1.76),.202,.055,RED,16,bevel=0)
    for x in (-.07,.07): E('button_eye',(x,-.174,1.57),(.024,.014,.024),DARK,8,4)
    B('pocket',(.08,-.138,1.11),(.14,.025,.14),CREAM,.015)
    for z in (.98,1.09,1.20): E('shirt_button',(-.025,-.143,z),(.018,.012,.018),YELLOW,8,4)

@asset('farm-tool-rack','Garden tool station',family='hoofington',description='Freestanding timber rack carrying a spade, a broad rake and a three-tine fork.',tags=['garden','tools'])
def tool_rack():
    for x in (-.55,.55):
        B('post',(x,0,.83),(.10,.13,1.66),DARK_WOOD)
        B('foot',(x,0,.055),(.17,.65,.11),WOOD)
    for z in (.31,1.30): B('rack_rail',(0,0,z),(1.20,.10,.12),WOOD)
    for x in (-.37,0,.37):
        R('tool_shaft',(x,-.10,.23),(x,-.10,1.49),.027,LIGHT_WOOD,8)
        T('hanging_loop',(x,-.10,1.54),.055,.018,DARK,rot=(math.pi/2,0,0),seg=12)
    B('spade_blade',(-.37,-.10,.23),(.24,.045,.32),METAL,.055)
    R('rake_bar',(-.16,-.10,.20),(.16,-.10,.20),.035,METAL,8)
    for i in range(6): R('rake_tooth',(-.15+i*.06,-.10,.21),(-.15+i*.06,-.10,.08),.016,METAL,6)
    R('fork_shoulder',(.24,-.10,.29),(.50,-.10,.29),.03,METAL,8)
    for x in (.25,.37,.49): R('fork_tine',(x,-.10,.29),(x,-.10,.04),.02,METAL,6)

@asset('farm-rain-barrel','Garden rain collector',family='hoofington',description='Ribbed green rain barrel on a trestle, with lid, leaf filter and quarter-turn tap.',tags=['garden','water'])
def rain_barrel():
    for x in (-.23,.23):
        for y in (-.23,.23): B('stand_leg',(x,y,.18),(.12,.12,.36),DARK_WOOD)
    B('stand_top',(0,0,.35),(.68,.68,.08),WOOD)
    C('barrel',(0,0,.82),.32,.86,GREEN,20,r2=.34,bevel=.025)
    for z in (.45,.68,.91,1.15): T('moulded_rib',(0,0,z),.331,.021,LEAF,seg=20)
    C('lid',(0,0,1.28),.36,.07,GREEN,20)
    C('filter_recess',(0,0,1.32),.12,.015,DARK,12,bevel=0)
    for x in (-.06,0,.06): R('filter_grille',(x,-.09,1.334),(x,.09,1.334),.012,METAL,6)
    path('tap',[(0,-.29,.54),(0,-.46,.54),(0,-.48,.44)],.035,BRASS)
    R('tap_handle',(-.09,-.41,.62),(.09,-.41,.62),.026,RED,8)
    R('tap_stem',(0,-.41,.54),(0,-.41,.62),.025,BRASS,8)

@asset('farm-hen-house','Raised hen house',family='hoofington',description='Cream and barn-red coop, raised floor, nest box, hen opening and cleated ramp.',tags=['poultry','shelter'],tier='hero')
def hen_house():
    for x in (-.57,.57):
        for y in (-.40,.40): B('stilt',(x,y,.29),(.13,.13,.58),DARK_WOOD)
    B('coop_body',(0,0,.94),(1.28,1.00,.85),RED,.035)
    for x in (-.61,.61): B('corner_trim',(x,-.515,.94),(.09,.055,.84),CREAM)
    # Close the front/back gable below the roof; the old flat box left a dark triangular void.
    outline=[(-.64,1.35),(.64,1.35),(.64,1.386),(0,1.746),(-.64,1.386)]
    verts=[(x,y,z) for y in (-.50,.50) for x,z in outline]
    faces=[tuple(reversed(range(5))),tuple(range(5,10))]+[(i,(i+1)%5,(i+1)%5+5,i+5) for i in range(5)]
    M('closed_coop_gable',verts,faces,RED,.01)
    roof('coop_roof',0,0,1.36,1.53,1.26,.43,NAVY)
    for x in (-.61,.61): R('front_gable_fascia',(x,-.521,1.40),(0,-.521,1.743),.033,CREAM,8)
    C('gable_vent',(0,-.515,1.47),.075,.025,DARK,12,rot=(math.pi/2,0,0),bevel=0)
    B('hen_opening',(0,-.516,.81),(.38,.022,.48),DARK,.08)
    for x in (-.23,.23): B('door_trim',(x,-.54,.82),(.065,.06,.53),CREAM)
    B('door_top',(0,-.54,1.08),(.52,.06,.065),CREAM)
    B('hen_ramp',(0,-1.00,.30),(.43,1.07,.07),WOOD,.015,rot=(.46,0,0))
    for i in range(5):
        y=-1.42+i*.19
        B('ramp_cleat',(0,y,.367+(y+1.00)*math.tan(.46)),(.45,.047,.05),LIGHT_WOOD,.008,rot=(.46,0,0))
    B('nest_box',(.78,.05,.88),(.38,.70,.44),RED)
    B('nest_lid',(.79,.05,1.13),(.48,.80,.07),NAVY)
    B('vent',(0,.512,1.11),(.44,.025,.20),DARK)
    for x in (-.14,0,.14): B('vent_slat',(x,.533,1.11),(.045,.025,.20),CREAM,.005)

@asset('farm-birdhouse','Garden birdhouse on post',family='hoofington',description='Butter-yellow nesting box, dark round entry, perch and red pitched roof on a braced garden post.',tags=['garden','birds'])
def birdhouse():
    B('post',(0,0,.80),(.10,.10,1.60),WOOD)
    for x in (-.20,.20): R('base_brace',(x,0,0),(0,0,.38),.037,DARK_WOOD,8)
    B('nest_box',(0,0,1.67),(.44,.38,.48),YELLOW)
    roof('bird_roof',0,0,1.92,.61,.56,.23,RED)
    C('entry',(0,-.197,1.73),.084,.018,DARK,16,rot=(math.pi/2,0,0),bevel=0)
    T('entry_trim',(0,-.21,1.73),.09,.018,CREAM,rot=(math.pi/2,0,0),seg=16)
    R('perch',(0,-.19,1.51),(0,-.40,1.51),.027,WOOD,8)

@asset('farm-seed-spreader','Push seed spreader',family='hoofington',description='Red funnel hopper over spinner tray, two large wheels and swept-back push handles.',tags=['garden','wheeled'])
def seed_spreader():
    for x in (-.32,.32):
        wheel('wheel',x,0,.26,.26,.10,CREAM)
        path('frame',[(x,0,.26),(x,0,.58),(x,.49,1.00)],.035,METAL)
    R('handlebar',(-.32,.49,1.0),(.32,.49,1.0),.05,DARK)
    lathe('open_hopper',[(.17,.47),(.38,.91),(.38,.94),(.33,.94),(.31,.88),(.12,.53)],RED,segments=16,loc=(0,-.06,0))
    T('hopper_rim',(0,-.06,.94),.355,.027,CREAM,seg=16)
    C('seed_surface',(0,-.06,.897),.31,.012,YELLOW,16,bevel=0)
    C('feed_outlet',(0,-.06,.45),.10,.12,RED,12,bevel=.007)
    C('spinner_tray',(0,-.06,.39),.22,.045,METAL,12)
    for i in range(3):
        a=i*2.094
        B('spinner_fin',(math.cos(a)*.12,-.06+math.sin(a)*.12,.43),(.20,.025,.055),METAL,.007,rot=(0,0,a))

@asset('farm-garden-cloche','Plant cloche basket',family='hoofington',description='Cream bell-shaped protective cage over a planted pot, with structural ribs and lifting loop.',tags=['garden','seedling'])
def garden_cloche():
    C('base_tray',(0,0,.035),.32,.07,DARK_WOOD,20)
    pot('pot',0,0,.07,.19,.23)
    plant('protected_plant',0,0,.30,.27,True)
    for i in range(8):
        a=i*math.pi/4
        pts=[(math.cos(a)*r,math.sin(a)*r,z) for r,z in ((.29,.06),(.29,.36),(.22,.62),(.09,.76),(0,.78))]
        path('cloche_rib',pts,.015,CREAM)
    for r,z in ((.29,.09),(.29,.35),(.22,.62)): T('cloche_hoop',(0,0,z),r,.016,CREAM,seg=20)
    T('lifting_loop',(0,0,.83),.055,.018,BRASS,rot=(math.pi/2,0,0),seg=12)

# Downtown: independent civic, retail and back-of-house objects.

@asset('town-espresso-cart','Corner espresso cart',family='downtown',description='Mint coffee cart with service panel, espresso machine, grinder and two cups.',tags=['cafe','wheeled'],tier='hero')
def espresso_cart():
    B('cart_body',(0,0,.68),(1.22,.68,.82),MINT,.06)
    B('toe_kick',(0,0,.28),(1.13,.59,.13),DARK)
    B('worktop',(0,0,1.12),(1.36,.80,.09),CREAM)
    for x in (-.53,.53):
        for y in (-.24,.24): wheel('caster',x,y,.15,.13,.07,BRASS)
    B('front_panel',(0,-.353,.72),(.84,.035,.44),GREEN,.035)
    T('coffee_badge',(0,-.378,.74),.13,.024,CREAM,rot=(math.pi/2,0,0),seg=16)
    B('espresso_machine',(-.25,.12,1.34),(.58,.40,.37),RED,.055)
    B('machine_face',(-.25,-.10,1.35),(.49,.035,.22),METAL)
    for x in (-.39,-.13):
        R('coffee_spout',(x,-.11,1.31),(x,-.21,1.28),.028,DARK)
        C('cup',(x,-.24,1.22),.06,.11,CREAM,12,r2=.075)
    gauge('steam_gauge',-.24,-.128,1.41,.052)
    C('grinder',(.36,.16,1.36),.12,.42,DARK,12)
    C('bean_hopper',(.36,.16,1.62),.15,.16,BRASS,12,r2=.10)
    handle('push_handle',0,.47,.89,.72,.16,DARK)

@asset('town-bakery-display','Bakery bread display',family='downtown',description='Three sloped bakery tiers with six loaves, pastry tray and cream side cheeks.',tags=['bakery','retail'],tier='hero')
def bakery_display():
    for x in (-.53,.53):
        B('side_post',(x,.21,.69),(.09,.10,1.38),CREAM)
        R('front_leg',(x,-.35,0),(x,.08,1.32),.048,CREAM,8)
    for i in range(3):
        y=-.19+i*.17; z=.31+i*.39
        B('shelf',(0,y,z),(1.12,.42,.06),WOOD,.017,rot=(-.10,0,0))
        B('shelf_lip',(0,y-.21,z+.07),(1.13,.055,.10),LIGHT_WOOD)
        for x in (-.31,.0,.31):
            if i<2:
                E('crust_loaf',(x,y,z+.13),(.11,.16,.095),'#CF8B45',12,6)
                for j in (-1,0,1): B('bread_score',(x+j*.043,y-.035,z+.21),(.019,.13,.011),CREAM,.003,rot=(0,0,.25))
            else: T('ring_pastry',(x,y,z+.08),.065,.032,YELLOW,seg=12)
    B('top_sign',(0,.30,1.43),(1.14,.07,.21),RED)
    for x in (-.25,0,.25): E('sign_grain',(x,.255,1.44),(.045,.014,.075),CREAM,8,4)

@asset('town-arcade-cabinet','Kid Arcade cabinet',family='downtown',description='Purple upright arcade with sloping controls, inset screen, marquee and chunky joystick.',tags=['arcade','play'])
def arcade_cabinet():
    profile=[(-.40,0),(.38,0),(.38,1.78),(-.26,1.78),(-.34,1.54),(-.15,1.09),(-.45,1.00)]
    vs=[(x,y,z) for x in (-.38,.38) for y,z in profile]
    n=len(profile)
    fs=[tuple(reversed(range(n))),tuple(range(n,n*2))]
    fs += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    M('cabinet_shell',vs,fs,PURPLE,.025)
    B('base_plinth',(0,0,.07),(.80,.82,.14),DARK)
    B('screen_surround',(0,-.235,1.34),(.65,.07,.42),DARK,.02,rot=(.36,0,0))
    B('screen',(0,-.281,1.35),(.51,.014,.29),SKY,.012,rot=(.36,0,0))
    B('screen_ground',(0,-.335,1.27),(.46,.012,.052),GREEN,.004,rot=(.36,0,0))
    B('control_deck',(0,-.30,1.035),(.77,.37,.08),LAVENDER,.018,rot=(-.10,0,0))
    R('joystick',(-.20,-.34,1.08),(-.20,-.34,1.20),.018,DARK,8)
    E('joystick_ball',(-.20,-.34,1.23),(.055,.055,.055),RED)
    for x,y in ((.13,-.37),(.25,-.31)): C('button',(x,y,1.09),.037,.025,YELLOW,12)
    B('marquee',(0,-.33,1.66),(.65,.035,.16),CREAM,.017)
    for x in (-.20,0,.20): E('marquee_star',(x,-.358,1.66),(.046,.015,.046),YELLOW,8,4)
    B('coin_panel',(0,-.449,.67),(.26,.03,.24),DARK,.012,rot=(.05,0,0))
    B('coin_slot',(0,-.470,.72),(.12,.013,.025),BRASS,.003)

@asset('town-newspaper-stand','Corner paper stand',family='downtown',description='Red newspaper cabinet with front display, cream headline bands and two folded-paper shelves.',tags=['street','retail'])
def newspaper_stand():
    B('plinth',(0,0,.065),(.72,.56,.13),DARK)
    B('cabinet',(0,0,.72),(.64,.48,1.31),RED,.045)
    B('cream_top',(0,0,1.42),(.74,.57,.12),CREAM)
    B('display_recess',(0,-.253,1.10),(.49,.024,.40),NAVY)
    B('display_paper',(0,-.269,1.10),(.38,.016,.32),CREAM,.007)
    B('headline',(0,-.28,1.19),(.29,.01,.045),NAVY,.003)
    for z in (1.10,1.04): B('print_line',(0,-.281,z),(.29,.01,.015),METAL,.003)
    for z in (.42,.69):
        B('shelf_recess',(0,-.249,z),(.49,.02,.19),DARK)
        for j in range(3): B('folded_paper',(0,-.24,z-.04+j*.027),(.39,.27,.023),CREAM,.005)

@asset('town-parcel-locker','Neighbourhood parcel locker',family='downtown',description='Cream and teal six-door locker, central keypad and deep rain canopy.',tags=['delivery','civic'])
def parcel_locker():
    B('locker_shell',(0,0,1.01),(1.53,.59,1.88),CREAM,.035)
    B('base',(0,0,.10),(1.62,.68,.20),NAVY)
    B('rain_cap',(0,-.015,1.99),(1.68,.76,.10),GREEN)
    for x in (-.49,.49):
        for z in (.44,1.02,1.60):
            B('locker_door',(x,-.307,z),(.43,.035,.48),MINT,.018)
            B('door_latch',(x+.13,-.335,z),(.035,.028,.12),DARK,.006)
    B('terminal',(0,-.335,1.15),(.32,.06,.57),NAVY)
    B('screen',(0,-.372,1.27),(.23,.015,.18),SKY,.008)
    for x in (-.07,0,.07):
        for z in (1.00,1.07): B('key',(x,-.376,z),(.038,.012,.036),CREAM,.005)

@asset('town-fire-hydrant','Town fire hydrant',family='downtown',description='Red hydrant, domed cap, side outlet bosses, cream stripe and anchored flange.',tags=['street','water'])
def fire_hydrant():
    C('base_flange',(0,0,.065),.27,.13,NAVY,12)
    C('barrel',(0,0,.43),.17,.65,RED,16,bevel=.025)
    C('collar',(0,0,.70),.205,.075,CREAM,16)
    E('domed_cap',(0,0,.79),(.20,.20,.15),RED,16,8)
    C('top_nut',(0,0,.95),.055,.075,BRASS,6,bevel=.006)
    for x in (-.23,.23):
        C('outlet',(x,0,.50),.12,.18,RED,12,rot=(0,math.pi/2,0))
        C('cap_nut',(x+(.11 if x>0 else -.11),0,.50),.055,.055,BRASS,6,rot=(0,math.pi/2,0))
    for i in range(4):
        a=i*math.pi/2+math.pi/4
        C('foot_bolt',(math.cos(a)*.21,math.sin(a)*.21,.145),.022,.035,METAL,6,bevel=0)

@asset('town-cafe-table','Pavement bistro table',family='downtown',description='Round butter-yellow table over a green tripod pedestal, with radial base feet.',tags=['cafe','furniture'])
def cafe_table():
    C('top',(0,0,.75),.44,.065,YELLOW,24,bevel=.023)
    C('top_rim',(0,0,.72),.45,.025,CREAM,24,bevel=.007)
    C('pedestal',(0,0,.41),.055,.63,GREEN,12)
    for i in range(3):
        a=i*2.094
        path('foot',[(0,0,.18),(math.cos(a)*.23,math.sin(a)*.23,.07),(math.cos(a)*.36,math.sin(a)*.36,.035)],.035,GREEN)

@asset('town-cafe-chair','Pavement bistro chair',family='downtown',description='Mint bent-tube cafe chair with broad slatted back, cream seat and planted legs.',tags=['cafe','furniture'])
def cafe_chair():
    B('seat',(0,0,.45),(.43,.43,.065),CREAM,.055)
    for x in (-.18,.18):
        R('front_leg',(x,-.22,.025),(x,-.16,.43),.027,GREEN,10)
        path('rear_leg',[(x,.24,.025),(x,.17,.43),(x,.25,.86),(x,.21,.95)],.027,GREEN)
    for z in (.71,.85): B('back_slat',(0,.235,z),(.43,.065,.10),MINT,.025)
    R('rear_stretcher',(-.18,.20,.26),(.18,.20,.26),.018,GREEN,8)

@asset('town-recycling-station','Twin recycling station',family='downtown',description='Paper and bottle bins with different openings under a shared cream rain hood.',tags=['civic','street'])
def recycling_station():
    B('base',(0,0,.06),(1.26,.69,.12),NAVY)
    for x,color in ((-.31,BLUE),(.31,GREEN)):
        B('bin',(x,0,.55),(.56,.54,.91),color,.07)
        B('front_inset',(x,-.28,.43),(.34,.025,.35),CREAM,.025)
        B('lid',(x,0,1.04),(.60,.60,.10),NAVY,.045)
    B('paper_slot',(-.31,-.31,.89),(.31,.02,.07),DARK,.022)
    C('bottle_hole',(.31,-.284,.86),.102,.025,DARK,16,rot=(math.pi/2,0,0),bevel=0)
    B('paper_icon',(-.31,-.298,.43),(.17,.02,.21),BLUE,.01)
    C('bottle_icon',(.31,-.305,.42),.045,.17,GREEN,12)
    C('bottle_neck',(.31,-.305,.53),.025,.07,GREEN,12)
    for x in (-.60,.60): B('hood_post',(x,.25,.75),(.06,.06,1.50),CREAM)
    B('hood',(0,.03,1.50),(1.40,.83,.09),CREAM,.045)

@asset('town-bus-shelter','Billy Isle bus shelter',family='downtown',description='Mint shelter, open front, blue back panels, timber bench and readable bus roundel.',tags=['transit','civic'],tier='hero')
def bus_shelter():
    for x in (-1.20,1.20):
        for y in (-.40,.45): B('post',(x,y,1.12),(.09,.09,2.24),GREEN)
    B('roof',(0,.02,2.28),(2.66,1.25,.17),MINT,.07)
    B('roof_band',(0,-.59,2.28),(2.58,.045,.12),CREAM)
    for x in (-.78,0,.78): B('back_glazing',(x,.45,1.32),(.70,.04,1.62),SKY,.015)
    for x in (-.43,.43): B('bench_leg',(x,.20,.23),(.09,.13,.46),GREEN)
    B('bench_seat',(0,.20,.48),(1.75,.38,.07),WOOD)
    B('bench_back',(0,.39,.76),(1.75,.07,.22),WOOD)
    B('route_panel',(1.20,-.46,1.45),(.08,.23,.52),CREAM)
    C('bus_roundel',(-.88,-.64,2.31),.18,.04,YELLOW,20,rot=(math.pi/2,0,0))
    B('bus_symbol',(-.88,-.674,2.32),(.20,.025,.14),GREEN,.02)
    for x in (-.94,-.82): C('bus_wheel',(x,-.691,2.24),.025,.012,CREAM,10,rot=(math.pi/2,0,0))

@asset('town-post-box','Corner post box',family='downtown',description='Red round-topped post box on a timber post, with mail slot, cream envelope badge and brass collection lock.',tags=['postal','street'])
def post_box():
    # Matches the Downtown painting's kerbside mailbox. The earlier pillar
    # repeated the paper stand's red box, cream cap and navy plinth.
    B('foot_plate',(0,0,.03),(.34,.34,.06),NAVY,.015)
    B('timber_post',(0,0,.50),(.13,.13,.90),WOOD,.02)
    B('post_bracket',(0,0,.965),(.34,.32,.05),NAVY,.012)
    B('box_body',(0,0,1.20),(.54,.46,.42),RED,.035)
    C('round_top',(0,0,1.41),.27,.46,RED,24,rot=(math.pi/2,0,0),bevel=.02)
    B('mail_slot',(0,-.236,1.37),(.30,.02,.045),DARK,.01)
    B('slot_hood',(0,-.245,1.405),(.34,.03,.022),RED,.008)
    B('envelope_badge',(0,-.236,1.17),(.25,.014,.16),CREAM,.01)
    for s in (-1,1): R('envelope_flap',(s*.115,-.246,1.24),(0,-.246,1.16),.012,RED,6)
    B('collection_seam',(0,-.234,1.025),(.46,.012,.012),DARK,.002)
    C('lock',(.20,-.245,1.06),.025,.02,BRASS,10,rot=(math.pi/2,0,0))

@asset('town-parking-meter','Single-bay parking meter',family='downtown',description='Stout teal meter with arched head, cream time dial, coin slot and orange button.',tags=['street','fixture'])
def parking_meter():
    C('foot',(0,0,.065),.20,.13,NAVY,12)
    C('post',(0,0,.69),.055,1.22,METAL,12)
    B('meter_head',(0,0,1.37),(.34,.23,.49),GREEN,.10)
    gauge('time_dial',0,-.13,1.46,.115)
    B('coin_slot',(-.06,-.132,1.23),(.10,.019,.025),DARK,.005)
    C('button',(.09,-.14,1.24),.035,.025,YELLOW,12,rot=(math.pi/2,0,0))

@asset('town-florist-trolley','Flower seller trolley',family='downtown',description='Lavender push trolley with two tiers, six large flower pots and arched handle.',tags=['florist','wheeled'],tier='hero')
def florist_trolley():
    for x in (-.49,.49):
        B('front_parking_leg',(x,-.29,.45),(.06,.06,.90),CREAM)
        B('rear_corner',(x,.29,.49),(.06,.06,.82),CREAM)
        wheel('wheel',x,.20,.17,.17,.08,BRASS)
        path('rear_handle',[(x,.29,.66),(x,.48,1.03),(x,.48,1.18)],.03,CREAM)
    R('handlebar',(-.49,.48,1.18),(.49,.48,1.18),.035,CREAM)
    for z in (.25,.70): B('shelf',(0,0,z),(1.10,.75,.08),LAVENDER)
    for x in (-.35,0,.35):
        pot('upper_pot',x,.03,.75,.14,.22)
        plant('flower_stem',x,.03,.97,.31,True)
        pot('lower_pot',x,-.08,.30,.12,.19,MINT)
        plant('lower_plant',x,-.08,.49,.18)

@asset('town-roof-turbine','Rooftop vent turbine',family='downtown',description='Silver roof ventilator with bowed, swept louvres and a domed crown over square flashing.',tags=['roof','utility'])
def roof_turbine():
    B('flashing',(0,0,.045),(.76,.76,.09),METAL)
    C('neck',(0,0,.22),.23,.34,METAL,20)
    C('bottom_ring',(0,0,.37),.29,.065,NAVY,24)
    # Bowed and swept metal louvres make a vent, not a crown of radial blocks.
    profile=[(.25,.385,-.16),(.33,.46,-.05),(.37,.60,.10),(.31,.75,.25),(.20,.82,.39)]
    for i in range(12):
        a=i*2*math.pi/12; verts=[]
        for r,z,twist in profile:
            for rr,offset in [(r,-.18),(r,.18),(r-.025,.18),(r-.025,-.18)]:
                th=a+twist+offset; verts.append((rr*math.cos(th),rr*math.sin(th),z))
        faces=[(3,2,1,0),(16,17,18,19)]
        for level in range(4):
            for j in range(4):
                k=(j+1)%4; n=level*4
                faces.append((n+j,n+k,n+k+4,n+j+4))
        M('swept_vent_louvre',verts,faces,METAL,.006)
    E('domed_crown',(0,0,.815),(.22,.22,.065),METAL,16,8)
    C('centre_spindle',(0,0,.58),.06,.38,NAVY,12)

@asset('town-clothesline','Rooftop laundry frame',family='downtown',description='Self-supporting clothesline with two cream towels and a distinct blue shirt silhouette.',tags=['roof','laundry'])
def clothesline():
    for x in (-1.15,1.15):
        B('base',(x,0,.065),(.45,.64,.13),NAVY)
        R('post',(x,0,.13),(x,0,1.95),.04,METAL,12)
        R('crossbar',(x,-.28,1.93),(x,.28,1.93),.032,METAL,10)
    for y in (-.23,.23): R('line',(-1.15,y,1.93),(1.15,y,1.93),.012,DARK,6)
    for x in (-.66,.64):
        B('towel',(x,-.23,1.52),(.46,.045,.76),CREAM,.022)
        B('towel_stripe',(x,-.258,1.23),(.45,.012,.09),CORAL,.006)
        for dx in (-.14,.14): B('peg',(x+dx,-.23,1.92),(.045,.07,.10),WOOD,.007)
    B('shirt_body',(0,.23,1.51),(.42,.05,.63),BLUE,.025)
    for s in (-1,1): B('shirt_sleeve',(s*.25,.23,1.70),(.19,.05,.24),BLUE,.02,rot=(0,s*.40,0))
    for x in (-.14,.14): B('peg',(x,.23,1.92),(.045,.07,.10),WOOD,.007)

@asset('town-ticket-machine','Island transit ticket machine',family='downtown',description='Blue ticket terminal with tilted cream fascia, route screen, purchase button and delivery slot.',tags=['transit','civic'])
def ticket_machine():
    B('base',(0,0,.07),(.63,.56,.14),NAVY)
    B('body',(0,0,.83),(.54,.45,1.50),BLUE,.055)
    B('fascia',(0,-.243,1.13),(.47,.05,.69),CREAM,.025,rot=(.08,0,0))
    B('screen',(0,-.28,1.31),(.32,.018,.25),NAVY,.015)
    for x in (-.09,0,.09): C('route_dot',(x,-.295,1.31),.022,.012,YELLOW,10,rot=(math.pi/2,0,0))
    B('ticket_slot',(0,-.25,.65),(.33,.035,.10),DARK,.012)
    B('ticket',(0,-.29,.63),(.19,.10,.025),CREAM,.004)
    C('purchase_button',(.10,-.293,1.02),.055,.025,RED,12,rot=(math.pi/2,0,0))
    B('card_slot',(-.095,-.288,1.03),(.12,.018,.026),NAVY,.004)

@asset('town-vending-machine','Cud Cola vending machine',family='downtown',description='Coral drinks machine, six visible bottles, cream keypad and deep collection recess.',tags=['retail','snacks'])
def vending_machine():
    B('body',(0,0,.94),(.88,.72,1.82),CORAL,.06)
    B('base',(0,0,.07),(.94,.76,.14),NAVY)
    B('display_recess',(-.13,-.37,1.17),(.48,.04,.97),NAVY,.03)
    for x in (-.25,-.02):
        for z in (.85,1.16,1.47):
            C('bottle',(x,-.406,z),.065,.18,YELLOW if x<-.1 else MINT,12)
            C('bottle_neck',(x,-.406,z+.12),.035,.07,CREAM,10)
    B('control_panel',(.29,-.376,1.30),(.19,.04,.57),CREAM,.02)
    for z in (1.12,1.25,1.38): C('selection_button',(.29,-.408,z),.032,.02,GREEN,10,rot=(math.pi/2,0,0))
    B('collection_recess',(0,-.37,.38),(.59,.035,.20),DARK,.035)
    B('pickup_lip',(0,-.40,.28),(.61,.11,.06),CREAM)
    B('header',(0,-.375,1.75),(.72,.035,.15),CREAM,.02)
    T('header_roundel',(0,-.406,1.75),.055,.013,RED,rot=(math.pi/2,0,0),seg=12)

@asset('town-hand-truck','Delivery hand truck',family='downtown',description='Blue sack truck, open frame, wide toe plate, rubber wheels and swept-back grips.',tags=['delivery','wheeled'])
def hand_truck():
    for x in (-.23,.23):
        path('upright',[(x,0,.15),(x,.03,1.20),(x,.18,1.39),(x,.32,1.39)],.035,BLUE)
        R('rubber_grip',(x,.17,1.39),(x,.34,1.39),.044,DARK,10)
        wheel('wheel',x*1.42,.13,.21,.21,.11,CREAM)
    for z in (.30,.65,1.00): R('crossrail',(-.23,0,z),(.23,0,z),.03,BLUE,10)
    B('toe_plate',(0,-.18,.10),(.58,.48,.07),METAL)
    R('axle',(-.38,.13,.21),(.38,.13,.21),.035,DARK,10)

@asset('town-bike-rack','Loop bicycle rack',family='downtown',description='Three rounded cream parking hoops over dark bolted rails, with open wheel gaps.',tags=['street','cycling'])
def bike_rack():
    for y in (-.30,.30): B('ground_rail',(0,y,.04),(1.65,.10,.08),NAVY)
    # Rounded inverted-U hoops: the earlier pointed five-segment loops read as
    # little house outlines rather than bent steel tube.
    arc=[(-.30*math.cos(math.pi*k/10),.56+.30*math.sin(math.pi*k/10)) for k in range(11)]
    for x in (-.56,0,.56):
        path('parking_loop',[(x,-.30,.08)]+[(x,y,z) for y,z in arc]+[(x,.30,.08)],.035,CREAM)
        for y in (-.30,.30): C('loop_foot_collar',(x,y,.10),.05,.04,NAVY,8,bevel=0)
    for x in (-.73,.73):
        for y in (-.30,.30): C('anchor_bolt',(x,y,.09),.026,.03,BRASS,6,bevel=0)

@asset('town-shop-clock','Hanging shop clock',family='downtown',description='Double-sided cream clock face in dark green casing, suspended from a sturdy wall bracket.',tags=['shopfront','clock'])
def shop_clock():
    B('wall_plate',(.48,0,.67),(.10,.23,.90),GREEN)
    path('bracket',[(.44,0,1.05),(-.12,0,1.05),(-.26,0,.91)],.045,GREEN)
    R('bracket_brace',(.44,0,.68),(.05,0,1.04),.032,GREEN,10)
    C('clock_case',(-.24,0,.55),.33,.16,GREEN,24,rot=(math.pi/2,0,0),bevel=.02)
    for s in (-1,1):
        C('clock_face',(-.24,s*.092,.55),.278,.02,CREAM,24,rot=(math.pi/2,0,0),bevel=0)
        for i in range(12):
            a=i*math.pi/6
            B('hour_tick',(-.24+math.sin(a)*.232,s*.108,.55+math.cos(a)*.232),(.018,.012,.045),GREEN,.003,rot=(0,a,0))
        R('minute_hand',(-.24,s*.121,.55),(-.24,s*.121,.73),.013,DARK,6)
        R('hour_hand',(-.24,s*.121,.55),(-.36,s*.121,.55),.017,DARK,6)
        E('hand_pivot',(-.24,s*.126,.55),(.025,.014,.025),BRASS,8,4)
