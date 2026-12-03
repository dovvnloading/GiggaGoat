"""Rebuild the reserve with Blender; never writes into public/ or src/.

blender -b -t 4 --python asset-library/billy-isle-reserve/source/build.py -- --render
Use --family hoofington, --only farm-apple-press, or --module farm_town.
"""
import argparse
import importlib
import json
import math
from pathlib import Path
import struct
import sys

import bpy
import bmesh
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
from common import REGISTRY, PALETTE, material

MODULES = ['farm_town', 'coast_fair', 'works_wilds']

def args():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--module', choices=MODULES)
    p.add_argument('--family')
    p.add_argument('--only', help='Comma-separated stable IDs')
    p.add_argument('--render', action='store_true')
    p.add_argument('--render-only', action='store_true')
    p.add_argument('--blend', action='store_true', help='Save editable Blender family scenes')
    p.add_argument('--resolution', type=int, default=480)
    p.add_argument('--samples', type=int, default=64)
    return p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])

def clean():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def normalize(objects):
    bpy.context.view_layer.update()
    # Rotated object bounding-box corners include empty space. Measure the
    # evaluated vertices so bevels, inclined feet and round parts really sit
    # on the exported floor, instead of hovering a few millimetres above it.
    depsgraph = bpy.context.evaluated_depsgraph_get()
    corners = []
    for obj in objects:
        evaluated = obj.evaluated_get(depsgraph)
        evaluated_mesh = evaluated.to_mesh()
        corners.extend(evaluated.matrix_world @ v.co for v in evaluated_mesh.vertices)
        evaluated.to_mesh_clear()
    lo = Vector([min(v[i] for v in corners) for i in range(3)])
    hi = Vector([max(v[i] for v in corners) for i in range(3)])
    shift = Vector((-(lo.x+hi.x)/2, -(lo.y+hi.y)/2, -lo.z))
    for o in objects:
        o.location += shift
    bpy.context.view_layer.update()

def evaluated_parts():
    """Apply authored bevels, repair winding, weld collapsed lathe poles."""
    objects = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if not objects:
        raise ValueError('Builder produced no meshes')
    normalize(objects)
    for o in objects:
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        for mod in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.000001)
        bmesh.ops.dissolve_degenerate(bm, edges=list(bm.edges), dist=.0000001)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(o.data)
        bm.free()
        o.data.update()
    return objects

def export_model(record):
    objects = evaluated_parts()
    part_names = [o.name for o in objects]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = record['id']
    obj.data.name = record['id']
    # One mesh, one primitive per used material; no per-bolt scene nodes.
    mats = []
    for slot in obj.material_slots:
        if slot.material not in mats:
            mats.append(slot.material)
    old = [slot.material for slot in obj.material_slots]
    indices = [mats.index(old[p.material_index]) for p in obj.data.polygons]
    obj.data.materials.clear()
    for mat in mats:
        obj.data.materials.append(mat)
    for poly, idx in zip(obj.data.polygons, indices):
        poly.material_index = idx
    obj.data.calc_loop_triangles()
    tris = len(obj.data.loop_triangles)
    path = ROOT / 'models' / record['family'] / (record['id'] + '.glb')
    path.parent.mkdir(parents=True, exist_ok=True)
    obj['asset_id'] = record['id']
    obj['library'] = 'Billy Isle Reserve / Volume 01'
    obj['integration_status'] = 'staged-only'
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB',
        use_selection=True, export_yup=True, export_apply=True,
        export_extras=True, export_animations=False, export_cameras=False,
        export_lights=False, export_texcoords=False, export_normals=True,
        export_materials='EXPORT')
    raw = path.read_bytes()
    doc = json.loads(raw[20:20+struct.unpack_from('<I', raw, 12)[0]])
    bounds = [obj.matrix_world @ v.co for v in obj.data.vertices]
    lo = [min(v[i] for v in bounds) for i in range(3)]
    hi = [max(v[i] for v in bounds) for i in range(3)]
    # Document the exported frame, not Blender's source frame.
    dim = [round(hi[0]-lo[0],4), round(hi[2]-lo[2],4), round(hi[1]-lo[1],4)]
    metadata = {k:v for k,v in record.items() if k != 'build'}
    metadata.update(path=path.relative_to(ROOT).as_posix(),
        thumbnail=f'previews/{record["family"]}/{record["id"]}.jpg',
        triangles=tris, vertices=sum(doc['accessors'][p['attributes']['POSITION']]['count']
            for m in doc['meshes'] for p in m['primitives']),
        materials=len(doc.get('materials',[])),
        primitives=sum(len(m['primitives']) for m in doc['meshes']),
        bytes=len(raw), dimensions_m=dim, pivot='base-center', up_axis='+Y', front_axis='+Z',
        source=f'source/{record["build"].__module__}.py',
        source_parts=part_names, status='staged-only',
        collision={'type':'not-authored','suggestion':'Author simple compound colliders before integration'},
        rigged=False, textured=False, license='CC0-1.0')
    meta = ROOT / 'metadata' / (record['id']+'.json')
    meta.parent.mkdir(parents=True, exist_ok=True)
    meta.write_text(json.dumps(metadata, indent=2)+'\n')
    return obj, metadata

def aim(obj, target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()

def render(obj, output, resolution=480, samples=64, direction=(6,-8,5)):
    scene = bpy.context.scene
    bounds = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    lo = Vector([min(v[i] for v in bounds) for i in range(3)])
    hi = Vector([max(v[i] for v in bounds) for i in range(3)])
    center = (lo+hi)/2
    extent = max(hi-lo)
    cam_data = bpy.data.cameras.new('Review Camera')
    cam = bpy.data.objects.new('Review Camera', cam_data)
    scene.collection.objects.link(cam)
    cam.location = center + Vector(direction).normalized()*extent*4
    aim(cam, center)
    cam_data.type = 'ORTHO'
    cam_data.lens = 50
    bpy.context.view_layer.update()
    view = cam.matrix_world.inverted()
    projected = [view @ p for p in bounds]
    cam_data.ortho_scale = max(max(p[i] for p in projected)-min(p[i] for p in projected)
                              for i in (0,1))*1.25
    cam_data.clip_end = max(200,extent*30)
    scene.camera = cam
    bpy.ops.mesh.primitive_plane_add(size=extent*200, location=(0,0,-.012))
    floor = bpy.context.object
    floor.name = 'Review ground (not exported)'
    floor.data.materials.append(material('#E1E7DF'))
    world = bpy.data.worlds.new('Review studio')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (.62,.72,.84,1)
    world.node_tree.nodes['Background'].inputs[1].default_value = .3
    scene.world = world
    for name, pos, energy, color, size in [
        ('Warm key',(-3,-4,7),200,(1,.87,.70),5),
        ('Cool fill',(5,-1,4),100,(.72,.84,1),5),
        ('Rim',(-1,5,6),180,(1,.95,.85),4)]:
        data = bpy.data.lights.new(name,'AREA')
        light = bpy.data.objects.new(name,data)
        scene.collection.objects.link(light)
        light.location = center+Vector(pos)*extent*.55
        data.energy, data.color, data.shape, data.size = energy*extent**2, color, 'DISK', size*extent*.5
        aim(light, center)
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    # Some official Linux CPU builds omit OpenImageDenoise. A fixed sample
    # budget keeps regeneration portable instead of requiring that extension.
    scene.cycles.use_denoising = False
    scene.render.resolution_x = scene.render.resolution_y = resolution
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 90
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    output.parent.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(output)
    bpy.ops.render.render(write_still=True)

def editable_family(family, records):
    clean()
    for i, record in enumerate(records):
        collection = bpy.data.collections.new(record['id'])
        bpy.context.scene.collection.children.link(collection)
        before = set(bpy.data.objects)
        record['build']()
        objects = [o for o in bpy.data.objects if o not in before and o.type=='MESH']
        normalize(objects)
        for obj in objects:
            for old in list(obj.users_collection):
                old.objects.unlink(obj)
            collection.objects.link(obj)
            obj.location += Vector(((i%5)*7,(i//5)*7,0))
        collection['description'] = record['description']
        collection['asset_id'] = record['id']
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.scene['library'] = 'Billy Isle Reserve / Volume 01'
    bpy.context.scene['instructions'] = 'Each collection is one model. Source uses metres, Z-up/front -Y. Grid spacing 7m. Rebuild script exports base-centred glTF Y-up/front +Z.'
    path = ROOT/'editable'/f'{family}.blend'
    path.parent.mkdir(parents=True,exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)

def main():
    opt = args()
    for module in ([opt.module] if opt.module else MODULES):
        importlib.import_module(module)
    wanted = set(opt.only.split(',')) if opt.only else None
    records = [r for r in REGISTRY.values() if (not opt.family or r['family']==opt.family)
               and (not wanted or r['id'] in wanted)]
    if not records or (wanted and wanted != {r['id'] for r in records}):
        raise ValueError('Requested asset IDs/family not found')
    for record in records:
        clean()
        if opt.render_only:
            path = ROOT/'models'/record['family']/(record['id']+'.glb')
            bpy.ops.import_scene.gltf(filepath=str(path))
            meshes = [o for o in bpy.context.scene.objects if o.type=='MESH']
            obj = meshes[0]
        else:
            record['build']()
            obj, metadata = export_model(record)
            print('RESERVE_EXPORT',record['id'],metadata['triangles'],metadata['bytes'],flush=True)
        if opt.render or opt.render_only:
            render(obj, ROOT/'previews'/record['family']/(record['id']+'.jpg'),opt.resolution,opt.samples)
    if opt.blend:
        for family in sorted({r['family'] for r in records}):
            editable_family(family,[r for r in REGISTRY.values() if r['family']==family])
    (ROOT/'palette.json').write_text(json.dumps(PALETTE,indent=2)+'\n')
    print(f'RESERVE_COMPLETE {len(records)} assets',flush=True)

if __name__=='__main__':
    main()
