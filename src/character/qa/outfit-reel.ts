import {costumeIds,costumes,isCostume,type CostumeId} from '../RomanCostumes';
import * as T from 'three';
import {gzipSync} from 'node:zlib';
import {writeFileSync,readFileSync} from 'node:fs';
import type {SoftwareFrame} from '../../core/SoftwareFrame';
import {SoftwareGameRenderer} from '../../core/SoftwareGameRenderer';
import {WEARABLES,type Keepsakes} from '../../core/Keepsakes';
import {Sheet,output} from './render-fixture';

// Pixel index + reciprocal depth, then RGBA. Keep the depth buffers for each
// independently moving part so the same rendered pixels can serve all outfits.
const side=232;
type LayerMap=Record<string,Uint32Array>;
type Frame={form:string,clip:string,phase:number,layers:Record<string,[number,number]>};
const viewBuffer=new Uint32Array(side*side), z=new Uint16Array(side*side);
function composite(map:LayerMap,names:string[]){
  viewBuffer.fill(0);
  z.fill(0);
  let count=0;
  for(const name of names){
    const pixels=map[name];
    if(!pixels)continue;
    for(let i=0;i<pixels.length;i+=2){
      const x=pixels[i]! & 65535,d=pixels[i]!>>>16;
      if(d<=z[x]!)continue;
      if(z[x]===0)count++;
      z[x]=d;
      viewBuffer[x]=pixels[i+1]!;
    }
  }
  return count;
}
// Store coordinate differences and colour channels in separate planes so
// long runs of adjacent pixels and flat fills compress without losing detail.
function pack(values:Uint32Array[],length:number){
  const n=length/2;
  const bytes=Buffer.alloc(n*7);
  let k=0;
  for(const layer of values){
    let last=0,depth=0;
    for(let i=0;i<layer.length;i+=2,k++){
      const x=layer[i]!&65535,d=layer[i]!>>>16,rgba=layer[i+1]!;
      bytes[k]=x-last;bytes[k+n]=(x-last)>>>8;
      bytes[k+2*n]=d-depth;bytes[k+3*n]=(d-depth)>>>8;
      bytes[k+4*n]=rgba;bytes[k+5*n]=rgba>>>8;bytes[k+6*n]=rgba>>>16;
      last=x;depth=d;
    }
  }
  return gzipSync(bytes,{level:5});
}
function visible(layer?:Uint32Array){
  if(!layer)return false;
  for(let i=0;i<layer.length;i+=2){
    const index=layer[i]!&65535;
    if(z[index]===layer[i]!>>>16 && viewBuffer[index]===layer[i+1])return true;
  }
  return false;
}
type Visibility={form:string,id:number,frames:number,slots:string[],seen:number[]};
const featured:Record<string,string>={Run:'ghost-sheet',Jump:'soda-jumper',Glide:'surveyor-roll',Pilot:'ufo-claw'};
export class OutfitReel {
  private visibility=new Map<string,Visibility>();
  private sheet=new Sheet(4);
  private frames:Frame[]=[];
  private chunks:Buffer[]=[];
  private camera=new T.PerspectiveCamera(32,1,.01,100);
  private scene=new T.Scene();
  private renderer=new SoftwareGameRenderer({} as HTMLCanvasElement,{
    createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}) as ImageData,
    putImageData(){},
  });
  constructor(){
    this.renderer.setSize(side,side,false);
  }
  private layer(scene:T.Scene,body?:Float32Array){
    this.renderer.render(scene,this.camera);
    const {depth,pixels}=(this.renderer as unknown as {frame:SoftwareFrame}).frame;
    const words:number[]=[];
    for(let i=0;i<depth.length;i++){
      if(depth[i]!<=(body?.[i]??0))continue;
      const d=Math.min(65535,Math.round(depth[i]!*120000));
      words.push((d<<16)|i,pixels[i]!);
    }
    return {words:Uint32Array.from(words),depth};
  }
  capture(form:string,clip:string,phase:number,angle:number,body:T.Scene,items:Map<string,T.Mesh[]>,
          outfits:Keepsakes['equipped'][],wearSuit:(back:CostumeId)=>void){
    const glide=clip==='Glide',roman=form==='roman',pilot=clip==='Pilot';
    const target=new T.Vector3(0,glide?(roman?1.32:1.54):pilot?.7:roman?1.14:1,0);
    const scale=glide?(roman?4.25:4.64):pilot?3.35:roman?2.72:2.9;
    this.camera.position.set(Math.sin(angle),.15,Math.cos(angle)).multiplyScalar(scale/.57349).add(target);
    this.camera.lookAt(target);
    const base=this.layer(body);
    const skinDepth=base.depth.slice();
    const map:LayerMap={skin:base.words};
    // All accessory fragments behind the skin have already been discarded.
    for(let i=0;i<base.words.length;i+=2)base.words[i]=(base.words[i]!&65535)|65536;
    if(base.words.length<1200)throw Error('Missing body '+form+' '+clip);
    for(const [id,meshes] of items){
      if(id==='cockpit'&&!pilot)continue;
      if(pilot && !['cockpit',...WEARABLES.filter(w=>w.slot!=='back').map(w=>w.id)].includes(id))continue;
      this.scene.clear();
      for(const mesh of meshes)this.scene.add(mesh);
      map[id]=this.layer(this.scene,skinDepth).words;
    }
    if(roman && !pilot)for(const back of costumeIds){
      wearSuit(back);
      const suit=this.layer(body);
      const depth=suit.depth.slice();
      const prefix=back+':';
      map[prefix+'suit']=suit.words;
      if(suit.words.length<1200)throw Error('Missing '+back+' suit');
      for(let i=0;i<suit.words.length;i+=2)suit.words[i]=(suit.words[i]!&65535)|65536;
      for(const [key,meshes] of items){
        const hat=!costumes[back].hood && WEARABLES.some(item=>item.slot==='head' && key===item.id);
        if(!hat && key!==back && key!==back+'-hood' && !key.startsWith('fitted-') && key!=='sail')continue;
        this.scene.clear();this.scene.add(...meshes);
        const name=key===back || key===back+'-hood'?key:prefix+key.replace(/^fitted-/,'');
        map[name]=this.layer(this.scene,depth).words;
      }
    }
    const values:Uint32Array[]=[];
    let total=0;
    const layers:Frame['layers']={};
    for(const [id,layer] of Object.entries(map)){
      for(let i=0;i<layer.length;i+=2){
        const p=layer[i]!&65535;
        if(p<side||p>=side*(side-1)||p%side===0||p%side===side-1){
          throw Error('Frame edge '+[form,clip,phase,id].join(' '));
        }
      }
      layers[id]=[total,layer.length];
      total+=layer.length;
      values.push(layer);
    }
    // Exercise depth resolution for every selection in the capture, including
    // muted hats. Only identical catalog outputs share the rendered layers.
    for(const [i,{head,neck,back}] of outfits.entries()){
      if(pilot && back!=='ufo-claw')continue;
      const hood=back && (back+'-hood') in map;
      const suited=roman && isCostume(back);
      const prefix=suited?back+':':'';
      const names=[suited?prefix+'suit':'skin',hood?back+'-hood':head?prefix+head:'',neck?prefix+neck:''];
      if(pilot)names.push('cockpit');
      else if(suited)names.push(...(glide?[prefix+'harness',prefix+'sail']:[back]));
      else if(glide)names.push('harness','saddle','sail');
      else if(back)names.push('harness-'+back,back);
      else names.push('patch');
      if(composite(map,names)<600)throw Error('Empty frame');
      const key=form+'-'+i;
      const row=this.visibility.get(key)??{form,id:i+1,frames:0,slots:[hood?back+'-hood':head??'',neck??'',back??''],seen:[0,0,0]};
      row.frames++;
      for(const [slot,id] of row.slots.entries()){
        if(!id || slot===2 && glide)continue;
        if(visible(map[slot===2 && pilot?'cockpit':slot<2?names[slot+1]!:id]))row.seen[slot]=row.seen[slot]!+1;
      }
      this.visibility.set(key,row);
      if(featured[clip] && head==='pinwheel-cap' && neck==='lamp-charm' && back===featured[clip] && (phase===.125||phase===.625)){
        for(let i=0;i<viewBuffer.length;i++)if(!z[i])viewBuffer[i]=0xffead0bd;
        this.sheet.add({data:new Uint8ClampedArray(viewBuffer.buffer)} as ImageData,form+'   /   '+clip+'   '+Math.round(phase*100)+'%');
      }
    }
    this.chunks.push(pack(values,total));
    this.frames.push({form,clip,phase,layers});
  }
  save(){
    this.renderer.dispose();
    const csv=['Form,Outfit,Rendered frames,Head layer,Head visible frames,Neck layer,Neck visible frames,Back layer,Back visible frames'];
    for(const {form,id,frames,slots,seen} of this.visibility.values()){
      const counts=slots.flatMap((name,i)=>{
        if(name&&!seen[i])throw Error('Item hidden throughout '+form+' '+id+' '+name);
        return [name,name?seen[i]:''];
      });
      csv.push([form,id,frames,...counts].join(','));
    }
    writeFileSync(output+'/visibility.csv',csv.join('\n')+'\n');
    this.sheet.save('turns',side,side);
    const meta=this.frames.map((f,i)=>({...f,bytes:this.chunks[i]!.toString('base64')}));
    const html=readFileSync('src/character/qa/outfit-reel.html','utf8');
    writeFileSync(output+'/outfits.html',html.replace('/*CATALOG*/',JSON.stringify(
      WEARABLES.map(({id,slot,name})=>({id,slot,name})))).replace('/*FRAMES*/',JSON.stringify(meta)));
    writeFileSync('.vite/outfits/frames.json',JSON.stringify(this.frames.map(({form,clip,phase})=>({form,clip,phase}))));
  }
}
