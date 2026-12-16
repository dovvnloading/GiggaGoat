"""Bake matching texture boundaries on the final rig. No changes to the UVs or skeleton."""
import io
import json
from pathlib import Path
import sys
import struct
import numpy as np
from PIL import Image
from scipy.sparse import csr_matrix
from scipy.ndimage import distance_transform_edt

stream = sys.stdin.buffer
def read():
    return stream.read(struct.unpack('<I',stream.read(4))[0])

check = sys.argv[1:] == ['--check']
if check:
    raw = (Path(__file__).resolve().parents[1]/'public/assets/characters/roman/roman.glb').read_bytes()
    offset = 20 + struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:offset])
    def view(index):
        buf = doc['bufferViews'][index]
        start = offset + 8 + buf.get('byteOffset', 0)
        return raw[start:start + buf['byteLength']]
    def accessor(index, dtype, width):
        attr = doc['accessors'][index]
        return np.frombuffer(view(attr['bufferView']), dtype, count=attr['count']*width,
                             offset=attr.get('byteOffset', 0)).reshape(-1,width)
    mesh = doc['meshes'][0]['primitives'][0]
    pos = accessor(mesh['attributes']['POSITION'], '<f4', 3)
    uv = accessor(mesh['attributes']['TEXCOORD_0'], '<f4', 2)
    tri = accessor(mesh['indices'], '<u4', 1).reshape(-1,3)
else:
    pos = np.frombuffer(read(),'<f4').reshape(-1,3)
    uv = np.frombuffer(read(),'<f4').reshape(-1,2)
    tri = np.frombuffer(read(),'<u4').reshape(-1,3)
N = 2048
# Pair opposing half edges by position. Only chart splits have distinct UV indices.
_, ids = np.unique(pos,axis=0,return_inverse=True)
pairs = tri[:,[[0,1],[1,2],[2,0]]].reshape(-1,2)
verts = ids.ravel()[pairs]
flip = verts[:,0]>verts[:,1]
pairs[flip] = pairs[flip,::-1]
edge = np.sort(verts,axis=1)
order = np.lexsort(edge.T)
assert np.array_equal(edge[order[::2]],edge[order[1::2]])
pairs = pairs[order].reshape(-1,2,2)
pairs = pairs[(pairs[:,0]!=pairs[:,1]).any(1)]
ends = uv[pairs]*N
length = np.linalg.norm(ends[:,:,0]-ends[:,:,1],axis=2).max(1)
counts = np.maximum(1,np.ceil(length*1.5).astype(int))
t = ((np.arange(counts.sum())-np.repeat(counts.cumsum()-counts,counts))/counts.repeat(counts)).astype('f')[:,None,None]
coords = np.repeat(ends[:,:,0],counts,axis=0)*(1-t)+np.repeat(ends[:,:,1],counts,axis=0)*t

if check:
    from scipy.ndimage import map_coordinates
    # Test the compressed, shipped atlas at every chart boundary in linear light.
    material = doc['materials'][mesh.get('material',0)]['pbrMetallicRoughness']
    image = doc['textures'][material['baseColorTexture']['index']]['source']
    rgb = Image.open(io.BytesIO(view(doc['images'][image]['bufferView']))).convert('RGB')
    assert rgb.size == (N,N)
    src = (np.asarray(rgb, dtype='f') / 255)**2.2
    print(len(pairs), 'split edges,', len(coords), 'sample pairs per level')
    worst = 0
    for scale in (1,2):
        size = N//scale
        pixels = src if scale == 1 else src.reshape(size,scale,size,scale,3).mean((1,3))
        points = (coords[:,:,::-1]/scale-.5).transpose(2,0,1)
        colors = np.stack([map_coordinates(ch, points, order=1, mode='nearest')
                           for ch in pixels.transpose(2,0,1)],axis=2)**(1/2.2)*255
        delta = np.abs(colors[:,0]-colors[:,1]).max(1)
        print(size, 'RGB difference p50/p90/p95/p99/max',np.round(np.percentile(delta,[50,90,95,99,100]),1))
        worst = max(worst, np.percentile(delta,95))
    if worst > 10:
        sys.exit('Roman atlas seam regression')
    sys.exit(0)

# Match the bilinear samples at both sides, including the first box-filtered mip.
# Solve only for texels addressed by a seam. Interior details stay intact.
def stencil(scale):
    q = coords/scale-.5
    base = np.floor(q).astype('i')
    f = q-base
    xs,ys = [],[]
    for x,y in [(0,0),(0,1),(1,0),(1,1)]:
        w = (f[:,:,0] if x else 1-f[:,:,0])*(f[:,:,1] if y else 1-f[:,:,1])
        w[:,1] *= -1
        for i in range(scale):
            for j in range(scale):
                col = np.clip((base[:,:,0]+x)*scale+i,0,N-1)
                row = np.clip((base[:,:,1]+y)*scale+j,0,N-1)
                xs.append(row*N+col)
                ys.append(w/scale**2)
    return np.concatenate(xs,1), np.concatenate(ys,1).astype('f')

a,b = stencil(1)
c,d = stencil(2)
support, inverse = np.unique(np.concatenate([a.ravel(),c.ravel()]),return_inverse=True)
weights = np.concatenate([b.ravel(),d.ravel()*1.15])
off = np.r_[0,np.cumsum(np.repeat([a.shape[1],c.shape[1]],len(a)))]
M = csr_matrix((weights,inverse,off),shape=(2*len(a),len(support)))
M.sum_duplicates()
# Precondition simultaneous row projections by absolute filter coverage.
transpose = M.T.tocsr()
gain = (.9/np.maximum(.1,np.asarray(abs(transpose).sum(1)))).astype('f')
for index in range(3):
    src = Image.open(io.BytesIO(read())).convert('RGB')
    src = src.resize((N,N),Image.Resampling.LANCZOS)
    pixels = np.array(src).reshape(-1,3)
    if index == 2:
        # Tangent bases rotate across charts. Fade to the shared geometric
        # normal within the filtering footprint, never average unrelated axes.
        mask = np.ones(N*N,dtype=bool)
        mask[a.ravel()] = False
        dist = distance_transform_edt(mask.reshape(N,N)).ravel()[support]
        k = np.clip(dist/3,0,1)[:,None]
        pixels[support] = np.rint(pixels[support]*k+[128,128,255]*(1-k))
    else:
        gamma = 2.2 if index==0 else 1.
        original = (pixels[support].astype('f')/255)**gamma
        values = original.copy()
        for _ in range(32):
            values -= gain*(transpose@(M@values)+.013*(values-original))
            np.clip(values,0,1,out=values)
        pixels[support] = np.rint(255*values**(1/gamma))
    out=io.BytesIO()
    Image.fromarray(pixels.reshape(N,N,3)).save(out,'PNG' if index==1 else 'JPEG',quality=97,subsampling=0)
    stream_out=sys.stdout.buffer
    stream_out.write(struct.pack('<I',out.tell()))
    stream_out.write(out.getvalue())
