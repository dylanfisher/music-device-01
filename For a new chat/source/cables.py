"""Routes for every cable, in case coordinates (mm). A 4th number is how much a point moves with the back section (0..1)."""
import numpy as np, visor_case as v
LIFT=np.array([0,112.,0.])            # back section lifted off and set back
def side(x): return -31.8 if -36.8<x<-31.8 else -40.6 if -40.6<x<=-36.8 else x   # step round the post on the back of the screen
def pin(n): k=(n-1)//2; return (2.6-2.54*k, 182.4 if n%2 else 179.9)
def cz(n): k=(n-1)//2; return (31.4+2.54*k, 199.2 if n%2 else 196.7)
C=[]; H=v.ZT-86.354; KB=v.KNOB_Y-212   # how far the knob row moved from the first design
def curve(p,n=14):
    p=np.array(p,float); q=np.vstack([2*p[0]-p[1],p,2*p[-1]-p[-2]]); o=[]
    for i in range(1,len(q)-2):
        a,b,c,d=q[i-1:i+3]; t0=0; t1=t0+max(np.linalg.norm(b-a),1e-3)**.5; t2=t1+max(np.linalg.norm(c-b),1e-3)**.5; t3=t2+max(np.linalg.norm(d-c),1e-3)**.5
        for t in np.linspace(t1,t2,n,endpoint=False):
            A1=(t1-t)/(t1-t0)*a+(t-t0)/(t1-t0)*b; A2=(t2-t)/(t2-t1)*b+(t-t1)/(t2-t1)*c; A3=(t3-t)/(t3-t2)*c+(t-t2)/(t3-t2)*d
            B1=(t2-t)/(t2-t0)*A1+(t-t0)/(t2-t0)*A2; B2=(t3-t)/(t3-t1)*A2+(t-t1)/(t3-t1)*A3; o.append((t2-t)/(t2-t1)*B1+(t-t1)/(t2-t1)*B2)
    o.append(q[-2]); return np.array(o)
def at(c,lift=0):
    p=np.array(c['pts'],float); return curve(p[:,:3]+p[:,3:]*LIFT*lift)
def L(q): return np.linalg.norm(np.diff(q,axis=0),axis=1).sum()
def add(name,sys,col,r,buy,pts,**k): C.append(dict(name=name,sys=sys,col=col,r=r,buy=buy,pts=[tuple(p)+(0,)*(4-len(p)) for p in pts],**k))
# 1 pads
for j,(n,c,nm) in enumerate(((7,'#e9e9e6','Pads white, to pin 7'),(29,'#2fa05a','Pads green, to pin 29'))):
    x,y=pin(n); add(nm,'pads',c,.8,200,[(-37+2*j,112,15.6),(-40+2*j,121,10),(-41+2*j,140,7),(-41+2*j,158,9),(min(x,-30) if j else -36,164,10),(x-6 if not j else x,169,14),(x,173.5,28),(x,177,37),(x,y,31)])
for j,(c,nm) in enumerate((('#d23b3b','Pads red, power from USB'),('#26292b','Pads black, ground from USB'))):
    add(nm,'pads',c,.8,500,[(-41+2*j,112,15.6),(-44+2*j,122,10),(-46+2*j,142,7),(-52,160+1.6*j,16),(-68,160.4+1.6*j,21),(-100,160.4+1.6*j,21),(-112-1.5*j,170,18),(-114-1.5*j,178,19),(-112,185,18),(-104,185.9+j,14.6)])
# 2 hub
hx={0:27,1:36,2:45,3:54}
for n,c,nm in((17,'#d23b3b','red to pin 17'),(25,'#26292b','black to pin 25'),(31,'#2f6fd0','blue to pin 31'),(26,'#f0c02c','yellow to pin 26')):
    x,y=pin(n); add('Hub '+nm,'hub',c,.7,150,[(23,{17:172,25:174,31:176,26:178}[n],11.3),(16,172,12),(8,168,12),(x+6,169,11),(side(x),175.2,19),(side(x),177.4,34),(x,178.6,38),(x,y,31)])
OX=[b+44.7 for b in v.UC]; LANE=[-54.6,-12,52,107]
for i in range(4):
    x0=hx[i]; o=OX[i]; l=LANE[i]; yb=159.6+1.2*(3-i)*.6
    pts=[(x0,166.5,10.6),(x0,162.5,10)]
    pts+=[((x0+l)/2,yb,6.5 if i==2 else 9.8),(l+(6 if x0>l else -6),yb-.3,9.8 if i!=2 else 6),(l,157,9 if i!=2 else 6),(l,148,6),(l,110,5.5),(l,60,5.5),(l,34,6),(l+1,27.5,10),(o+1.6,24,13.8),(o+1.8,17.5,16.8),(o,14.8,17)]
    add(f'Small screen {i+1}, hub port {i}','screens','#0e9aa7',1.5,400 if i==0 else 300,pts)
add('Volume knob, hub port 4','knobs','#0e9aa7',1.5,300,[(30,186.5,10.6),(32,190,11),(60,190.2,11),(92,190,14),(113,196,24,.3),(114,212,30,.6),(110,222,30,1),(107,227.2,33.6,1)])
add('Analog board, hub port 6','hub','#0e9aa7',1.5,100,[(40,186.5,10.6),(42,191,8),(68,191.5,7),(92,194,7),(100,201,9),(100,208.4,11)])
add('Knob 8, hub port 7','knobs','#0e9aa7',1.5,300,[(50,186.5,10.6),(54,189.5,13),(80,189,18),(98,188,30,.2),(103,189,50+H*.4,.6),(99,192,66+H,1),(95.8,195+KB,73+H,1),(95.8,199+KB,73.6+H,1)])
add('Knob 4, hub port 5','knobs','#0e9aa7',1.5,300,[(36,186.5,10.6),(35,190,16),(20,190.5,17),(16,193,28,.1),(7,198,44,.5)]+[(-13.7+a,y+KB,z+H,1) for a,y,z in((3,204,58),(-3,203.5,65),(-1.5,196.5,70.5),(0,195.8,73),(0,199,73.6))])
for i in (7,6,5,3,2,1):   # two groups of four: 8 to 5, and 4 to 1
    x=v.KX[i]; q=v.KX[i-1]; add(f'Knob {i+1} to knob {i}','knobs','#0e9aa7',1.5,100,[(x,y+KB*(y<230),z+H,1) for x,y,z in((x,225,73.6),(x,230.5,73),(x-5,231,67),(x-13,222,65.5),(x-14,203,65.5),(q-3,203.5,65),(q-1.5,196.5,70.5),(q,195.8,73),(q,199,73.6))])
# 3 sound board to the Pi
CC={1:'#d23b3b',2:'#d23b3b',14:'#26292b',20:'#26292b'}
for i,n in enumerate((1,2,3,5,12,14,20,35,38,40)):
    a,b=pin(n),cz(n); s=(i-4.5)*.9
    add(f'Codec Zero, pin {n} to pin {n}','sound',CC.get(n,'#2f6fd0'),.8,200,[(a[0],a[1],31),(a[0],a[1]-1,38),(a[0]+5,177.5,40+.25*i),(8,181.5+s*.5,38+s*.5),(24,184+s*.5,40+s*.5),(b[0]-4,188,46+.2*i),(b[0],194,47.5),(b[0],b[1],41)])
# sound jacks. AUX pins stand at the ends of the board
P1=[(25.5,204.5+2.54*j) for j in range(4)]; P2=[(86.5,204.5+2.54*j) for j in range(4)]
def au(nm,p,t,c,mid): add(nm,'sound2',c,.8,300,[(p[0],p[1],35),(p[0],p[1],39)]+mid+[t])
au('Stereo in, tip',P1[0],(15,203,49,1),'#d23b3b',[(18,200,45,.4),(12,199,49,.9)]); au('Stereo in, sleeve',P1[1],(20,203,44,1),'#26292b',[(24,199,42,.4),(21,199.5,43,.9)]); au('Stereo in, ring',P1[2],(25,203,49,1),'#2f6fd0',[(28,200,44,.4),(27,199,49,.9)])
au('Left out, tip',P2[0],(75,203,49,1),'#d23b3b',[(85,199.5,45,.4),(77,199,50,.9)]); au('Left out, sleeve',P2[1],(80,203,44,1),'#26292b',[(88,199,43,.4),(82,199.5,42.5,.9)])
au('Right out, tip',P2[2],(55,203,49,1),'#2f6fd0',[(88,199,46,.4),(74,195,60,.8),(62,195,60,1),(56,199,53,1)]); au('Right out, sleeve',P2[3],(50,203,44,1),'#26292b',[(89,199,48,.4),(74,195.5,62,.8),(54,195,61,1),(46,199,50,1)])
for nm,a,t,c in(('Left tip to headphone tip',(75,203,51),(73.5,209,30),'#d23b3b'),('Right tip to headphone ring',(55,203,51),(76,209,31),'#2f6fd0'),('Sleeves to headphone sleeve',(80,203,46),(78.5,209,28),'#26292b')):
    add(nm,'sound2',c,.8,100,[a+(1,),((a[0]+t[0])/2,198.5,42,1),(t[0],200.5,36,1),t+(1,)])
# 4 USB and network
def usbpts(i,x,py,pz,ex,ey,ez,yb):
    a=-110+5.5*(i//2); b=-66.6-5.2*(i//2); z=7 if i%2==0 else 11.9
    p=[(-106,py,pz),(-112,py,pz),(a-1,py-6,pz-2),(a,176-i,z+4),(a,163,z+1),(a,150,z),(a,yb+10,z),(a+10,yb,z),(b-10,yb,z),(b,yb+10,z),(b,150,z),(b,160,z+3),(b,168,18,.15),(b+(ex-b)*.35,175,30,.45),(ex,184,ez-9,.85),(ex,190,ez-1,1),(ex,ey,ez,1)]
    return p
for i,(nm,x,py,pz,ex,ey,ez,buy,c,rr) in enumerate((('USB socket 1',0,203.8,14.6,-101,203.6,54,259,'#7a62d0',2.25),('USB socket 2',0,203.8,22.4,-61,203.6,54,259,'#7a62d0',2.25),('USB socket 3',0,185.9,22.4,-21,203.6,54,259,'#7a62d0',2.25),('Network',0,222.7,17,-101,206.5,36.7,250,'#5b6b74',2.6))):
    best=None
    for yb in list(range(112,125,2))+[142,144]:
        p=[tuple(q)+(0,)*(4-len(q)) for q in usbpts(i,x,py,pz,ex,ey,ez,yb)]; n=L(at(dict(pts=p)))
        if n<=buy-6 and (best is None or n>best[0]): best=(n,p)
    if best is None: best=(n,p)
    add(nm,'usb',c,rr,buy,best[1])
# 5 power button, front buttons, screen
for j in(0,1): add(f'Power button wire {j+1}','buttons',('#d23b3b','#26292b')[j],.8,300,[(-8.3+2.54*j,228,26),(-8.3+2.54*j,226,31),(-14+j,215,27.5,.2),(-20+j,204,30,.5),(-14+2*j,200,37,.9),(-10+4*j,206.5,38,1)])
BP=[(37,39),(36,34),(22,30),(11,9)]; BL=[-79,-46,15,74]
for i,b in enumerate(v.UC):
    for j,n in enumerate(BP[i]):
        x,y=pin(n); l=BL[i]+1.8*j; yy=160.2+1.7*j; far=[] if abs(l-x)<30 else [((l+x)/2,yy,13 if i!=3 else 6)]
        if i==3: far=[(66,159+j,6),(25,159.3+j,6.3),(12,161+j,13)]
        add(f'Button {i+1}, to pin {n}','buttons','#f2b705' if j==0 else '#26292b',.8,300,[(b+(6.3 if j else -6.3),17+0*j,9.2),(b+(6 if j else -6),23,6.5),(l,38,4.8),(l,90,4.7),(l,142,4.7)]+([(l,157,4.8),(-64,160+j,5.2),(-55,161+j,11)] if i==0 else [(l,151,9.5),(l,158.6,12)])+far+[(x,167.5,11),(side(x),175.2,19),(side(x),177.4,34),(x,178.6,38),(x,y,31)])
for j,n in enumerate((4,6)):
    x,y=pin(n); add(('Screen power, pin 4','Screen ground, pin 6')[j],'screen',('#d23b3b','#26292b')[j],.8,200,[(x,y,31),(x,y-1,38),(x-5,178.5,40,.3),(-19+2*j,176,30,.6),(-24+2*j,170,18,.8),(-33+2*j,161,15,1),(-37+2*j,159.6,18,1)])
add('Screen picture cable','screen','#e8e4d8',0,250,[(-42,227,13),(-42,226,24),(-42,216,27.5),(-42,196,27.5,.2),(-42,186,36,.6),(-41,184.5,52,1),(-40,183.5,57,1)],ribbon=14)
def tight(c,lift):   # straight-line minimum between the two ends, with the back moved
    p=np.array(c['pts'],float); q=p[:,:3]+p[:,3:]*LIFT*lift; k=p[:,3]
    fixed=[q[i] for i in range(len(q)) if k[i] in(0,1)]   # tied parts keep their route
    return sum(np.linalg.norm(b-a) for a,b in zip(fixed,fixed[1:]))
if __name__=='__main__':
    import trimesh,cadquery as cq
    A={k:x for k,x in v.printed().items() if k!='button_cap'}; A['frame']=v.placed_frame(A['frame']); A.update({k:x for k,x in v.bought().items() if not k.startswith(('knob','silicone','cap'))}); A.pop('plugs')
    M={}
    for k,x in A.items():
        s=x.val() if len(x.vals())==1 else cq.Compound.makeCompound(x.vals()); p,t=s.tessellate(.1,.3); M[k]=trimesh.Trimesh([q.toTuple() for q in p],t)
    for c in C:
        q=at(c); n=L(q); o=tight(c,1) if c['sys']!='usb' else 0; flag='' if o<c['buy']*.98 and n<c['buy']*1.0 else '  <<< SHORT'
        hit={}; r=q[4:-4]; fine=np.vstack([np.linspace(a,b,max(2,int(np.linalg.norm(b-a)/.5)+1)) for a,b in zip(r,r[1:])])   # a point every half millimeter, so thin walls are not skipped
        for k,m in M.items():
            lo,hi=m.bounds; sel=fine; sel=sel[((sel>lo)&(sel<hi)).all(1)]
            if len(sel):
                w=sel[m.contains(sel)]
                if len(w): hit[k]=(len(w),w.mean(0).round(1).tolist())
        print(f"{c['name']:34s} route {n:4.0f}  back off {o:4.0f}  buy {c['buy']}{flag} {hit or ''}")
