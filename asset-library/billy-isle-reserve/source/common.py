"""Original Billy Isle modelling vocabulary. Blender Z-up, front -Y, metres.

glTF exports Y-up/front +Z. All helper rotations are degrees.
"""
import math
import bpy
from mathutils import Vector

REGISTRY = {}
PALETTE = {
    'cream': '#F6EAD2', 'chalk': '#F5F0E6', 'white': '#FFF8EB',
    'red': '#D84F3D', 'coral': '#F08A6C', 'orange': '#F28A2E',
    'yellow': '#F5C518', 'hay': '#F2C14F', 'mint': '#9FDCC4',
    'teal': '#35AFA7', 'aqua': '#7FD6D0', 'blue': '#2F5A9E',
    'navy': '#283D54', 'green': '#3F7D4C', 'moss': '#86B95A',
    'leaf': '#77B754', 'lavender': '#B9A6E0', 'purple': '#7A4CFF',
    'pink': '#E98AA0', 'wood': '#A87443', 'wood_light': '#CCA26A',
    'wood_dark': '#754D34', 'metal': '#738792', 'steel': '#B8C6CA',
    'brass': '#C89949', 'rubber': '#333B43', 'dark': '#343B4B',
    'stone': '#8F969B', 'concrete': '#C9C3B8', 'glass': '#72B9C8',
    'water': '#21A8C6', 'black': '#252E37', 'soil': '#674C3B',
}

def asset(id, name, family, description, tags=(), tier='prop', **extra):
    def register(fn):
        if id in REGISTRY:
            raise ValueError(f'Duplicate asset ID: {id}')
        REGISTRY[id] = dict(id=id, name=name, family=family,
                            description=description, tags=list(tags),
                            tier=tier, build=fn, **extra)
        return fn
    return register

def material(key):
    if isinstance(key, bpy.types.Material):
        return key
    name = 'BI_' + key.replace('#', '')
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    value = PALETTE.get(key, key).lstrip('#')
    rgb = [int(value[i:i+2], 16)/255 for i in (0, 2, 4)]
    linear = [v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in rgb]
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*linear, 1)
    mat.use_nodes = True
    mat.use_backface_culling = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*linear, 1)
    shader.inputs['Roughness'].default_value = .42 if key in ('metal', 'steel', 'brass') else .72
    shader.inputs['Metallic'].default_value = .3 if key in ('metal', 'steel', 'brass') else 0
    return mat

def _finish(obj, name, mat, rot=(0,0,0)):
    obj.name = name
    obj.data.name = name + '_mesh'
    obj.data.materials.append(material(mat))
    obj.rotation_euler = [math.radians(v) for v in rot]
    return obj

def bevelled(obj, amount=.035, segments=2):
    if amount > 0:
        mod = obj.modifiers.new('Soft manufactured edges', 'BEVEL')
        mod.width, mod.segments = amount, segments
    return obj

def box(name, loc, size, mat, bevel=.035, rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    _finish(obj, name, mat, rot)
    return bevelled(obj, min(bevel, min(size)*.22))

def cylinder(name, loc, radius, depth, mat, vertices=20, rot=(0,0,0), bevel=.015):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc)
    return bevelled(_finish(bpy.context.object, name, mat, rot), min(bevel, depth*.15, radius*.15))

cyl = cylinder

def cone(name, loc, r1, r2, depth, mat, vertices=20, rot=(0,0,0), bevel=.01):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=loc)
    return bevelled(_finish(bpy.context.object, name, mat, rot), min(bevel, depth*.1))

def sphere(name, loc, scale, mat, segments=16, rings=8, rot=(0,0,0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=1, location=loc)
    obj = _finish(bpy.context.object, name, mat, rot)
    obj.scale = scale if hasattr(scale, '__len__') else (scale,)*3
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj

def torus(name, loc, major_radius, minor_radius, mat, rot=(0,0,0), major_segments=24, minor_segments=8):
    bpy.ops.mesh.primitive_torus_add(major_segments=major_segments, minor_segments=minor_segments,
        location=loc, major_radius=major_radius, minor_radius=minor_radius)
    obj = _finish(bpy.context.object, name, mat, rot)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj

def beam(name, a, b, width, mat, bevel=.02):
    a,b = Vector(a),Vector(b)
    if (b-a).length < 1e-6:
        raise ValueError(f'{name}: zero length beam')
    w = (width,width) if isinstance(width,(float,int)) else width
    obj = box(name,(a+b)/2,(w[0],w[1],(b-a).length),mat,bevel=bevel)
    obj.rotation_euler = (b-a).to_track_quat('Z','Y').to_euler()
    return obj

def rod(name,a,b,radius,mat,vertices=12):
    a,b = Vector(a),Vector(b)
    obj = cylinder(name,(a+b)/2,radius,(b-a).length,mat,vertices=vertices,bevel=0)
    obj.rotation_euler = (b-a).to_track_quat('Z','Y').to_euler()
    return obj

def pipe(name,points,radius,mat,resolution=6):
    curve = bpy.data.curves.new(name+'_path','CURVE')
    curve.dimensions,curve.resolution_u = '3D',1
    curve.bevel_depth,curve.bevel_resolution = radius,max(0,resolution//4-1)
    curve.use_fill_caps = True
    spline = curve.splines.new('POLY')
    spline.points.add(len(points)-1)
    for p,co in zip(spline.points,points):
        p.co = (*co,1)
    obj = bpy.data.objects.new(name,curve)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material(mat))
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target='MESH')
    return bpy.context.object

def mesh_obj(name,vertices,faces,mat,bevel=0):
    mesh = bpy.data.meshes.new(name+'_mesh')
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material(mat))
    return bevelled(obj,bevel)

mesh = mesh_obj

def lathe(name,profile,mat,segments=24,loc=(0,0,0)):
    verts=[(loc[0]+r*math.cos(2*math.pi*j/segments),loc[1]+r*math.sin(2*math.pi*j/segments),loc[2]+z)
           for r,z in profile for j in range(segments)]
    faces=[]
    for i in range(len(profile)-1):
        for j in range(segments):
            k=(j+1)%segments
            faces.append((i*segments+j,i*segments+k,(i+1)*segments+k,(i+1)*segments+j))
    faces += [tuple(range(segments-1,-1,-1)),tuple((len(profile)-1)*segments+j for j in range(segments))]
    return mesh_obj(name,verts,faces,mat)

def text_obj(name,body,loc,size,mat='cream',rot=(90,0,0),extrude=.005,align='CENTER'):
    data=bpy.data.curves.new(name,'FONT')
    data.body,data.size,data.align_x=body,size,align
    data.align_y,data.extrude,data.resolution_u='CENTER',extrude,3
    obj=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    obj.location=loc
    obj.rotation_euler=[math.radians(v) for v in rot]
    data.materials.append(material(mat))
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.object.convert(target='MESH')
    return bpy.context.object

def wheel(name,loc,radius=.23,width=.16,mat='rubber',hub='cream',axis='X'):
    rot=(0,90,0) if axis=='X' else (90,0,0)
    cylinder(name+'_tire',loc,radius,width,mat,20,rot,bevel=.025)
    cylinder(name+'_hub',loc,radius*.48,width+.016,hub,16,rot,bevel=.008)

def hoof_badge(name,loc,size=.2,mat='cream'):
    for s in (-1,1):
        sphere(name+str(s),(loc[0]+s*size*.25,loc[1],loc[2]),
               (size*.21,size*.08,size*.35),mat,segments=12,rings=6,rot=(0,s*12,0))
