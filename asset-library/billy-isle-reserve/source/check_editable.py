"""Reopen all native scenes and verify complete named asset collections.

blender -b --python asset-library/billy-isle-reserve/source/check_editable.py
"""
from pathlib import Path
import json
import bpy

ROOT=Path(__file__).resolve().parent.parent
manifest=json.loads((ROOT/'manifest.json').read_text())
results=[]
for family in sorted({a['family'] for a in manifest['assets']}):
    expected={a['id'] for a in manifest['assets'] if a['family']==family}
    bpy.ops.wm.open_mainfile(filepath=str(ROOT/'editable'/f'{family}.blend'))
    actual={c['asset_id']:c for c in bpy.data.collections if c.get('asset_id')}
    assert set(actual)==expected, f'{family}: missing or extra native collections'
    assert all(any(o.type=='MESH' for o in c.objects) for c in actual.values()), 'Empty native asset'
    results.append({'family':family,'asset_collections':len(actual),
                    'editable_mesh_parts':sum(o.type=='MESH' for c in actual.values() for o in c.objects)})
report={'families_passed':len(results),'asset_collections':sum(r['asset_collections'] for r in results),
        'checks':['Native files reopened in Blender','Every manifest ID has its own nonempty collection'],
        'families':results}
(ROOT/'review'/'editable-report.json').write_text(json.dumps(report,indent=2)+'\n')
print('EDITABLE_VALIDATION',json.dumps(report),flush=True)
