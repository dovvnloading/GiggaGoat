"""Compose labelled review sheets from the actual mesh renders (Pillow).

python3 asset-library/billy-isle-reserve/source/contact_sheets.py
This makes no concept imagery and does not alter any model render.
"""
from pathlib import Path
import json
import math
from PIL import Image, ImageDraw, ImageFont

ROOT=Path(__file__).resolve().parent.parent
FAMILIES={'hoofington':'HOOFINGTON / GARDEN & FARM',
          'downtown':'DOWNTOWN / DAILY LIFE',
          'boardwalk':'BAA-ARDWALK / AMUSEMENTS',
          'harbor':'OLD LIGHTHOUSE / WORKING HARBOUR',
          'works':'CRANE YARD & DAM / MAINTENANCE',
          'wilds':'PINES & PEAKS / OUTDOOR LIFE'}

def font(size,bold=False):
    for name in (f'DejaVuSans{"-Bold" if bold else ""}.ttf',
                 f'/usr/share/fonts/truetype/dejavu/DejaVuSans{"-Bold" if bold else ""}.ttf'):
        try:return ImageFont.truetype(name,size)
        except OSError:pass
    return ImageFont.load_default(size=size)

def sheet(records,title,path,columns=5,tile=300):
    gap=18
    header=126
    cell_h=tile+68
    rows=math.ceil(len(records)/columns)
    width=columns*tile+(columns+1)*gap
    height=header+rows*cell_h+(rows+1)*gap+38
    canvas=Image.new('RGB',(width,height),'#F4F3EC')
    draw=ImageDraw.Draw(canvas)
    draw.rectangle((0,0,width,header),fill='#273B35')
    draw.text((gap+10,20),'GIGGAGOAT  /  BILLY ISLE RESERVE  /  VOL. 01',font=font(15,True),fill='#EDBE59')
    draw.text((gap+8,54),title,font=font(28,True),fill='#F4F3EC')
    draw.text((gap+10,96),f'{len(records)} original designs · actual Blender mesh renders · staged for future use',font=font(12),fill='#C6D4C1')
    for i,a in enumerate(records):
        x=gap+(i%columns)*(tile+gap)
        y=header+gap+(i//columns)*(cell_h+gap)
        draw.rounded_rectangle((x,y,x+tile,y+cell_h),radius=6,fill='#FFFDF7')
        preview=Image.open(ROOT/a['thumbnail']).convert('RGB').resize((tile,tile),Image.Resampling.LANCZOS)
        canvas.paste(preview,(x,y))
        name=a['name']
        while draw.textlength(name,font=font(14,True))>tile-22:
            name=name[:-2]+'…'
        draw.text((x+10,y+tile+10),name,font=font(14,True),fill='#273B35')
        draw.text((x+10,y+tile+33),f'{a["triangles"]:,} tris  ·  {a["materials"]} materials',font=font(11),fill='#64736A')
        draw.text((x+10,y+tile+48),' × '.join(f'{v:.2f}' for v in a['dimensions_m'])+' m',font=font(10),fill='#64736A')
    draw.text((gap,height-23),'Metres · Y-up · +Z front · base-centred origins · CC0 original geometry',font=font(11),fill='#64736A')
    path.parent.mkdir(parents=True,exist_ok=True)
    canvas.save(path,quality=94)

def main():
    records=[json.loads(f.read_text()) for f in sorted((ROOT/'metadata').glob('*.json'))]
    records=[a for a in records if (ROOT/a['thumbnail']).exists()]
    for family,title in FAMILIES.items():
        group=[a for a in records if a['family']==family]
        if group:
            sheet(group,title,ROOT/'review'/f'{family}.jpg')
    ids=['farm-apple-press','farm-wheelbarrow','town-espresso-cart','town-florist-trolley',
         'fair-strength-tester','fair-claw-cabinet','harbor-lens-service-stand','harbor-diving-helmet',
         'works-generator-trailer','works-spillway-actuator','wilds-ranger-cabinet','wilds-trail-backpack']
    # Prefer signature designs; fill only if an ID changed during art review.
    featured=[a for id in ids for a in records if a['id']==id]
    if len(featured)<12:
        for family in FAMILIES:
            choices=[a for a in records if a['family']==family and a not in featured]
            featured.extend(choices[:max(0,2-sum(a['family']==family for a in featured))])
    if featured:
        sheet(featured[:12],f'{len(records)} OBJECTS. ONE LIVELY LITTLE ISLAND.',ROOT/'review'/'overview.jpg',columns=4,tile=360)
    print(f'Composed review sheets from {len(records)} rendered exports.')

if __name__=='__main__':
    main()
