import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { expect } from 'vitest';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const output = 'docs/art/qa/roman';
export function texture(input:Buffer,flipY=false) {
  const bytes=execFileSync('python',['-c',[
    'from PIL import Image','import io,sys,struct',
    'm=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGBA")',
    'm.thumbnail((1024,1024))','sys.stdout.buffer.write(struct.pack("<II",*m.size)+m.tobytes())',
  ].join('\n')],{input,maxBuffer:8*1024*1024,windowsHide:true});
  const map=new T.DataTexture(new Uint8Array(bytes.buffer,bytes.byteOffset+8,bytes.length-8),
    bytes.readUInt32LE(0),bytes.readUInt32LE(4));
  map.flipY=flipY;
  map.colorSpace=T.SRGBColorSpace;
  map.needsUpdate=true;
  return map;
}

export async function load(path:string) {
  const bytes=readFileSync('public/assets/characters/'+path);
  const end=20+bytes.readUInt32LE(12);
  const root=JSON.parse(bytes.toString('utf8',20,end));
  const result=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  const maps=new Map<number,T.DataTexture>();
  result.scene.traverse(obj=>{
    if(!(obj instanceof T.Mesh)) return;
    for(const mat of [obj.material].flat()){
      const index=result.parser.associations.get(mat)?.materials ?? 0;
      const t=root.materials[index].pbrMetallicRoughness?.baseColorTexture?.index;
      if(t===undefined)continue;
      const v=root.bufferViews[root.images[root.textures[t].source??root.textures[t].extensions.EXT_texture_webp.source].bufferView];
      const start=end+8+(v.byteOffset??0);
      if(!maps.has(t))maps.set(t,texture(bytes.subarray(start,start+v.byteLength)));
      mat.map=maps.get(t);
    }
  });
  expect(maps.size).toBeGreaterThan(0);
  return result;
}

export class Sheet {
  private frames:Buffer[]=[];
  private names:string[]=[];
  constructor(readonly columns:number){}
  add(frame:ImageData,name=''){
    this.frames.push(Buffer.from(frame.data));
    this.names.push(name);
  }
  save(file:string,w:number,h:number){
    execFileSync('python',['-c',[
      'from PIL import Image,ImageDraw,ImageFont','import sys,json,math',
      'path,w,h,n,labels=sys.argv[1:]', 'w,h,n=int(w),int(h),int(n)',
      'labels=json.loads(labels)','pad=30 if any(labels) else 0',
      'canvas=Image.new("RGB",(w*n,(h+pad)*math.ceil(len(labels)/n)),"#291841")',
      'draw=ImageDraw.Draw(canvas)',
      'try: font=ImageFont.truetype("segoeuib.ttf",15)',
      'except OSError: font=ImageFont.load_default()',
      'for i,name in enumerate(labels):',
      ' x,y=(i%n)*w,(i//n)*(h+pad)',
      ' canvas.paste(Image.frombytes("RGBA",(w,h),sys.stdin.buffer.read(w*h*4)),(x,y))',
      ' if name: draw.text((x+10,y+h+4),name,font=font,fill="#ffe69d")',
      'canvas.save(path,quality=95,subsampling=0)',
    ].join('\n'),output+'/'+file+'.jpg',String(w),String(h),String(this.columns),JSON.stringify(this.names)],
    {input:Buffer.concat(this.frames),windowsHide:true});
  }
}
