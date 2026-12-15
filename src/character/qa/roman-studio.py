"""Blender background renderer for the frozen in-game costume. See the QA notes."""
from pathlib import Path
import math
import json
import sys
import bpy
import numpy as np
from mathutils import Vector

base = Path('.vite/roman-studio')
output = Path('docs/art/qa/roman')
args = sys.argv[sys.argv.index('--')+1:]
shot, width, samples = args[:3]
width, samples = int(width), int(samples)
draft = 'draft' in args
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.render.threads_mode = 'FIXED'
scene.render.threads = 1
scene.cycles.samples = samples
scene.cycles.use_denoising = True
scene.cycles.denoiser = 'OPENIMAGEDENOISE'
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = .06
scene.cycles.adaptive_min_samples = min(4,samples)
scene.cycles.max_bounces = 3
scene.cycles.diffuse_bounces = 1
scene.cycles.glossy_bounces = 1
scene.cycles.sample_clamp_indirect = 3
scene.cycles.use_light_tree = True
scene.render.resolution_x = width
scene.render.resolution_y = int(width * (0.5 if shot == 'back-gear' else 1.16 if shot == 'portrait' else 2/3 if shot == 'prizes' else 1.0))
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.compression = 18
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - High Contrast'
scene.view_settings.exposure = -1.15
scene.world = bpy.data.worlds.new('Skylight')
if bpy.app.version < (5,0,0):scene.world.use_nodes=True
bg = scene.world.node_tree.nodes['Background']
bg.inputs[0].default_value = (.48,.59,1,1)
bg.inputs[1].default_value = .34

def newmat(name):
    m=bpy.data.materials.new(name)
    if bpy.app.version < (5,0,0):m.use_nodes=True
    tree=m.node_tree
    return m,tree.nodes['Principled BSDF'],tree.nodes.new,tree.links.new

def tex(create,path,data=False):
    node=create('ShaderNodeTexImage')
    node.image=bpy.data.images.load(str(path.resolve()),check_existing=True)
    if data: node.image.colorspace_settings.name='Non-Color'
    return node.outputs['Color']

def character():
    m,bs,create,link=newmat('Roman | embedded PBR')
    albedo=tex(create,base/'albedo.jpg')
    link(albedo,bs.inputs['Base Color'])
    split=create('ShaderNodeSeparateColor')
    link(tex(create,base/'finish.png',True),split.inputs[0])
    link(split.outputs[1],bs.inputs['Roughness'])
    link(split.outputs[2],bs.inputs['Metallic'])
    normal=create('ShaderNodeNormalMap')
    link(tex(create,base/'normal.jpg',True),normal.inputs['Color'])
    link(normal.outputs[0],bs.inputs['Normal'])
    return m

def wardrobe(swatch):
    m,bs,create,link=newmat('Keepsakes | '+str(swatch))
    pigment=create('ShaderNodeVertexColor')
    pigment.layer_name='Tint'
    mix=create('ShaderNodeMixRGB')
    mix.blend_type='MULTIPLY'
    mix.inputs[0].default_value=1
    atlas=tex(create,Path('public/assets/generated/keepsake-materials.webp'))
    link(atlas,mix.inputs[1])
    link(pigment.outputs[0],mix.inputs[2])
    link(mix.outputs[0],bs.inputs['Base Color'])
    rough,metal=[(103,150),(86,13),(234,0),(175,3),(86,13)][swatch]
    bs.inputs['Roughness'].default_value=rough/255
    bs.inputs['Metallic'].default_value=metal/255
    if swatch in (2,3):
        bump=create('ShaderNodeBump')
        bump.inputs['Distance'].default_value=.00045
        bump.inputs['Strength'].default_value=.36
        link(atlas,bump.inputs['Height'])
        link(bump.outputs[0],bs.inputs['Normal'])
        if swatch==2:
            bs.inputs['Sheen Weight'].default_value=.145
    if swatch==4:
        link(mix.outputs[0],bs.inputs['Emission Color'])
        bs.inputs['Emission Strength'].default_value=1.32
    return m

skin=character()
fabric=[wardrobe(i) for i in range(5)]
def roman(tag,x,angle):
    low=10
    group=[]
    with (base/(tag+'.bin')).open('rb') as file:
        for desc in json.loads((base/(tag+'.json')).read_text()):
            size=desc['size']
            def read(count,dim,dtype='float32'):
                return np.fromfile(file,dtype=dtype,count=dim*count).reshape(count,dim)
            pos=read(size,3)
            normal=read(size,3)
            uv=read(size,2)
            tint=read(size,3)
            indices=read(desc['indices']//3,3,'int32')
            low=min(low,float(pos[indices.ravel(),2].min()))
            mesh=bpy.data.meshes.new(desc['name'])
            mesh.vertices.add(len(pos))
            mesh.vertices.foreach_set('co',pos.ravel())
            mesh.loops.add(indices.size)
            mesh.loops.foreach_set('vertex_index',indices.ravel())
            mesh.polygons.add(len(indices))
            mesh.polygons.foreach_set('loop_start',np.arange(0,indices.size,3,dtype='int32'))
            mesh.update(calc_edges=True)
            mesh.polygons.foreach_set('use_smooth',np.ones(len(indices),dtype=bool))
            layer=mesh.uv_layers.new(name='UV')
            layer.data.foreach_set('uv',uv[indices.ravel()].ravel())
            if desc['skin']:
                mesh.materials.append(skin)
            else:
                for mat in fabric:mesh.materials.append(mat)
                attr=mesh.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
                rgba=np.ones((size,4),dtype='float32')
                rgba[:,:3]=tint
                attr.data.foreach_set('color',rgba.ravel())
                face=indices[:,0]
                swatch=(uv[face,0]>.5).astype('int32')+2*(uv[face,1]>.5).astype('int32')
                if desc['name']=='lamp-charm':
                    swatch[(tint[face,0]>.87)&(tint[face,2]<.12)]=4
                mesh.polygons.foreach_set('material_index',swatch)
            mesh.normals_split_custom_set_from_vertices(normal.tolist())
            obj=bpy.data.objects.new(desc['name'],mesh)
            scene.collection.objects.link(obj)
            obj.rotation_euler.z=math.radians(angle)
            group.append(obj)
    for o in group:o.location=(x,0,-low)
    bpy.context.view_layer.update()
    for o in group:
        print(tag,o.name,tuple(round(v,3) for v in o.dimensions),flush=True)

def area(name,xyz,power,size,color,target=(0,0,1.35)):
    lamp=bpy.data.lights.new(name,'AREA')
    lamp.energy=power
    lamp.shape='DISK'
    lamp.size=size
    lamp.color=color
    obj=bpy.data.objects.new(name,lamp)
    scene.collection.objects.link(obj)
    obj.location=xyz
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()

def camera(xyz,aim,lens):
    data=bpy.data.cameras.new('Studio')
    data.lens=lens
    data.sensor_fit='HORIZONTAL'
    c=bpy.data.objects.new('Studio',data)
    scene.collection.objects.link(c)
    c.location=xyz
    c.rotation_euler=(Vector(aim)-c.location).to_track_quat('-Z','Y').to_euler()
    scene.camera=c

# A continuous sweep keeps the contact shadow and the background in the same scene.
points=[(-9,0),(1.15,0)]
for i in range(1,41):
    a=i*math.pi/80
    points.append((1.15+1.6*math.sin(a),1.6*(1-math.cos(a))))
points.append((2.75,8))
mesh=bpy.data.meshes.new('Sweep')
mesh.from_pydata([(x,y,z) for y,z in points for x in (-14,14)],[],
                 [(i,i+1,i+3,i+2) for i in range(0,len(points)*2-2,2)])
mesh.update()
for poly in mesh.polygons: poly.use_smooth=True
cyc=bpy.data.objects.new('Cyclorama',mesh)
scene.collection.objects.link(cyc)
ground,bs,create,link=newmat('Indigo')
bs.inputs['Base Color'].default_value=(.062,.044,.137,1)
bs.inputs['Roughness'].default_value=.92
mesh.materials.append(ground)

if shot=='back-gear':
    roman('rocket',-1.526,47)
    roman('laundry',-.505,10)
    roman('courier',.53,-19)
    roman('reserve',1.55,-44)
    camera((0,-8.45,1.43),(0,0,.928),68)
elif shot=='prizes':
    roman('rex',-1.12,47)
    roman('ghost',.035,-9)
    roman('slime',1.18,142)
    camera((0,-6.8,1.43),(0,0,1.02),68)
elif shot=='portrait':
    roman('portrait',0,42)
    camera((0,-2.10,1.695),(-.044,0,1.545),68)
elif shot=='pair':
    roman('stride',-.485,27)
    roman('rest',.48,144)
    camera((0,-5.3,1.31),(0,0,1.0),77)
else:
    roman('sprint',0,119)
    camera((0,-3.2,1.40),(-.06,0,1.32),60)
area('Warm softbox',(-2.4,-2.5,3.89),440,2.7,(1,.80,.62))
area('High sky',(2.5,-1.6,2.6),146,2.2,(.61,.79,1))
area('Gold edge',(1.3,1.8,3.25),570,1.65,(1,.59,.29))
area('Sky edge',(-2,1.1,2.6),310,1.45,(.35,.73,1))
area('Catchlight',(0,-2.4,1.45),44,1.5,(1,.87,.74))
area('Cove',(0,1.75,1.26),58,2.3,(.48,.57,1),(0,2.74,1.36))
path=(base if draft else output)/('roman-back-gear.png' if shot=='back-gear' else 'roman-prizes.png' if shot=='prizes' else 'roman-shark-'+shot+'.png')
scene.render.filepath=str(path.resolve())
bpy.ops.render.render(write_still=True)
