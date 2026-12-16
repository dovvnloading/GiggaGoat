import * as T from 'three';
import { kit, loft, bowParts, mix, starGeometry, type Kit } from '../world/winterlight-visuals';
import { SNOW_PALS, isExtraordinary, type SnowPal } from '../gameplay/snow-pals';
import { band, bellGeometry } from './wonder-models';

const milk = 0xfff6df, ink = 0x231837, gold = 0xffbc34, berry = 0xc42143;
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const sides = [-1, 1] as const;

// Curved plumes have a fat root and taper to a swept tip. Rotate the entire
// feather fan around the shoulder, keeping the outer edge free to fold.
function plume(k: Kit, points: T.Vector3[], width: number, color: number, tip: number, glow = 0) {
  const curve = new T.CatmullRomCurve3(points);
  k.tube(curve.getPoints(16), t => .002 + width * Math.pow(Math.sin(Math.PI * t), .68) * (1.28 - .63 * t),
    (_, i) => mix(color, tip, (i / 160) ** 2), 10, glow);
}

function wings(id: SnowPal, side: number, color: number) {
  const k = kit(), s = side;
  if (id === 'aurora') {
    const ribs = [v(.09, .06, 0), v(.35, .45, -.1), v(.75, .65, -.18), v(.68, .23, -.22), v(.56, -.045, -.24), v(.32, -.19, -.21), v(.09, -.17, -.1)];
    const p: number[] = [], index: number[] = [];
    for (let i = 1; i < ribs.length - 1; i++) {
      const a = ribs[i]!, b = ribs[i + 1]!, start = p.length / 3;
      for (let j = 0; j <= 10; j++) {
        const t = j / 10, edge = a.clone().lerp(b, t);
        edge.lerp(ribs[0]!, Math.sin(Math.PI * t) * (i === 1 ? .05 : .16));
        for (let u = 0; u <= 4; u++) {
          const q = ribs[0]!.clone().lerp(edge, u / 4);
          p.push(s * q.x, q.y, q.z + .048 * Math.sin(t * Math.PI) * Math.sin(Math.PI * u / 4));
          if (j && u) {
            const n = start + j * 5 + u;
            index.push(n - 6, n - 1, n, n, n - 5, n - 6, n, n - 1, n - 6, n - 6, n - 5, n);
          }
        }
      }
    }
    const skin = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(p, 3));
    skin.setIndex(index);
    k.paint(skin.toNonIndexed(), q => mix(0x6736c4, 0x68ffea, Math.abs(q.x) * 1.23), .42);
    skin.dispose();
    k.tube([v(0, 0, 0), ...ribs.slice(0, 3).map(q => v(q.x * s, q.y, q.z))], t => .059 - t * .037, 0x193878, 9);
    for (const q of ribs.slice(2)) k.tube([v(.09 * s, .06, 0), v(q.x * s, q.y, q.z)],
      t => .025 - .014 * t, 0x96fffc, 7, .6);
    k.add(starGeometry(.078, .02), milk, s * .745, .649, -.171, .86);
  } else if (id === 'sol') {
    for (let j = 0; j < 7; j++) {
      const a = 1.02 - j * .235, r = .9 - j * .065;
      plume(k, [v(0, 0, 0), v(.27 * s, .14 - j * .039, -.08),
        v(s * (.14 + r * Math.cos(a)), r * Math.sin(a), -.22)], .079, 0xe03e28, gold, .36);
    }
    for (let j = 0; j < 5; j++) plume(k, [v(0, 0, .027), v(s * .19, .13 - j * .055, .036),
      v(s * (.42 - .012 * j), .31 - j * .096, -.029)], .067, gold, milk, .57);
  } else {
    const bird = ['puff', 'pip', 'holly'].includes(id);
    const length = id === 'pip' ? .36 : bird ? .29 : .208;
    plume(k, [v(-.023 * s, .025, 0), v(.104 * s, -.097, .06), v(.153 * s, -length, .122)],
      .093, color, bird ? 0x32456b : milk);
    if (!bird) {
      k.oval(.147*s,-.183,.103,.134,.145,.142,id === 'jingle' ? 0x432539 : milk,0,true);
      if (id !== 'jingle' && id !== 'fir') {
        k.oval(.147*s,-.193,.17,.065,.052,.019,0xe88e8e);
        for (const j of [-1,0,1]) k.oval(.147*s+.031*j,-.153+.009*Math.abs(j),.166,.02,.021,.012,0xe88e8e);
      }
    }
    if (bird && id !== 'pip') for (let j = 0; j < 3; j++)
      plume(k, [v(.058 * s, -.035, .067), v(.115 * s, -.136, .11 - j * .073),
        v((.128 + j * .024) * s, -.252 + j * .03, .19 - j * .123)], .052, color, 0xd5edff);
  }
  return k.merged(id + '-wing');
}

function body(id: SnowPal) {
  const k = kit(), accent = SNOW_PALS[id].color, rare = isExtraordinary(id);
  const fur = { puff: 0xb1c8db, holly: 0x834732, pip: 0x182750, cocoa: 0xfff0dd, nib: 0xc86b30,
    jingle: 0xab6039, peppermint: 0xd42746, fir: 0x25765c, aurora: 0x2265be, sol: 0xf15b21 }[id];
  const bird = ['puff','holly','pip','sol'].includes(id);
  const belly = id === 'holly' ? 0xe63929 : rare ? accent : milk;
  loft(k, [[.076, .022, .026], [.103, .152, .15], [.195, .217, .211], [.301, .21, .207],
    [.399, .166, .16], [.474, .111, .111]], q => mix(fur, ink, .32 * (1 - q.y * 2)), 24);
  k.oval(0, .247, .116, .343, .314, .231, belly, 0, true);
  const ell = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, angle = 0) =>
    k.add(new T.SphereGeometry(.5, 22, 15).scale(w,h,d).rotateZ(angle), c, x,y,z);
  ell(0, .605, 0, .591, .518, .497, id === 'fir' ? 0xffc088 : fur);
  for (const s of sides) {
    ell(s * .11, .091, .067, .16, .127, .233, bird ? gold : id === 'jingle' ? 0x432539 : fur, s * .14);
    if (id === 'pip') {
      k.tube([v(s * .111, .026, -.046), v(s * .111, .015, .171), v(s * .111, .032, .207),
        v(s * .111, .073, .224)], .017, 0xcce6ff, 7);
      ell(s * .11, .063, .094, .169, .094, .218, berry);
    }
    if (bird || id === 'peppermint' || id === 'aurora')
      ell(.108 * s, .574, .171, .294, .287, .142, id === 'holly' ? 0xff7c47 : milk, -.18 * s);
    if (id === 'nib') {
      ell(s * .211, .798, -.026, .212, .206, .121, fur);
      ell(s * .215, .801, .028, .133, .137, .042, 0xffc391);
      ell(s * .217, .807, .046, .091, .093, .023, 0x984026);
    }
    if (id === 'cocoa') {
      const tilt = s > 0 ? -.71 : .228;
      ell(.187 * s, .921, -.02, .166, .512, .148, milk, tilt);
      ell(.187 * s, .921, .039, .093, .402, .056, 0xf599a3, tilt);
    }
    if (id === 'peppermint' || id === 'jingle' || id === 'puff' || id === 'aurora') {
      const tip = id === 'jingle' ? .412 : .298, h = id === 'jingle' ? .818 : id === 'puff' ? .891 : .981;
      plume(k, [v(.126*s,.663,.01),v(.224*s,.764,0),v(s*tip,h,-.021)], .108, fur, ink);
      if (id !== 'puff') plume(k, [v(.152*s,.709,.083),v(.225*s,.772,.082),v(s*(tip-.027),h-.056,.038)], .052, 0xff938e, milk);
    }
    if (id === 'jingle' || id === 'aurora') {
      const antler = id === 'jingle' ? 0x77371f : 0x94faff;
      k.tube([v(.115*s,.784,-.065),v(.19*s,.934,-.078),v(.283*s,.999,-.07),v(.318*s,1.127,-.064)],
        t => .047 - .041*t, antler, 9, rare ? .49 : 0);
      k.tube([v(.208*s,.948,-.072),v(.19*s,1.061,-.069),v(.21*s,1.124,-.07)], t => .033-.028*t, antler, 8);
      if (id === 'jingle') k.oval(.298*s,1.034,-.048,.075,.082,.082,s>0?berry:gold);
    }
    const eye = id === 'puff' ? .131 : .108;
    if (id === 'puff') ell(s * eye, .608, .235, .188, .195, .066, gold);
    ell(s * eye, .608, .243, .115, .141, .068, ink);
    ell(s * eye, .588, .269, .078, .076, .02, rare ? 0x2e9fbd : 0x80424a);
    ell(s * eye - .016, .635, .274, .046, .048, .017, 0xffffff);
    ell(s * eye + .024, .586, .279, .019, .018, .008, 0xfffaff);
    ell(s * .181, .525, .231, .072, .04, .024, 0xf57b82);
  }
  if (bird) k.add(new T.ConeGeometry(.061, .131, 6).rotateX(1.32), gold, 0,.548,.274);
  else {
    if (id !== 'fir') for (const s of sides) ell(.046*s,.516,.225,.142,.126,.122,milk);
    ell(0,.554,.288,id === 'jingle' ? .115 : .073,id === 'jingle' ? .103 : .05,.066,
      id === 'jingle' ? 0xef2445 : id === 'fir' || id === 'cocoa' ? 0xef838a : ink);
    k.tube([v(-.043,.499,.285),v(-.02,.485,.284),v(0,.482,.284),v(.02,.485,.284),v(.043,.499,.285)],.0065,ink,6);
  }
  if (id === 'pip' || id === 'holly' || id === 'fir') {
    const hat = id === 'fir' ? 0x1b7953 : berry;
    loft(k, [[.762,.265,.236],[.841,.243,.211],[.953,.163,.166,.046],[1.023,.11,.119,.151],
      [1.036,.069,.077,.252],[.976,.035,.039,.346],[.914,.009,.011,.364]], p => mix(hat, gold, (p.y-.76)*.51),24);
    band(k,.774,.24,.048,milk);
    ell(.365,.912,0,.147,.146,.147,milk);
    if (id === 'fir') {
      k.add(starGeometry(.082,.019),gold,.048,.907,.19,.51);
      for (const s of sides) plume(k,[v(.196*s,.599,0),v(.292*s,.614,0),v(.395*s,.715,0)],.067,0xffac7b,0xffebaf);
    }
  }
  if (id === 'sol') for (const j of [-1,0,1])
    plume(k,[v(0,.769,0),v(.088*j,.926,-.045),v(.149*j,1.103-.087*Math.abs(j),-.133)],.062,berry,gold,.68);
  if (rare) {
    k.add(starGeometry(.092,.027),gold,0,.767,.208,1);
    k.add(new T.TorusGeometry(.33,.014,8,42).rotateX(1.81),accent,0,1.244,0,.93);
    for (const s of sides) k.add(starGeometry(.043,.01),milk,s*.33,1.244,0,.82);
    k.add(starGeometry(.071,.019), milk, 0,1.17,.318,.74);
  }
  const scarf = id === 'pip' || id === 'puff' || id === 'jingle' ? berry : accent;
  band(k,.388,.185,.048,scarf); band(k,.355,.187,.018,gold);
  if (id === 'jingle') k.adopt(bellGeometry(gold,.19).translate(0,.35,.234));
  else if (id === 'nib' || id === 'cocoa') bowParts(k,0,.371,.246,.195,id === 'nib' ? berry : accent);
  else k.add(starGeometry(.062,.021),gold,0,.348,.237,.38);
  if (id === 'nib') for (const j of [0,1]) ell(0,.237-.072*j,.228,.048,.049,.026,j?berry:0x19a885);
  if (id === 'peppermint') {
    for (let j=0;j<3;j++) band(k,.36+.026*j,.218,.015,j===1?milk:berry);
    plume(k,[v(0,.17,-.138),v(-.296,.267,-.245),v(-.397,.507,-.165),v(-.344,.673,-.136)],.132,berry,milk);
  }
  if (id === 'cocoa') ell(0,.211,-.224,.2,.2,.2,milk);
  if (rare) for (let i=-2;i<=2;i++) {
    plume(k,[v(0,.166,-.148),v(i*.094,.142,-.483),v(i*.18,.276,-.788),v(i*.235,.565,-1.144+.126*Math.abs(i))],
      .07,fur,i%2===0?accent:milk,.58);
  }
  return k.merged(id);
}

export function snowPalModel(id: SnowPal, material: T.Material) {
  const root = new T.Group(), trunk = new T.Mesh(body(id), material);
  root.name = 'snow-pal-' + id;
  root.add(trunk);
  const arms = sides.map(s => {
    const arm = new T.Mesh(wings(id, s, id === 'holly' ? 0x643726 : id === 'pip' ? 0x182750 :
      id === 'nib' || id === 'jingle' ? 0xb26236 : id === 'peppermint' ? berry : id === 'fir' ? 0x25825e : milk), material);
    arm.position.set(.161*s,.325,0); root.add(arm);
    return arm;
  });
  return { root, flap(phase: number) {
    for (const [i, arm] of arms.entries()) arm.rotation.z = sides[i]! * (isExtraordinary(id) ?
      .42 * Math.sin(phase) : .32 + .28 * Math.sin(phase + (id === 'pip' ? i * Math.PI : 0)));
  } };
}
