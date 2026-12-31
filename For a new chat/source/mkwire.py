import json,os,shutil
d=open('scene.json').read()
STEPS=[
 dict(t='Start with the bare base',x='The Pi, sound board, hub and analog board are screwed down. The small square loops along the middle are tie points: thread a small cable tie through one and close it over the wires.',g=['base','pi','codec','hub','adc'],s=[],v='above'),
 dict(t='Join the sound board to the Pi',x='Ten short jumper wires go from each Pi pin to the hole with the same number. Lay them side by side like a ribbon and tape them together, so they lift as one piece.',g=[],s=['sound'],v='boards'),
 dict(t='Plug in the hub, analog board and screen cables',x='Four colored wires from the hub to the Pi, and one short plug-in cable to the analog board. Plug in the Pi end of the wide screen’s flat cable and its two power wires now too, while the sockets are easy to reach. Tape over the loose ends.',g=[],s=['hub','screen'],v='boards'),
 dict(t='Run the front row',x='Four small-screen cables and eight button wires run forward along the base, between the posts. Leave each with a little slack at the front. Tie them down at the middle loops. Button 4’s two wires are nearly at full stretch, so lay those first.',g=['bar2','oled','sw'],s=['screens','buttons'],v='above',only=['Small','Button']),
 dict(t='Lay the USB and network cables',x='These cables are longer than they need to be. The spare length lies flat in the low space under the left pads, so nothing piles up over the Pi’s fan. Leave the socket ends loose at the back for now.',g=[],s=['usb'],v='above'),
 dict(t='Add the pads',x='One cable plugs into the underside of the second pad board. White and green go to the Pi. Red and black go left to the USB power cable.',g=['pads','rubber'],s=['pads'],v='above',glass=['pads','rubber']),
 dict(t='Put the deck on',x='The deck hides everything at the front. Tug every plug gently first, because the pads and deck cover them. Then check that no wire is caught under a post.',g=['deck'],s=[],v='player'),
 dict(t='Wire the back section',x='Stand it behind the base. Link the knobs with the short cables first, in two groups of four: 1 to 4, and 5 to 8. Then connect the sound wires, power button, volume, the cables to knobs 4 and 8, and the USB and network sockets. Every wire here is long enough to reach with the back standing clear.',g=['back','enc','knobs','jacks','usb'],s=['knobs','sound2','buttons','usb'],v='behind',lift=1,only=['Knob','Volume','Stereo','Left','Right','Sleeves','Power','USB','Network']),
 dict(t='Lower the back',x='Bring it straight down. As it drops, push the USB slack forward under the pads and let the other wires fold in front of the Pi. Nothing should need force.',g=[],s=[],v='player'),
 dict(t='Fit the screen last',x='The cables are already plugged into the Pi. Connect their loose ends to the back of the screen, then set the screen in and close it with the frame.',g=['screen','frame'],s=['screen'],v='player',glass=['screen'])]
page='''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Visor wiring in 3D</title>
<meta name="claude:search" content="Interactive 3D wiring view for the Visor Raspberry Pi synth: every cable, tie point and length, step by step">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@75..110,400..800&display=swap" rel="stylesheet">
<style>
:root{--ink:#15191a;--dim:#4e5759;--line:#cfd5d4;--mint:#99e1c4;--green:#0a6549}
*{box-sizing:border-box}body{margin:0;background:#fff;color:var(--ink);color-scheme:light;font:400 17px/1.5 Archivo,"Helvetica Neue",Arial,sans-serif}
.wrap{max-width:1240px;margin:auto;padding:0 20px}h1{font-size:clamp(34px,5vw,56px);font-stretch:88%;font-weight:800;letter-spacing:-.025em;line-height:1;margin:26px 0 8px}
header p{margin:0 0 18px;max-width:64ch;color:var(--dim)}
.main{display:grid;grid-template-columns:minmax(0,1fr) 370px;gap:26px;align-items:start}
#stage{position:relative;height:min(68vh,680px);min-height:380px;border:2px solid var(--ink);background:#f3f6f5;touch-action:pan-y;overflow:hidden}
#stage canvas{display:block;width:100%;height:100%;cursor:grab}#wait{padding:24px}
.tools{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 30px}button{font:600 15px/1.2 Archivo,Arial,sans-serif;color:var(--ink);background:#fff;border:2px solid var(--ink);border-radius:4px;padding:9px 13px;cursor:pointer;min-height:42px}button[aria-pressed=true]{background:var(--ink);color:#fff}button:hover{background:#e6efec}button[aria-pressed=true]:hover{background:#333b3c}button:disabled{opacity:.35;cursor:default}:focus-visible{outline:3px solid var(--green);outline-offset:2px}
.nav{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center}.nav b{font-variant-numeric:tabular-nums;font-size:16px}.nav button:last-child{background:var(--mint)}
h2{font-size:29px;line-height:1.1;font-weight:800;font-stretch:92%;margin:20px 0 8px;text-wrap:balance}#txt{margin:0 0 14px}
#list{list-style:none;margin:0;padding:0;border-top:2px solid var(--ink)}#list li{border-bottom:1px solid var(--line)}#list button{display:grid;grid-template-columns:18px 1fr auto;gap:11px;align-items:center;width:100%;text-align:left;border:0;border-radius:0;padding:8px 4px;font-weight:500;min-height:40px}#list button[aria-pressed=true]{background:var(--mint);color:var(--ink)}#list i{width:16px;height:16px;border-radius:50%;border:1.5px solid var(--ink)}#list span:last-child{color:var(--dim);font-size:14.5px;white-space:nowrap}
.notes{border-top:2px solid var(--ink);padding:20px 0 50px;display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:10px 40px}.notes h3{margin:0 0 5px;font-size:20px}.notes p{margin:0 0 14px}
#tip{position:absolute;left:12px;top:10px;font-weight:700;background:#fff;border:2px solid var(--ink);padding:5px 11px;border-radius:4px;pointer-events:none;max-width:calc(100% - 24px)}#tip:empty{display:none}
@media(max-width:860px){.main{grid-template-columns:minmax(0,1fr);gap:0}#stage{height:54vh}.tools{margin-bottom:14px}.side{padding-bottom:34px}}
</style></head><body><div class="wrap"><header><h1>Visor wiring in 3D</h1><p>Every cable in its real place, in the order you add them. Drag to turn, scroll or pinch to zoom, and tap a cable in the list to pick it out.</p></header>
<div class="main"><div><div id="stage"><p id="wait">Loading the 3D view…</p><div id="tip"></div></div><div class="tools" id="tools"></div></div>
<div class="side"><div class="nav"><button id="prev">Back</button><b id="cnt"></b><button id="next">Next step</button></div><h2 id="ttl"></h2><p id="txt"></p><ul id="list"></ul></div></div>
<div class="notes"><div><h3>Keep it tidy</h3><p>Use 2.5 mm cable ties and pull them snug, not tight. Add a paper label at both ends of anything that isn’t a plug-in cable.</p></div><div><h3>Keep the fan clear</h3><p>Nothing should rest on the Pi’s cooler. The ribbon to the wide screen passes above it with a gap.</p></div><div><h3>Keep sound apart</h3><p>The sound wires stay at the back right. The bright pads’ power stays at the front left.</p></div><div><h3>How exact is this?</h3><p>Positions of boards and sockets match the print files. The cable paths are my plan, checked on the computer for length and for passing through parts. Real cables are stiffer or softer, so expect to adjust.</p></div></div></div>
<script src="https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js"></script>
<script>
const D=__DATA__;
const S=__STEPS__;
const T=window.THREE,$=i=>document.getElementById(i),stage=$('stage');let n=0,glass=true,pick=null,lift=0,liftTo=0,ren,scene,cam,G={},CB=[],dirty=true;
const VIEW={above:[.02,1.35,1,0,8,-118],boards:[.12,.95,.62,10,20,-190],player:[-.5,.62,1.02,0,25,-118],behind:[2.5,.62,1.25,0,30,-235],front:[0,.35,1,0,30,-118]};
let az=.02,el=1.35,zm=1,tg=[0,8,-118],go=null;const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const m3=(x,y,z)=>new T.Vector3(x,z,-y),b64=(s,A)=>new A(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer);
const COL={base:'#dfe5e3',deck:'#dfe5e3',back:'#dfe5e3',frame:'#dfe5e3',bar2:'#e9ecea',pads:'#58b48c',rubber:'#f4efe2',pi:'#3f9f74',codec:'#4aa87f',hub:'#4aa87f',adc:'#4aa87f',screen:'#30383a',enc:'#58b48c',knobs:'#3a3f41',jacks:'#8a9496',usb:'#a99bdb',oled:'#30383a',sw:'#5d6668'};
const CASE=['deck','back','frame','rubber','pads'],MOVE=['back','enc','knobs','jacks','usb','screen','frame'];
function build(){ren=new T.WebGLRenderer({antialias:true});ren.setPixelRatio(Math.min(2,devicePixelRatio));ren.setClearColor(0xf3f6f5);$('wait').remove();stage.prepend(ren.domElement);ren.domElement.setAttribute('role','img');ren.domElement.setAttribute('aria-label','3D view of the wiring inside the Visor');
 scene=new T.Scene();cam=new T.PerspectiveCamera(28,1,20,3000);scene.add(new T.HemisphereLight(0xffffff,0xb9c6c2,2.1));const s=new T.DirectionalLight(0xffffff,1.6);s.position.set(-200,420,160);scene.add(s);
 for(const k in D.g){const p=b64(D.g[k][0],Int16Array),f=new Float32Array(p.length);for(let i=0;i<p.length;i+=3){f[i]=p[i]/100;f[i+1]=p[i+2]/100;f[i+2]=-p[i+1]/100}
  const q=new T.BufferGeometry();q.setAttribute('position',new T.BufferAttribute(f,3));q.setIndex(new T.BufferAttribute(b64(D.g[k][1],Uint16Array),1));const nn=q.toNonIndexed();nn.computeVertexNormals();
  const g=new T.Group(),m=new T.Mesh(nn,new T.MeshStandardMaterial({color:COL[k],roughness:.8,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1})),e=new T.LineSegments(new T.EdgesGeometry(q,32),new T.LineBasicMaterial({color:0x22292a,transparent:true,opacity:.55}));g.add(m,e);g.m=m;g.e=e;scene.add(g);G[k]=g}
 const tm=new T.MeshStandardMaterial({color:0x15191a,roughness:.6});G.ties=new T.Group();for(const [x,y] of D.ties){const r=new T.Mesh(new T.TorusGeometry(5.4,.7,8,28),tm);r.scale.set(.85,1.15,1);r.rotation.y=Math.PI/2;r.position.copy(m3(x,y,10.4));G.ties.add(r)}scene.add(G.ties);
 for(const c of D.c){const o=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({color:c.c,roughness:.55,side:c.w?T.DoubleSide:T.FrontSide}));o.c=c;scene.add(o);CB.push(o)}
 let d=null,P=new Map(),pd=0;const el3=ren.domElement;
 el3.onpointerdown=e=>{P.set(e.pointerId,[e.clientX,e.clientY]);el3.setPointerCapture(e.pointerId);go=null};
 el3.onpointermove=e=>{const o=P.get(e.pointerId);if(!o)return;if(P.size===1){az-=(e.clientX-o[0])*.007;el=Math.max(.05,Math.min(1.5,el+(e.clientY-o[1])*.006))}P.set(e.pointerId,[e.clientX,e.clientY]);if(P.size===2){const [a,b]=[...P.values()],q=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pd)zm=Math.max(.25,Math.min(2.2,zm*pd/q));pd=q}dirty=true};
 el3.onpointerup=el3.onpointercancel=e=>{P.delete(e.pointerId);pd=0};
 el3.addEventListener('wheel',e=>{e.preventDefault();go=null;zm=Math.max(.25,Math.min(2.2,zm*(1+e.deltaY*.0009)));dirty=true},{passive:false});
 new ResizeObserver(()=>{ren.setSize(stage.clientWidth,stage.clientHeight,false);cam.aspect=stage.clientWidth/stage.clientHeight;cam.updateProjectionMatrix();dirty=true}).observe(stage);
 tubes();requestAnimationFrame(loop)}
function tubes(){for(const o of CB){const c=o.c,pts=c.p.map(p=>m3(p[0]+p[3]*D.lift[0]*lift,p[1]+p[3]*D.lift[1]*lift,p[2]+p[3]*D.lift[2]*lift)),cv=new T.CatmullRomCurve3(pts,false,'centripetal');o.geometry.dispose();
  if(c.w){const v=cv.getPoints(60),a=[],ix=[];v.forEach((p,i)=>{a.push(p.x-c.w/2,p.y,p.z,p.x+c.w/2,p.y,p.z);if(i)ix.push(2*i-2,2*i-1,2*i,2*i-1,2*i+1,2*i)});const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a,3));g.setIndex(ix);g.computeVertexNormals();o.geometry=g}
  else o.geometry=new T.TubeGeometry(cv,Math.max(40,c.p.length*7),c.r,8)}
 for(const k of MOVE)G[k].position.set(0,D.lift[2]*lift,-D.lift[1]*lift)}
const inStep=(c,s)=>s.s.includes(c.s)&&(!s.only||s.only.some(w=>c.n.startsWith(w)));
function show(){const s=S[n],on=new Set();for(let i=0;i<=n;i++)S[i].g.forEach(g=>on.add(g));
 for(const k in D.g){const g=G[k],fresh=s.g.includes(k)&&n>0,tr=(glass&&CASE.includes(k))||(s.glass||[]).includes(k)&&glass;g.visible=on.has(k);g.m.material.transparent=tr;g.m.material.opacity=tr?(k==='rubber'?.06:.13):1;g.m.material.depthWrite=!tr;g.m.material.needsUpdate=true;g.e.material.opacity=tr?(k==='rubber'?.1:.3):.55;g.m.material.color.set(COL[k])}
 G.ties.visible=n>=3;
 for(const o of CB){let f=-1;for(let i=0;i<=n;i++)if(inStep(o.c,S[i])){f=i;if(o.c.s!=='usb'||i===n)break}o.visible=f>=0;const now=inStep(o.c,s),dim=pick?o.c.n!==pick:(!now&&s.s.length>0);const m=o.material;m.transparent=dim;m.opacity=dim?.22:1;m.depthWrite=!dim;m.needsUpdate=true}
 $('ttl').textContent=s.t;$('txt').textContent=s.x;$('cnt').textContent=(n+1)+' of '+S.length;$('prev').disabled=!n;$('next').disabled=n===S.length-1;
 const L=D.c.filter(c=>inStep(c,s));$('list').innerHTML=L.map(c=>`<li><button aria-pressed="${c.n===pick}" data-n="${c.n}"><i style="background:${c.c}"></i><span>${c.n}</span><span>${c.s==='sound2'&&c.b===100?'about 60 mm':c.b===500?'300 + 200 mm':c.b+' mm'}</span></button></li>`).join('');$('list').style.display=L.length?'':'none';
 $('tip').textContent=pick||'';dirty=true}
function view(k){const v=VIEW[k];go=[v[0],v[1],v[2],v[3],v[4],v[5]];dirty=true}
function step(i){n=Math.max(0,Math.min(S.length-1,i));pick=null;liftTo=S[n].lift||0;if(still){lift=liftTo;tubes()}view(S[n].v);show()}
function loop(){if(Math.abs(liftTo-lift)>.002){lift+=(liftTo-lift)*.12;if(Math.abs(liftTo-lift)<=.002)lift=liftTo;tubes();dirty=true}
 if(go){const k=still?1:.11,da=((go[0]-az+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;az+=da*k;el+=(go[1]-el)*k;zm+=(go[2]-zm)*k;for(let i=0;i<3;i++)tg[i]+=(go[3+i]-tg[i])*k;if(Math.abs(da)+Math.abs(go[1]-el)+Math.abs(go[2]-zm)+Math.abs(go[5]-tg[2])<.004)go=null;dirty=true}
 if(dirty){dirty=false;const r=zm*Math.max(610,640/cam.aspect);cam.position.set(tg[0]+r*Math.sin(az)*Math.cos(el),tg[1]+r*Math.sin(el),tg[2]+r*Math.cos(az)*Math.cos(el));cam.lookAt(...tg);ren.render(scene,cam)}requestAnimationFrame(loop)}
$('prev').onclick=()=>step(n-1);$('next').onclick=()=>step(n+1);
$('list').onclick=e=>{const b=e.target.closest('button');if(b){pick=pick===b.dataset.n?null:b.dataset.n;show()}};
$('tools').innerHTML='<button id="gl" aria-pressed="true">See-through case</button>'+[['above','From above'],['boards','Boards'],['player','Player side'],['behind','Behind']].map(([k,t])=>`<button data-v="${k}">${t}</button>`).join('');
$('tools').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='gl'){glass=!glass;b.setAttribute('aria-pressed',glass);show()}else view(b.dataset.v)};
if(!T)$('wait').textContent='The 3D view could not load. Check your connection and reload.';else try{build();step(0);az=.02}catch(e){const w=$('wait');if(w)w.textContent='This browser can’t show the 3D view. The build guide has still pictures of the same wiring.'}
</script></body></html>'''
page=page.replace('__DATA__',d).replace('__STEPS__',json.dumps(STEPS,ensure_ascii=False))
open('wire/index.html','w').write(page); print(len(page))
