"""Independent, standard-library GLB inspection. No Blender/Node dependency.

Checks the files a consumer receives, not just the generating code. Run from
any directory: python3 asset-library/billy-isle-reserve/source/validate.py
"""
import argparse
import ast
from collections import Counter
import hashlib
import json
import math
from pathlib import Path
import struct
import sys

ROOT = Path(__file__).resolve().parent.parent
FORMATS = {5120:('b',1),5121:('B',1),5122:('h',2),5123:('H',2),5125:('I',4),5126:('f',4)}
WIDTH = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}

def read_glb(path):
    raw = path.read_bytes()
    if len(raw)<20:
        raise ValueError('Truncated GLB')
    magic, version, length = struct.unpack_from('<4sII',raw)
    assert magic==b'glTF' and version==2 and length==len(raw), 'Invalid GLB header'
    chunks = {}
    offset = 12
    while offset<len(raw):
        n, kind = struct.unpack_from('<II',raw,offset)
        assert n%4==0 and offset+8+n<=len(raw), 'Unaligned/truncated GLB chunk'
        chunks[kind] = raw[offset+8:offset+8+n]
        offset += 8+n
    assert offset==len(raw), 'Invalid trailing bytes'
    doc = json.loads(chunks[0x4e4f534a])
    return doc,chunks.get(0x004e4942,b''),raw

def accessor(doc, binary, index):
    a=doc['accessors'][index]
    assert 'sparse' not in a, 'Unexpected sparse accessor'
    view=doc['bufferViews'][a['bufferView']]
    assert view['buffer']==0, 'Unexpected external buffer'
    fmt, size = FORMATS[a['componentType']]
    width=WIDTH[a['type']]
    step=view.get('byteStride',size*width)
    start=view.get('byteOffset',0)+a.get('byteOffset',0)
    end=start+(a['count']-1)*step+size*width
    assert end<=len(binary) and end<=view.get('byteOffset',0)+view['byteLength'], 'Accessor overrun'
    values=[struct.unpack_from('<'+fmt*width,binary,start+i*step) for i in range(a['count'])]
    assert all(math.isfinite(n) for row in values for n in row), 'Nonfinite vertex data'
    return values

def inspect(path):
    doc,binary,raw=read_glb(path)
    assert doc['asset']['version']=='2.0'
    assert len(doc.get('buffers',[]))==1 and 'uri' not in doc['buffers'][0], 'External buffer'
    assert not doc.get('images') and not doc.get('textures'), 'Unexpected texture dependency'
    assert not doc.get('animations') and not doc.get('skins'), 'Unexpected animation/rig'
    assert len(doc.get('meshes',[]))==1, 'Expected one consolidated mesh'
    assert not doc.get('extensionsRequired'), 'Unexpected mandatory extension'
    for mat in doc.get('materials',[]):
        assert mat.get('alphaMode','OPAQUE')=='OPAQUE', 'Transparent material needs review'
        assert not mat.get('doubleSided',False), 'Double-sided material hides winding errors'
    points=[]
    triangles=[]
    normals=[]
    triangle_count=0
    degenerate=0
    for m in doc['meshes']:
        for p in m['primitives']:
            assert p.get('mode',4)==4, 'Nontriangle primitive'
            pos=accessor(doc,binary,p['attributes']['POSITION'])
            normal=accessor(doc,binary,p['attributes']['NORMAL'])
            indices=[x[0] for x in accessor(doc,binary,p['indices'])]
            assert len(indices)%3==0 and max(indices)<len(pos), 'Invalid indices'
            assert len(pos)==len(normal), 'Normal count mismatch'
            assert all(abs(sum(n*n for n in v)-1)<.025 for v in normal), 'Invalid normal length'
            points.extend(pos)
            normals.extend(normal)
            for i in range(0,len(indices),3):
                a,b,c=[pos[j] for j in indices[i:i+3]]
                u=[b[j]-a[j] for j in range(3)]
                v=[c[j]-a[j] for j in range(3)]
                cross=(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])
                if sum(n*n for n in cross)<1e-18:
                    degenerate+=1
                triangles.append((a,b,c))
                triangle_count+=1
    assert points and triangle_count>0
    lo=[min(v[i] for v in points) for i in range(3)]
    hi=[max(v[i] for v in points) for i in range(3)]
    assert abs(lo[1])<.002, f'Base pivot is not on Y=0: {lo[1]}'
    assert abs(lo[0]+hi[0])<.004 and abs(lo[2]+hi[2])<.004, 'Off-center X/Z pivot'
    assert max(hi[i]-lo[i] for i in range(3))<20, 'Implausible metre scale'
    # Positional edge incidence is diagnostic only: assembled intersecting
    # closed solids can legitimately share an edge. It is not collider QA.
    edge_counts=Counter()
    shape=[]
    for tri in triangles:
        t=[tuple(round(v,5) for v in p) for p in tri]
        shape.append(tuple(sorted(t)))
        for i in range(3):
            edge_counts[tuple(sorted((t[i],t[(i+1)%3])))] += 1
    shape_hash=hashlib.sha256(repr(sorted(shape)).encode()).hexdigest()
    return dict(triangles=triangle_count,vertices=len(points),materials=len(doc.get('materials',[])),
        primitives=sum(len(m['primitives']) for m in doc['meshes']),bytes=len(raw),
        dimensions_m=[round(hi[i]-lo[i],4) for i in range(3)],
        degenerates=degenerate,boundary_edges=sum(n==1 for n in edge_counts.values()),
        shared_edges=sum(n>2 for n in edge_counts.values()),
        sha256=hashlib.sha256(raw).hexdigest(),geometry_sha256=shape_hash)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write',action='store_true',help='Write inventory and QA report')
    opt=parser.parse_args()
    errors=[]
    warnings=[]
    results=[]
    seen={}
    expected={}
    for module in ('farm_town','coast_fair','works_wilds'):
        tree=ast.parse((ROOT/'source'/f'{module}.py').read_text())
        for node in ast.walk(tree):
            if not isinstance(node,ast.FunctionDef):
                continue
            for d in node.decorator_list:
                if not (isinstance(d,ast.Call) and isinstance(d.func,ast.Name) and d.func.id=='asset'):
                    continue
                id=ast.literal_eval(d.args[0])
                family=next((ast.literal_eval(k.value) for k in d.keywords if k.arg=='family'),
                            ast.literal_eval(d.args[2]) if len(d.args)>2 else None)
                if id in expected:
                    errors.append(f'Duplicate registered ID: {id}')
                expected[id]=family
    files=sorted((ROOT/'models').glob('*/*.glb'))
    actual_ids={f.stem for f in files}
    errors.extend(f'Missing registered export: {id}' for id in sorted(expected.keys()-actual_ids))
    errors.extend(f'Unregistered stale export: {id}' for id in sorted(actual_ids-expected.keys()))
    for family in sorted(set(expected.values())):
        native=ROOT/'editable'/f'{family}.blend'
        if not native.is_file() or native.stat().st_size<1000:
            errors.append(f'Missing/empty editable family scene: {family}')
    for path in files:
        asset_id=path.stem
        try:
            actual=inspect(path)
            meta=json.loads((ROOT/'metadata'/f'{asset_id}.json').read_text())
            assert meta['id']==asset_id and meta['path']==path.relative_to(ROOT).as_posix()
            assert meta['family']==expected[asset_id]==path.parent.name, 'Wrong family'
            for field in ('triangles','vertices','materials','primitives','bytes','dimensions_m'):
                assert meta[field]==actual[field], f'Metadata {field} differs: {meta[field]} vs {actual[field]}'
            assert actual['degenerates']==0, f'{actual["degenerates"]} zero-area triangles'
            assert actual['triangles']<=12000, 'Exceeds 12k hard ceiling'
            assert actual['materials']<=12, 'Exceeds 12 material ceiling'
            assert (ROOT/meta['thumbnail']).is_file(), 'Missing preview'
            assert (ROOT/meta['source']).is_file(), 'Missing editable source'
            if actual['geometry_sha256'] in seen:
                raise ValueError('Duplicate geometry with '+seen[actual['geometry_sha256']])
            seen[actual['geometry_sha256']]=asset_id
            if actual['triangles']>5000:
                warnings.append(f'{asset_id}: {actual["triangles"]} triangles; profile as a hero prop')
            if actual['boundary_edges']:
                warnings.append(f'{asset_id}: {actual["boundary_edges"]} positional boundary edges; review mesh openings')
            meta.update(sha256=actual['sha256'])
            results.append((meta,actual))
        except Exception as exc:
            errors.append(f'{asset_id}: {exc}')
    if not files:
        errors.append('No exported models found')
    report=dict(schema_version=1,registered_assets=len(expected),assets_checked=len(files),assets_passed=len(results),
        errors=errors,warnings=warnings,
        totals={'triangles':sum(a['triangles'] for _,a in results),
                'model_bytes':sum(a['bytes'] for _,a in results)},
        checks=['Complete declared registry with no missing or stale IDs','Editable family scenes present',
                'GLB 2.0 structure and buffer ranges','finite positions and unit normals',
                'valid triangle indices and no zero-area triangles','base-centred metre-scale Y-up frame',
                'embedded material-only models without remote dependencies','opaque single-sided materials',
                'unique geometry, not just different file bytes','inventory matches delivered exports',
                'source and rendered preview exist','12k triangle / 12 material hard ceilings'],
        limitations=['These are static visual meshes; no rig, animation, LODs or physics colliders are supplied.',
                    'Surface intersections in assembled props are intentional; these are not watertight collision hulls.',
                    'No gameplay performance or interaction acceptance is implied by these checks.'],
        assets=[dict(id=m['id'],**a) for m,a in results])
    if opt.write:
        (ROOT/'review'/'technical-report.json').write_text(json.dumps(report,indent=2)+'\n')
        if not errors:
            inventory={'schema_version':1,'title':'Billy Isle Reserve','volume':'01',
                       'status':'staged-only','asset_count':len(results),
                       'coordinate_system':{'unit':'metre','up':'+Y','front':'+Z','pivot':'base-center'},
                       'assets':[m for m,_ in results]}
            (ROOT/'manifest.json').write_text(json.dumps(inventory,indent=2)+'\n')
            lines=['# Billy Isle Reserve — mesh index','',
                   'Dimensions are width × height × depth in metres. Titles link to GLB files.',
                   'See the [collection guide](README.md) for the interactive catalogue.','']
            for family in sorted(set(expected.values())):
                lines += [f'## {family.title()}','',
                          f'[Contact sheet](review/{family}.jpg) · [Editable scene](editable/{family}.blend)','',
                          '| Design | Triangles | Materials | Dimensions (m) | Preview |',
                          '|---|---:|---:|---|---|']
                for meta,_ in results:
                    if meta['family']!=family: continue
                    dims=' × '.join(f'{n:.2f}' for n in meta['dimensions_m'])
                    lines.append(f'| [{meta["name"]}]({meta["path"]}) | {meta["triangles"]:,} | {meta["materials"]} | {dims} | [Render]({meta["thumbnail"]}) |')
                lines.append('')
            (ROOT/'INDEX.md').write_text('\n'.join(lines).rstrip()+'\n')
    print(json.dumps({k:v for k,v in report.items() if k!='assets'},indent=2))
    return bool(errors)

if __name__=='__main__':
    sys.exit(main())
