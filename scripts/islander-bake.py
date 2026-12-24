"""Skin weights and texture maps for scripts/build-islanders.mjs. Works from the original model's own skin layout."""
import io, json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import dijkstra

who, work = sys.argv[1:3]
def get(name, kind, width): return np.fromfile(f'{work}/{who}-{name}', kind).reshape(-1, width)
pos, nor, uv, tri = get('pos', '<f4', 3), get('normal', '<f4', 3), get('uv', '<f4', 2), get('index', '<u4', 3)
SIZE = 2048
unit = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))
def smooth(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def spread(image, mask):
    """Carry the edge colours out past the edge of each piece, so distance never mixes in a neighbour."""
    near = nd.distance_transform_edt(~mask, return_distances=False, return_indices=True); return image[near[0], near[1]]
def skin():
    """The original skin. Sailor's hair is sea-glass teal on the island, with every strand's own light and shade kept."""
    colour = np.asarray(Image.open(f'{work}/{who}-image0').convert('RGB'))
    if who not in ('sailor', 'beth'): return colour
    corner = np.clip(uv * SIZE, 0, SIZE - 1).astype(int); place = np.full((SIZE, SIZE, 3), np.nan, np.float32); place[corner[:, 1], corner[:, 0]] = pos
    near = nd.distance_transform_edt(np.isnan(place[:, :, 0]), return_distances=False, return_indices=True); place = place[near[0], near[1]]; x, y, z = place[:, :, 0], place[:, :, 1], place[:, :, 2]
    if who == 'beth':  # The original has a dark scratch down her cheek where hair met skin. Carry the skin across it.
        lum = colour @ np.array([.3, .59, .11]); box = (y > .835) & (y < .91) & (abs(x) < .056) & (z > .03); fair = (lum > 105) & (colour[:, :, 0] > colour[:, :, 2])
        fair = nd.binary_opening(fair, iterations=2); scratch = nd.binary_closing(fair, iterations=16) & ~nd.binary_erosion(fair, iterations=3) & box & (abs(x) > .02); clean = fair & ~nd.binary_dilation(scratch, iterations=2)
        fill = spread(nd.gaussian_filter(colour * clean[:, :, None].astype('f4'), (5, 5, 0)) / np.maximum(.02, nd.gaussian_filter(clean.astype('f4'), 5))[:, :, None], nd.gaussian_filter(clean.astype('f4'), 5) > .05); soft = nd.gaussian_filter(nd.binary_dilation(scratch, iterations=2).astype('f4'), 1.2)[:, :, None]
        print('beth cheek, texels cleaned:', int(scratch.sum())); return np.uint8(np.clip(colour * (1 - soft) + fill * soft, 0, 255))
    rgb = colour / 255.; top, low = rgb.max(2), rgb.min(2); chroma = np.maximum(top - low, 1e-6); red, green, blue = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    hue = np.where(top == red, ((green - blue) / chroma) % 6, np.where(top == green, (blue - red) / chroma + 2, (red - green) / chroma + 4)) * 60; rich = chroma / np.maximum(top, 1e-6)
    blonde = smooth(23, 28, hue) * (1 - smooth(52, 62, hue)) * smooth(.22, .32, rich); purple = smooth(245, 262, hue) * (1 - smooth(318, 332, hue)) * smooth(.18, .3, rich) * smooth(.12, .2, top)
    dark = smooth(8, 16, hue) * (1 - smooth(52, 62, hue)) * smooth(.3, .42, rich) * (1 - smooth(.5, .62, top)) * smooth(.045, .062, np.hypot(x, (y - .885) * .9))
    face = smooth(.02, .035, z) * (1 - smooth(.034, .044, abs(x))) * smooth(.815, .83, y) * (1 - smooth(.925, .94, y)); hair = np.maximum(np.maximum(blonde, purple), dark) * (1 - face) * smooth(.655, .69, y) * (1 - smooth(.076, .082, abs(x)) * (1 - smooth(.765, .785, y)))
    hair = np.maximum(hair, nd.uniform_filter(hair, 5) * (hair > .15)); light = rgb @ (.3, .59, .11); t = np.clip((light - .06) / .62, 0, 1)[:, :, None] ** .85
    teal = np.array([[4, 26, 30], [16, 88, 92], [60, 176, 170], [150, 236, 224]]) / 255.; k = t[:, :, 0] * 3; i = np.minimum(k.astype(int), 2); f = (k - i)[:, :, None]; new = teal[i] * (1 - f) + teal[i + 1] * f
    return np.uint8(np.clip((rgb * (1 - hair[:, :, None]) + new * hair[:, :, None]) * 255 + .5, 0, 255))
if sys.argv[3:] == ['colours']:
    paint = skin(); Image.fromarray(paint).save(f'{work}/{who}-paint.png', compress_level=1); at = np.clip(uv * SIZE, 0, SIZE - 1).astype(int); paint[at[:, 1], at[:, 0]].tofile(f'{work}/{who}-tint'); sys.exit()
P, N, U, I = get('P', '<f4', 3), get('N', '<f4', 3), get('U', '<f4', 2), get('I0', '<u4', 3)

# ---- What is hard. The originals are one fused skin, so nothing in them says where the glass stops and the cloth starts: these boxes do.
# Each item is carried whole by a single joint and never bends; the cloth round it gives way instead. (what, joint, x from, to, y from, to, z from, to)
FRONT = (.02, .2)
HARD = dict(
    matt=[('glass', 'spine', .068, .134, .539, .643, .004, .09), ('metal', 'spine', .060, .101, .471, .548, .03, .11), ('glass', 'hips', -.103, -.044, .436, .532, .055, .12), ('glass', 'hips', -.168, -.097, .422, .584, -.012, .076),
          ('pens', 'chest', -.121, -.067, .645, .750, .015, .09), ('pens', 'chest', .070, .121, .669, .788, .008, .09), ('metal', 'chest', -.052, .052, .747, .806, .035, .13), ('glass', 'chest', .010, .029, .622, .672, .05, .12), ('metal', 'chest', -.015, .013, .680, .712, .05, .12),
          ('metal', 'hips', -.006, .037, .517, .564, .04, .12), ('metal', 'spine', -.014, .020, .583, .614, .04, .12), ('metal', 'hips', -.048, -.016, .449, .474, .03, .12), ('metal', 'thighR', -.087, -.048, .377, .404, .02, .12), ('metal', 'head', -.045, .046, .935, .985, .0, .12)],
    erin=[('wood', 'hips', -.126, -.083, .505, .614, .006, .056), ('metal', 'hips', .043, .122, .508, .579, .012, .075)],
    noni=[('metal', 'hips', -.013, .027, .523, .566, *FRONT), ('metal', 'hips', -.053, -.025, .531, .562, *FRONT), ('metal', 'hips', .041, .071, .472, .532, *FRONT), ('glass', 'chest', -.012, .013, .737, .774, *FRONT), ('metal', 'chest', -.015, .015, .709, .738, *FRONT), ('metal', 'head', .038, .058, .834, .864, -.05, .06), ('metal', 'head', -.058, -.038, .834, .864, -.05, .06)],
    sailor=[('metal', 'hips', -.013, .019, .543, .590, *FRONT), ('metal', 'hips', -.047, -.023, .529, .552, *FRONT), ('metal', 'hips', .035, .059, .524, .552, *FRONT), ('metal', 'thighL', .061, .085, .462, .484, *FRONT), ('metal', 'thighL', .039, .063, .382, .404, *FRONT), ('metal', 'thighR', -.113, -.091, .370, .394, *FRONT), ('metal', 'thighL', .101, .121, .370, .394, *FRONT),
            ('glass', 'chest', -.011, .015, .711, .757, *FRONT), ('leather', 'neck', -.040, .040, .785, .838, .0, .2)],
    max=[('metal', 'chest', s * .1175 - .0185, s * .1175 + .0185, .634, .692, *FRONT) for s in (1, -1)] + [('metal', 'chest', s * .099 - .013, s * .099 + .013, .718, .748, *FRONT) for s in (1, -1)] + [('metal', 'sway_hemL', .035, .057, .460, .501, *FRONT)],
    beth=[('metal', 'chest', -.016, .016, .764, .820, *FRONT)], skyler=[('metal', 'spine', -.022, .022, .628, .646, *FRONT)])[who]
def outside(p, box): lo, hi = np.array(box[2::2]), np.array(box[3::2]); return np.linalg.norm(np.maximum(0, np.maximum(lo - p, p - hi)), axis=-1)

# ---- Skeleton. Heights are shares of standing height; the arm is measured from the model itself.
ARM = dict(skyler=(.093, .781), sailor=(.078, .778), noni=(.086, .773), matt=(.100, .775), max=(.112, .768), erin=(.083, .777), beth=(.080, .786))[who]
if who != 'max': ARM = (ARM[0] + .006, ARM[1] + .009)
LEG = dict(skyler=.055, sailor=.052, noni=.062, matt=.058, max=.078, erin=.058, beth=.045)[who]
def middle(mask): p = pos[mask]; return (p.min(0) + p.max(0)) / 2
def arm(side):
    q = pos * (side, 1, 1); hands = q[(q[:, 1] > .36) & (q[:, 1] < .6)]; tip = hands[np.argmax(hands[:, 0] - .5 * hands[:, 1])]; start = np.array([ARM[0], ARM[1], 0.]); axis = (tip - start) / np.linalg.norm(tip - start); reach = (tip - start) @ axis
    s = (q - start) @ axis; off = q - start - s[:, None] * axis; near = (np.linalg.norm(off, axis=1) < .075) & (q[:, 0] > ARM[0] + .02)
    across = q @ np.array([-axis[1], axis[0], 0]); line = []
    if across[near].mean() < across[abs(q[:, 0]) < .01].mean(): across = -across
    for share in np.linspace(.3, .97, 41):
        m = near & (abs(s - share * reach) < .006)
        if m.sum() > 8:  # Only the arm: stop at the first gap on the way in to the body.
            at = np.flatnonzero(m); at = at[np.argsort(-across[at])]; gap = np.flatnonzero(-np.diff(across[at]) > .006)
            if len(gap): m[at[gap[0] + 1:]] = False
        c = np.median(q[m], 0) if m.sum() > 8 else start + axis * share * reach; line.append((share, *((q[m].min(0) + q[m].max(0)) / 2 if m.sum() > 8 else c), np.ptp(q[m] @ np.array([-axis[1], axis[0], 0])) * np.ptp(q[m, 2]) if m.sum() > 8 else 9))
    line = np.array(line); wrists = line[(line[:, 0] > .66) & (line[:, 0] < .80)]; wrist = wrists[np.argmin(wrists[:, 4])]
    along = lambda share: np.array([np.interp(share, line[:, 0], line[:, k]) for k in (1, 2, 3)])
    elbow = along(wrist[0] * .545); shoulder = np.array([ARM[0], ARM[1], elbow[2] * .75]); palm = along(wrist[0] + (1 - wrist[0]) * .46); mid = along(wrist[0] + (1 - wrist[0]) * .73)
    hand = pos.dtype.type(0); inside = near | (np.linalg.norm(off, axis=1) < .06); front = q[inside & (s > wrist[1] * 0 + (wrist[0] + .02) * reach) & (s < (wrist[0] + .75 * (1 - wrist[0])) * reach)]
    thumb = front[np.argmax(front[:, 2])] if len(front) else palm; knuckle = (wrist[1:4] * .45 + thumb * .55)
    flip = lambda p: [float(p[0] * side), float(p[1]), float(p[2])]
    return [flip(p) for p in (shoulder, elbow, wrist[1:4], palm, mid, tip, knuckle, thumb)]
def spine(y): m = (abs(pos[:, 1] - y) < .008) & (abs(pos[:, 0]) < .03); return [0., y, float(np.median([pos[m, 2].min(), pos[m, 2].max()]) * .5)]
head_z = float((pos[pos[:, 1] > .9, 2].min() + pos[pos[:, 1] > .9, 2].max()) / 2)
rig, ends = [], {}
def bone(name, parent, at, to): rig.append(dict(name=name, at=[float(v) for v in at], parent=next((i for i, b in enumerate(rig) if b['name'] == parent), -1))); ends[name] = np.array(to, float)
bone('hips', None, [0, .48, 0], [0, .52, 0]); bone('spine', 'hips', [0, .545, 0], [0, .64, 0]); bone('chest', 'spine', [0, .645, 0], [0, .78, 0]); bone('neck', 'chest', [0, .812, head_z * .4], [0, .85, head_z * .6]); bone('head', 'neck', [0, .862, head_z * .6], [0, .97, head_z])
for side, s in (('L', 1), ('R', -1)):
    shoulder, elbow, wrist, palm, mid, tip, knuckle, thumb = arm(s)
    bone('collar' + side, 'chest', [s * .022, ARM[1] - .002, shoulder[2] * .5], shoulder); bone('arm' + side, 'collar' + side, shoulder, elbow); bone('forearm' + side, 'arm' + side, elbow, wrist); bone('hand' + side, 'forearm' + side, wrist, palm)
    bone('fingers' + side, 'hand' + side, palm, mid); bone('tips' + side, 'fingers' + side, mid, tip); bone('thumb' + side, 'hand' + side, knuckle, thumb)
    low = pos[(pos[:, 0] * s > .012) & (pos[:, 1] < .03)]; foot = (low.min(0) + low.max(0)) / 2; heel, toe = low[:, 2].min(), low[:, 2].max(); ankle = [float(foot[0] * .97), .056, float(heel + (toe - heel) * .30)]
    knee = [float((s * LEG + ankle[0]) / 2), .275, .004]; ball = [float(foot[0]), .018, float(heel + (toe - heel) * .70)]
    bone('thigh' + side, 'hips', [s * LEG, .495, 0], knee); bone('shin' + side, 'thigh' + side, knee, ankle); bone('foot' + side, 'shin' + side, ankle, ball); bone('toe' + side, 'foot' + side, ball, [ball[0], .015, float(toe)])
solid_bones = len(rig)
# Loose things hang from their own joint and swing after the body: Max's padded hem, sleeves and fur hood, and the tails of the long coats.
if who == 'max':
    bone('sway_hood', 'chest', [0, .80, -.045], [0, .87, -.10])
    for side, s in (('L', 1), ('R', -1)):
        i = next(i for i, b in enumerate(rig) if b['name'] == 'forearm' + side); elbow = np.array(rig[i]['at']); wrist = ends['forearm' + side]
        bone('sway_hem' + side, 'spine', [s * .07, .63, 0], [s * .085, .475, 0]); bone('sway_sleeve' + side, 'forearm' + side, elbow, elbow + (wrist - elbow) * .85)
if who in ('beth', 'matt'):
    for side, s in (('L', 1), ('R', -1)): bone('sway_tail' + side, 'hips', [s * .05, .53, -.02], [s * .085, .29, -.045])
names = [b['name'] for b in rig]; json.dump(rig, open(f'{work}/{who}-rig.json', 'w'))

# ---- Weights. Fill the body with small cells, let every cell belong to the bone it is nearest to *through* the body, then soften the borders.
cell = .0055; low = pos.min(0) - 3 * cell; shape = np.ceil((pos.max(0) - low) / cell).astype(int) + 4
solid = np.zeros(shape, bool); grid = lambda p: tuple(np.clip(((p - low) / cell).astype(int), 0, shape - 1).T)
solid[grid(pos)] = True; solid[grid(pos[tri].mean(1))] = True
for axis in range(3): solid |= np.stack([nd.binary_fill_holes(layer) for layer in np.moveaxis(solid, axis, 0)]).transpose(np.argsort([axis] + [a for a in range(3) if a != axis]))
label, parts = nd.label(solid, np.ones((3, 3, 3))); solid = label == np.argmax(np.bincount(label.ravel())[1:]) + 1
ids = np.full(shape, -1); ids[solid] = np.arange(solid.sum()); cells = np.argwhere(solid); centre = low + (cells + .5) * cell; count = len(cells); rows, cols, far = [], [], []
for step in [(a, b, c) for a in (-1, 0, 1) for b in (-1, 0, 1) for c in (-1, 0, 1) if (a, b, c) > (0, 0, 0)]:
    other = ids[tuple((cells + step).T)]; ok = other >= 0; rows.append(np.flatnonzero(ok)); cols.append(other[ok]); far.append(np.full(ok.sum(), np.linalg.norm(step) * cell))
rows, cols, far = map(np.concatenate, (rows, cols, far)); graph = coo_matrix((far, (rows, cols)), (count, count)).tocsr()
from scipy.spatial import cKDTree
tree = cKDTree(centre); distance = np.full((len(rig), count), 9, np.float32)
for i, b in enumerate(rig[:solid_bones]):
    line = np.linspace(b['at'], ends[b['name']], 24)
    # The trunk is as wide as it is: without this a wide coat's side would belong to the arm next to it.
    if b['name'] in ('hips', 'spine', 'chest'): line = np.concatenate([line + [x * ARM[0], 0, z] for x in ((-1.15, -.6, 0, .6, 1.15) if who == 'max' and b['name'] != 'chest' else (-.8, -.4, 0, .4, .8)) for z in ((-.05, 0, .05) if who == 'max' else (-.025, .02))]); line = line[line[:, 1] < .745]
    d, seeds = tree.query(line); seeds = np.unique(seeds[d < max(d.min() + 1e-6, .02)]); distance[i] = dijkstra(graph, directed=False, indices=seeds, min_only=True)
bias = np.zeros((len(rig), 1), np.float32)
for i, name in enumerate(names): bias[i] = .012 if name.startswith('collar') else .010 if name == 'neck' else 0
limb = [i for i, n in enumerate(names) if n.startswith(('arm', 'forearm', 'hand', 'fingers', 'tips', 'thumb'))]
# Hair and collars that lie against a shoulder are not part of the arm.
distance[np.ix_(limb, np.flatnonzero((abs(centre[:, 0]) < ARM[0] - .012) | (centre[:, 1] > ARM[1] + .035)))] = 9
owner = np.argmin(distance + bias, 0)
own = np.zeros((count, len(rig)), np.float32); own[np.arange(count), owner] = 1
y = centre[:, 1]; k = names.index
# Everything around the skull follows the head; hair and collars that rest on the shoulders stay on the body.
skull = (y > .872 - np.clip(centre[:, 2] * .8, 0, .038)) & (True if who != 'max' else np.hypot(centre[:, 0] / .056, (centre[:, 2] - head_z) / .068) < 1); own[skull] = 0; own[skull, k('head')] = 1
six = far < cell * 1.01; link = coo_matrix((np.ones(six.sum(), np.float32), (rows[six], cols[six])), (count, count)).tocsr(); link = link + link.T; total = np.asarray(link.sum(1)).ravel(); blur = diags(1 / (total + 1)) @ (link + diags(np.ones(count, np.float32)))
def soften(w, times):
    for _ in range(times): w = blur @ w
    return w
tight = soften(own, 14); loose = soften(tight, 170 if who == 'max' else 62)
hands = [k('head')] + [k(n + s) for s in 'LR' for n in ('hand', 'fingers', 'tips', 'thumb')]; feet = [k(n + s) for s in 'LR' for n in ('foot', 'toe')]; fine = np.clip((tight[:, hands + feet].sum(1)) * 1.6, 0, 1)[:, None]; field = tight * fine + loose * (1 - fine)
# Sample smoothly at the skin.
def hang(P, weight):
    """Hands part of a loose edge over to the joint that swings it."""
    x, y, z = P.T; arms = weight[:, [i for i, n in enumerate(names) if n.startswith(('arm', 'forearm', 'hand', 'fingers', 'tips', 'thumb'))]].sum(1)
    def give(name, share, side=None): share = np.clip(share * (1 if side is None else smooth(-.03, .03, x * side)), 0, 1)[:, None]; weight[:] = weight * (1 - share); weight[:, k(name)] += share[:, 0]
    if who == 'max':
        skull = np.hypot(x / .054, (z - head_z) / .066); hood = smooth(1.0, 1.25, skull) * smooth(.775, .85, y); weight[:, [k('head'), k('neck')]] *= (1 - smooth(1.0, 1.25, skull) * smooth(.84, .87, y))[:, None]
        weight[:, k('chest')] += np.maximum(0, 1 - weight.sum(1)); give('sway_hood', hood * .75 * (1 - arms))
        coat = smooth(.462, .474, y); legs = [k('thighL'), k('thighR'), k('shinL'), k('shinR')]; moved = weight[:, legs].sum(1) * coat; weight[:, legs] *= (1 - coat)[:, None]; weight[:, k('hips')] += moved
        for side, s in (('L', 1), ('R', -1)):
            give('sway_hem' + side, coat * (1 - smooth(.50, .63, y)) * .7 * (1 - arms), s)
            a, b = np.array(rig[k('forearm' + side)]['at']), ends['forearm' + side]; t = np.clip((P - a) @ (b - a) / ((b - a) @ (b - a)), -.4, 1.2); off = np.linalg.norm(P - a - t[:, None] * (b - a), axis=1)
            give('sway_sleeve' + side, weight[:, k('forearm' + side)] * smooth(-.2, .25, t) * (1 - smooth(.72, .98, t)) * smooth(.02, .05, off) * .6)
    if who in ('beth', 'matt'):
        for side, s in (('L', 1), ('R', -1)):
            t = np.clip((.495 - y) / (.495 - .275), 0, 1); leg = np.array([s * LEG, .495, 0]) + t[:, None] * (np.array(rig[k('shin' + side)]['at']) - [s * LEG, .495, 0]); off = np.hypot(P[:, 0] - leg[:, 0], P[:, 2] - leg[:, 2])
            give('sway_tail' + side, smooth(.036, .055, off) * (1 - smooth(.33, .52, y)) * smooth(.20, .24, y) * (1 - smooth(.0, .04, z)) * .7 * (1 - arms), s)
    if who in ('noni', 'sailor'):  # Cuffs and bangles stay round the forearm when the wrist turns.
        for side in 'LR':
            a, b = np.array(rig[k('forearm' + side)]['at']), ends['forearm' + side]; t = (P - a) @ (b - a) / ((b - a) @ (b - a)); cuff = (1 - smooth(1.02, 1.12, t)) * smooth(.4, .6, t); inside = [k(n + side) for n in ('hand', 'fingers', 'tips', 'thumb')]; moved = weight[:, inside].sum(1) * cuff; weight[:, inside] *= (1 - cuff)[:, None]; weight[:, k('forearm' + side)] += moved
    for box in HARD:
        away = outside(P, box); hold = (1 - smooth(.0, .014, away)) * np.where(away > 0, 1 - arms, 1); weight[:] = weight * (1 - hold)[:, None]; weight[:, k(box[1])] += hold
def bind(P, prefix):
    where = (P - low) / cell - .5; base = np.floor(where).astype(int); part = where - base; weight = np.zeros((len(P), len(rig))); got = np.zeros(len(P))
    for c in range(8):
        o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); at = ids[tuple(np.clip(base + o, 0, shape - 1).T)]; f = np.prod(np.where(o, part, 1 - part), 1) * (at >= 0); weight += field[np.maximum(at, 0)] * f[:, None]; got += f
    lost = got < 1e-4
    if lost.any(): weight[lost] = field[tree.query(P[lost])[1]]
    weight /= weight.sum(1, keepdims=True)
    hang(P, weight)
    order = np.argsort(-weight, 1)[:, :4]; four = np.take_along_axis(weight, order, 1); four /= four.sum(1, keepdims=True); whole = np.floor(four * 255 + 1e-6).astype(int); whole[:, 0] += 255 - whole.sum(1)
    order.astype('u1').tofile(f'{work}/{who}-{prefix}J'); whole.astype('u1').tofile(f'{work}/{who}-{prefix}W')
bind(P, ''); distant = {name: get(name + 'P', '<f4', 3) for name in ('far',)}
for name, points in distant.items(): bind(points, name)
print(who, 'body cells', count, 'joints', len(rig), 'arm', [round(v, 3) for v in rig[k('handL')]['at']])

# ---- Maps. Paint any per-vertex value into the skin layout, triangle by triangle.
def paint(uvs, tris, values, flat=None):
    q = uvs[tris] * SIZE - .5; lo = np.ceil(q.min(1) - 1e-3).astype(int); hi = np.floor(q.max(1) + 1e-3).astype(int); span = hi - lo + 1; ok = (span > 0).all(1); out = np.zeros((SIZE, SIZE, values.shape[1]), np.float32); face = np.full((SIZE, SIZE), -1)
    e1, e2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]; det = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]; ok &= abs(det) > 1e-9; todo = np.flatnonzero(ok); area = (span[:, 0] * span[:, 1])[todo]; order = np.argsort(-area); todo = todo[order]; area = area[order]; i = 0
    while i < len(todo):
        j = min(len(todo), i + 200000)
        while j > i + 1 and area[i:j].sum() > 6_000_000: j = i + (j - i) // 2
        t = todo[i:j]; a = area[i:j]; owner = np.repeat(np.arange(len(t)), a); n = np.arange(a.sum()) - np.repeat(a.cumsum() - a, a); w = span[t, 0][owner]; x = lo[t, 0][owner] + n % w; yy = lo[t, 1][owner] + n // w; tt = t[owner]
        px, py = x - q[tt, 0, 0], yy - q[tt, 0, 1]; b1 = (px * e2[tt, 1] - py * e2[tt, 0]) / det[tt]; b2 = (e1[tt, 0] * py - e1[tt, 1] * px) / det[tt]; m = (b1 >= -1e-4) & (b2 >= -1e-4) & (b1 + b2 <= 1.0001) & (x >= 0) & (yy >= 0) & (x < SIZE) & (yy < SIZE)
        b1, b2, tt, x, yy = b1[m], b2[m], tt[m], x[m], yy[m]; v = values[tris[tt, 0]] * (1 - b1 - b2)[:, None] + values[tris[tt, 1]] * b1[:, None] + values[tris[tt, 2]] * b2[:, None]; out[yy, x] = v; face[yy, x] = tt; i = j
    return out, face
detail, seen = paint(uv, tri, np.hstack([nor, pos])); plain, on = paint(U, I, N); both = (seen >= 0) & (on >= 0); t = on[both]; n = unit(plain[both]); truth = unit(detail[both][:, :3])
a, b = P[I[t, 1]] - P[I[t, 0]], P[I[t, 2]] - P[I[t, 0]]; ua, ub = U[I[t, 1]] - U[I[t, 0]], U[I[t, 2]] - U[I[t, 0]]
# The same frame three.js works out for itself when a mesh has no tangents.
bp, ap = np.cross(b, n), np.cross(n, a); T = bp * ua[:, :1] + ap * ub[:, :1]; B = bp * ua[:, 1:] + ap * ub[:, 1:]; scale = 1 / np.sqrt(np.maximum(np.maximum((T * T).sum(1), (B * B).sum(1)), 1e-30)); T *= scale[:, None]; B *= scale[:, None]
frame = np.stack([T, B, n], 2); good = abs(np.linalg.det(frame)) > .05; local = np.tile([0., 0., 1.], (len(n), 1)); local[good] = np.linalg.solve(frame[good], truth[good][:, :, None])[:, :, 0]
local[local[:, 2] < .15] = [0, 0, 1]; local = unit(local); local[:, 1] *= -1
shape_map = np.zeros((SIZE, SIZE, 3), np.float32); shape_map[both] = local; shape_map = spread(shape_map, both)
Image.fromarray(np.uint8(np.clip(shape_map * 127.5 + 127.5 + .5, 0, 255))).save(f'{work}/{who}-shape.out', 'JPEG', quality=91, subsampling=0, optimize=True)
colour = np.asarray(Image.open(f'{work}/{who}-paint.png')); shine = np.asarray(Image.open(f'{work}/{who}-image1').convert('RGB'))
place = detail[:, :, 3:]; shine = shine.copy(); light = colour.max(2); rich = (light - colour.min(2).astype(int)) / np.maximum(light, 1)
for box in HARD:  # Glass is smooth, metal shines where it is bright; leather and cloth in the same box keep their own finish.
    here = (seen >= 0) & (outside(place, box) == 0)
    if box[0] == 'glass': clear = here & ((light > 120) | (light > 60) & (rich > .4)); shine[clear, 1] = np.minimum(shine[clear, 1], 38); shine[clear, 2] = 0
    if box[0] == 'metal': bright = here & (light > 95) & ((rich < .2) | (who == 'matt')); shine[bright, 1] = np.minimum(shine[bright, 1], 82); shine[bright, 2] = 150
used = seen >= 0; colour = spread(colour, used); shine = spread(shine, used)
np.savez_compressed(f'{work}/{who}-place.npz', place=detail[:, :, 3:].astype('f2'), used=used)
Image.fromarray(colour).save(f'{work}/{who}-base.out', 'WEBP', quality=93, method=6)
Image.fromarray(shine).resize((1024, 1024), Image.BOX).save(f'{work}/{who}-shine.out', 'JPEG', quality=88, subsampling=0, optimize=True)
print(who, 'skin covered', round(used.mean(), 3), 'shape baked', round(both.mean(), 3), 'mean tilt', round(float(np.degrees(np.arccos(np.clip(local[:, 2], -1, 1))).mean()), 1))
# In the street and across town: every corner takes the average colour and direction of the full model round it.
del detail, plain, both, frame, T, B, truth, local, shape_map, own, tight, loose, field, distance
tint = ((np.fromfile(f'{work}/{who}-tint', 'u1').reshape(-1, 3) / 255.) ** 2.2).astype('f4')
for name, points in distant.items():
    tree = cKDTree(points); reach, near = tree.query(pos, k=3); share = (np.exp(-(reach / .0035) ** 2) + 1e-5).astype('f4'); hits = np.maximum(1e-9, np.bincount(near.ravel(), share.ravel(), len(points)))[:, None]
    total = lambda v: np.stack([np.bincount(near.ravel(), (v[:, a:a + 1] * share).ravel(), len(points)) for a in range(3)], 1)
    np.hstack([np.clip(total(tint) / hits, 0, 1), np.ones((len(points), 1))]).astype('<f4').tofile(f'{work}/{who}-{name}C'); unit(total(nor)).astype('<f4').tofile(f'{work}/{who}-{name}N')
