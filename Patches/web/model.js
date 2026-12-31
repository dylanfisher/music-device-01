// The 3D model of the Visor, in millimeters. It only shows what the device sends it.
import * as T from '/vendor/three/three.module.js';
import { replay } from '/core/recorder.js';

const W = 16, H = 8, TAU = Math.PI * 2, PITCH = 27.36; // mm between knobs
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mod = (a, n) => ((a % n) + n) % n;
let frames, rd, scene, cam, btns = [], tiny = [], pads = [], glow = [], knobs = [], shell, ring, big, bigTx;

function rr(w,h,r){const s=new T.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s}
const slab=(w,d,h,r,b)=>{const g=new T.ExtrudeGeometry(rr(w-2*b,d-2*b,r),{depth:h-2*b,bevelSize:b,bevelThickness:b,bevelSegments:3,curveSegments:6});g.translate(0,0,b);g.rotateX(-Math.PI/2);return g};
function print(txt,x,y,z,w){const c=document.createElement('canvas');c.width=256;c.height=80;const g=c.getContext('2d');g.fillStyle='#2b2521';g.font='600 52px "Barlow Semi Condensed",sans-serif';g.textAlign='center';g.fillText(txt,128,56,250);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;const m=new T.Mesh(new T.PlaneGeometry(w,w*80/256),new T.MeshBasicMaterial({map:t,transparent:true,depthWrite:false}));m.position.set(x,y,z);m.rotation.y=Math.PI;scene.add(m);return m}
function build(stage){
  rd=new T.WebGLRenderer({antialias:true,alpha:true});rd.setPixelRatio(Math.min(2,devicePixelRatio));rd.shadowMap.enabled=true;rd.shadowMap.type=T.PCFSoftShadowMap;
  stage.append(rd.domElement);const E=rd.domElement;E.id='view';E.tabIndex=0;E.setAttribute('role','application');E.setAttribute('aria-label','3D view of the Visor synth. Arrow keys choose a pad, Space presses it.');
  scene=new T.Scene();cam=new T.PerspectiveCamera(26,1,50,4000);
  scene.add(new T.HemisphereLight(0xfff4e4,0x2c5a58,1.5));
  const sun=new T.DirectionalLight(0xfff0dc,2.1);sun.position.set(-190,330,150);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-330,right:380,top:220,bottom:-220,near:50,far:800});sun.shadow.bias=-.0006;sun.shadow.normalBias=.6;sun.shadow.radius=5;scene.add(sun);
  const floor=new T.Mesh(new T.PlaneGeometry(1400,1400),new T.ShadowMaterial({opacity:.38,color:0x031414}));floor.rotation.x=-Math.PI/2;floor.position.y=-3;floor.receiveShadow=true;scene.add(floor);
  shell=new T.MeshStandardMaterial({color:0xe9dfca,roughness:.72});
  const add=(g,m,x=0,y=0,z=0,p=scene)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;p.add(o);return o};
  add(slab(250,160,24,6,1.6),shell,0,0,46);                       // low deck
  const pr=new T.Shape();[[26.5,1.5],[26.5,23],[68.4,96.1],[109.5,96.1],[109.5,1.5]].forEach((p,i)=>i?pr.lineTo(...p):pr.moveTo(...p));
  const bar=new T.ExtrudeGeometry(pr,{depth:247,bevelSize:1.5,bevelThickness:1.5,bevelSegments:3});
  bar.applyMatrix4(new T.Matrix4().makeBasis(new T.Vector3(0,0,-1),new T.Vector3(0,1,0),new T.Vector3(1,0,0)));add(bar,shell,-123.5,0,0); // back bar
  const dark=new T.MeshStandardMaterial({color:0x22201e,roughness:.8}),hot=new T.MeshStandardMaterial({color:0xff6b4a,roughness:.5}),metal=new T.MeshStandardMaterial({color:0xb9bcc0,roughness:.35,metalness:.6});
  for(const x of[-105,105])for(const z of[111,-96])add(new T.CylinderGeometry(7,7,3,24),dark,x,-1.5,z);
  // pads
  const pg=slab(10,10,6,1.4,1);
  const gc=document.createElement('canvas');gc.width=gc.height=64;{const c=gc.getContext('2d'),g=c.createRadialGradient(32,32,8,32,32,32);g.addColorStop(0,'rgba(255,255,255,.9)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,64,64)}
  const gt=new T.CanvasTexture(gc),gg=new T.PlaneGeometry(23,23);gg.rotateX(-Math.PI/2);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const m=new T.MeshStandardMaterial({color:0xa9a294,roughness:.6}),px=-112.5+15*x,pz=-12.5+15*y;const o=add(pg,m,px,22.5,pz);o.userData={pad:[x,y]};pads.push(o);
    const q=new T.Mesh(gg,new T.MeshBasicMaterial({map:gt,transparent:true,depthWrite:false,opacity:0}));q.position.set(px,24.25,pz);scene.add(q);glow.push(q)}
  ring=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(12.4,3,12.4)),new T.LineBasicMaterial({color:0xff6b4a}));ring.visible=false;scene.add(ring);
  // the screen on the tilted face: one 1920 by 480 picture
  const face=new T.Group();face.position.set(0,24,-25);face.rotation.x=-Math.PI/6;scene.add(face);
  const glass=new T.Mesh(new T.PlaneGeometry(240.5,68),new T.MeshStandardMaterial({color:0x0b0b0c,roughness:.25}));glass.position.set(0,40.7,.08);face.add(glass);
  const cv=document.createElement('canvas');cv.width=1920;cv.height=480;big=cv.getContext('2d');bigTx=new T.CanvasTexture(cv);bigTx.colorSpace=T.SRGBColorSpace;bigTx.anisotropy=8;
  const s=new T.Mesh(new T.PlaneGeometry(PITCH*8,54.72),new T.MeshBasicMaterial({map:bigTx}));s.position.set(0,40.7,.16);s.userData={screen:true};face.add(s);
  // two frames that screw on over the panel
  const plate=holes=>{const f=rr(250,85.4,2);for(const [x,w,h,q] of holes){const p=new T.Path(rr(w,h,q).getPoints(6).map(v=>new T.Vector2(v.x+x,v.y-2)));f.holes.push(p)}
    const g=new T.ExtrudeGeometry(f,{depth:1.6,bevelEnabled:false}),m=add(g,shell,0,42.7,.1,face);
    const sc=new T.CylinderGeometry(1.7,1.7,.7,20);sc.rotateX(Math.PI/2);for(const x of[-117,117])for(const y of[-39.5,37.6])add(sc,metal,x,y,1.7,m);return m};
  frames={eight:plate([...Array(8)].map((_,i)=>[(i-3.5)*PITCH,24,50,2.6])),wide:plate([[0,220.2,55.9,1.5]])};frames.eight.visible=false;
  // knobs
  const kg=new T.LatheGeometry([[0,0],[10,0],[10,1.5],[9.4,2.5],[9.2,15.5],[8.2,16.8],[0,16.8]].map(p=>new T.Vector2(...p)),48),kr=new T.BoxGeometry(1,11,.9),kp=new T.BoxGeometry(1.7,.7,7);
  const km=new T.MeshStandardMaterial({color:0x2d2a28,roughness:.55});
  for(let i=0;i<8;i++){const g=new T.Group();g.position.set((i-3.5)*PITCH,97.8,-87);g.scale.set(.6,.88,.6);scene.add(g);const b=add(kg,km,0,0,0,g);b.userData={knob:i};
    for(let j=0;j<20;j++){const a=j/20*TAU,r=add(kr,km,9.35*Math.sin(a),8.5,9.35*Math.cos(a),g);r.rotation.y=a;r.userData={knob:i}}
    const p=add(kp,hot,0,16.9,-4.6,g);p.userData={knob:i};knobs.push(g)}
  // four buttons along the front edge
  const bg=slab(10,10,5,4.9,1),wg=slab(23.8,8.5,.8,1.4,.2),og=new T.PlaneGeometry(22.4,5.6);og.rotateX(-Math.PI/2);
  for(let i=0;i<4;i++){const c=-107.21+59.378*i,m=new T.MeshStandardMaterial({color:0x2d2a28,roughness:.55}),o=add(bg,m,c,22,112.35);o.userData={btn:i};btns.push(o);
    const w=add(wg,dark,c+29.69,23.8,112.35);w.userData={btn:i};
    const cv=document.createElement('canvas');cv.width=256;cv.height=64;const tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;tx.anisotropy=8;const q=new T.Mesh(og,new T.MeshBasicMaterial({map:tx}));q.position.set(c+29.69,24.75,112.35);scene.add(q);tiny.push({c:cv.getContext('2d'),tx})}
  // back wall
  const back=(g,m,x,y)=>add(g,m,x,y,-111),box=(w,h,d,m,x,y)=>back(new T.BoxGeometry(w,h,d),m,x,y),rod=(a,d,n=28)=>{const g=new T.CylinderGeometry(a,a,d,n);g.rotateX(Math.PI/2);return g},tag=(t,x,y,w)=>print(t,x,y,-111.2,w);
  const jk=rod(7,4,6),jh=rod(3.2,4.4),mk=rod(4,2.4),mh=rod(1.8,2.8);
  for(const [t,x] of[['In',20],['Out R',50],['Out L',80]]){back(jk,metal,x,48);back(jh,dark,x,48);tag(t,x,60,18)}
  for(const x of[-101,-61,-21]){box(18,9.4,1.2,dark,x,54);box(11,2,1.8,metal,x,54);for(const d of[-15,15])back(rod(2.6,1.6),metal,x+d,54);tag('USB',x,62,16)}
  box(16.4,14.4,1.2,dark,-101,36.7);for(const d of[-12.5,12.5])back(rod(2.6,1.6),metal,-101+d,36.7);tag('Network',-101,24.5,22);
  box(13.5,9,.8,dark,-.2,11.3);box(12.5,8.5,.8,dark,-14.8,11.3);box(12.5,8.5,.8,dark,-28.2,11.3);tag('Power',-.2,20.5,15);tag('HDMI',-21.5,20.5,15);
  back(rod(6.2,3.4),hot,-8,38);tag('On',-8,28,15);
  back(rod(6,14),dark,107,47);box(1.2,5,14.6,hot,107,49.4);tag('Volume',107,60,20);
  back(mk,metal,76,28);back(mh,dark,76,28);tag('Phones',76,19.5,20);
  box(20.6,9.3,1,dark,100,25.6);for(let i=0;i<10;i++)box(.9,.9,1.8,metal,94.9+2.54*(i%5),24.3+2.54*(i>4));box(9,6.2,1,dark,100,11.7);tag('Expand',100,17.8,15);
  for(let i=0;i<7;i++)box(3,18,.8,dark,-72.5+7*i,33);for(let i=0;i<33;i++)box(3,12,.8,dark,-112+7*i,73);
  // the USB-C power cable, always plugged in
  const wire=new T.MeshStandardMaterial({color:0xf3eadb,roughness:.7});add(new T.BoxGeometry(11,6,16),wire,-.2,11.3,-120);
  add(new T.TubeGeometry(new T.CatmullRomCurve3([[-.2,11.3,-127],[-.2,9,-143],[2,1,-167],[10,0,-201],[34,0,-236],[80,0,-256]].map(p=>new T.Vector3(...p))),60,1.9,10),wire);
}

/* ---------- camera ---------- */
export const VIEWS = { play: ['Player', 0, .86], screens: ['Screen', 0, .42], top: ['Top', 0, 1.52], side: ['Side', -.85, .5], back: ['Back', 2.75, .5] };
const ZOOM = { play: 1, screens: .55, top: 1, side: 1.08, back: 1.08 };
const now = { az: .3, el: .8, zoom: 1, at: [0, 26, 6] }; let goal = null; const lookAt = [0, 26, 6];
export function view(name) { const [, az, el] = VIEWS[name]; goal = { az, el, zoom: ZOOM[name] }; (name === 'screens' ? [0, 60, -45] : [0, 26, 6]).forEach((n, i) => (lookAt[i] = n)); }
export function orbit(dx, dy) { goal = null; now.az -= dx * .007; now.el = clamp(now.el + dy * .006, .12, 1.53); }
function moveCamera(ease) {
  if (goal) { const a = mod(goal.az - now.az + Math.PI, TAU) - Math.PI; now.az += a * ease; now.el += (goal.el - now.el) * ease; now.zoom += (goal.zoom - now.zoom) * ease; if (Math.abs(a) + Math.abs(goal.el - now.el) + Math.abs(goal.zoom - now.zoom) < .002) goal = null; }
  for (let i = 0; i < 3; i++) now.at[i] += (lookAt[i] - now.at[i]) * ease;
  const { az, el, at } = now, D = Math.max(now.zoom * Math.max(665, 810 / cam.aspect), 560 / cam.aspect); // the second part keeps the whole screen in view on a phone
  cam.position.set(at[0] + D * Math.sin(az) * Math.cos(el), at[1] + D * Math.sin(el), at[2] + D * Math.cos(az) * Math.cos(el)); cam.lookAt(...at);
}

/* ---------- showing what the device sends ---------- */
const col = new T.Color(), OFF = new T.Color('#c3c5c1'), LIT = new T.Color('#5b5a56'), q = {};
export function showPads(list, held) {
  const down = new Set(held);
  list.forEach((v, i) => {
    const m = pads[i].material; pads[i].position.y = down.has(i % W + ',' + Math.floor(i / W)) ? 20.9 : 22.5;
    if (v < 0) { m.color.copy(OFF); m.emissive.set(0); glow[i].material.opacity = 0; return; }
    col.set(v); m.color.copy(LIT); m.emissive.copy(col); m.emissiveIntensity = 1.15; col.getHSL(q);
    glow[i].material.color.copy(col); glow[i].material.opacity = clamp((q.l - .18) * 1.7, 0, .75);
  });
}
export function showScreen(ops) { replay(ops, big); bigTx.needsUpdate = true; }
export function showState(s, fonts) {
  s.knobs.forEach((k, i) => { knobs[i].rotation.y = -(k.value - .5) * 4.9; knobs[i].position.y = k.down ? 95.6 : 97.8; });
  s.buttons.forEach((b, i) => {
    const o = btns[i], t = tiny[i]; o.position.y = b.down ? 20.6 : 22; o.material.color.set(b.light || '#2d2a28'); o.material.emissive.set(b.light || (b.down ? '#7a6a50' : '#000')); o.material.emissiveIntensity = .7;
    if (t.w === b.label + fonts) return; t.w = b.label + fonts; const c = t.c; c.fillStyle = '#000'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#e9f6ff'; c.font = '600 50px "Barlow Semi Condensed",sans-serif'; c.textAlign = 'center'; c.fillText(b.label, 128, 49, 244); t.tx.needsUpdate = true;
  });
}
export function showFrame(name) { for (const k in frames) frames[k].visible = k === name; }
export function showRing(x, y, on) { ring.visible = on; ring.position.set(-112.5 + 15 * x, 28, -12.5 + 15 * y); }
export function render(ease = .09) { moveCamera(ease); rd.render(scene, cam); }

/** A PNG of the model for the MCP. Works even when the tab is in the background. */
export function photo(name, width = 1200) {
  if (name && VIEWS[name]) view(name); render(1);
  const e = rd.domElement, c = document.createElement('canvas'), k = Math.min(1, width / e.width); c.width = Math.round(e.width * k); c.height = Math.round(e.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#113c3c'; g.fillRect(0, 0, c.width, c.height); g.drawImage(e, 0, 0, c.width, c.height); return c.toDataURL('image/png').split(',')[1];
}

/* ---------- what is under the pointer ---------- */
const ray = new T.Raycaster(), v2 = new T.Vector2();
export function pick(e) {
  const b = rd.domElement.getBoundingClientRect(); v2.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2); ray.setFromCamera(v2, cam);
  const h = ray.intersectObjects(scene.children, true).find(h => h.object.isMesh && h.object.visible && h.object.parent.visible && h.object.material.type !== 'ShadowMaterial' && (!h.object.material.map || h.object.userData.screen));
  if (!h) return {}; const u = h.object.userData; return u.screen ? { screen: [h.uv.x, (1 - h.uv.y) * 480 / 372], under: Math.floor(h.uv.x * 8) } : u;
}
export function start(stage) {
  build(stage); const size = () => { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; rd.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  new ResizeObserver(size).observe(stage); size(); return rd.domElement;
}
