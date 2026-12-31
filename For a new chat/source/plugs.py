import visor_case as v, cadquery as cq, itertools
b=v.box
K={}
K['Pi header jumpers']=b(-47.5,177.8,9.6,4,184,27)
K['Pi header jumper wires']=b(-47.5,174,27,4,184,34)
K['Codec jumpers']=b(30,195,27,81,200.5,41); K['Codec wires bend']=b(30,190,41,81,199.5,47)
K['AUX IN jumper']=b(24,203,18.6,27,214,36); K['AUX OUT jumper']=b(85,203,18.6,88,214,36)
K['Power header jumper']=b(-9.8,226.5,9.6,-4.5,229.2,27)
K['USB plugs in Pi + bend']=b(-112,178,11,-77.1,231,26)
for i,x in enumerate(v.USB_X): K[f'USB cable bend {i+1}']=b(x-4,187,42,x+4,204.4,57)
x,z=v.NET; K['Network cable bend']=b(x-5,192,z-10,x+5,206.5,z+4)
K['Hub plugs L']=b(17,169,8,24,183,13); K['Hub plugs front']=b(27,157,9,62,166,13); K['Hub plugs back']=b(27,186.4,9,62,193,13); K['Hub plug R']=b(64.7,170,9,72,182,13)
K['Analog plug in']=b(96,200,9,104,208.8,13)
zb=v.ZT-v.WALL-6.8
for i,x in enumerate(v.KX): K[f'knob {i+1} plugs front']=b(x-3.5,v.KNOB_Y-12.7-7,zb-5,x+3.5,v.KNOB_Y-12.7,zb-1.5); K[f'knob {i+1} plugs back']=b(x-3.5,v.KNOB_Y+12.7,zb-5,x+3.5,v.KNOB_Y+12.7+7,zb-1.5)
yb=v.YB-v.WALL-6.8
K['Volume plug up']=b(103.5,yb-5,59.7,110.5,yb-1.5,67)
K['Power button tabs+wires']=b(-13,206,33,-3,214.5,43)
for n,x in(('in',20),('R',50),('L',80)): K[f'jack {n} tabs']=b(x-7,200,41,x+7,206.5,55)
K['phones tabs']=b(73,206,24,79,212.4,32)
K['Screen flat cable']=b(-52,186.2,26,-30,190,40)
K['Screen power plug']=v.slope(b(-43.3,1.5,-15,-31.3,8.8,-9))
for i,u in enumerate(v.UC): o=u+v.OL; K[f'small screen {i+1} plug']=b(o+32.9,11.3,15,o+39.4,18.3,19)
A={k:x for k,x in v.printed().items() if k in('deck','bar','base','button_bar')}; A['frame']=v.placed_frame(v.frame()); B=v.bought(); A.update(B)
skip={('Power header jumper','pi5'),('Pi header jumpers','pi5'),('USB plugs in Pi + bend','plugs')}
def comp(p): return cq.Compound.makeCompound(p.vals())
def bb(p): c=comp(p).BoundingBox(); return (c.xmin,c.xmax,c.ymin,c.ymax,c.zmin,c.zmax)
ALL={**A,**K}; BB={k:bb(x) for k,x in ALL.items()}
def touch(a,b): return a[0]<b[1] and b[0]<a[1] and a[2]<b[3] and b[2]<a[3] and a[4]<b[5] and b[4]<a[5]
def vol(k,a):   # shapes whose outer boxes are apart cannot overlap, so skip those
    if not touch(BB[k],BB[a]): return 0,None
    i=ALL[k].intersect(ALL[a]); s=i.solids().vals() if i.vals() else []
    if not s: return 0,None
    c=cq.Compound.makeCompound(s).BoundingBox(); return sum(t.Volume() for t in s),[round(t,1) for t in(c.xmin,c.xmax,c.ymin,c.ymax,c.zmin,c.zmax)]
P=[(k,a) for k in K for a in A if (k,a) not in skip]+list(itertools.combinations(K,2))
def job(p): return p,vol(*p)
for p in P:
    w,q=vol(*p)
    if w>1: print(f'{p[0]} x {p[1]}: {w:.0f} mm3 {q}')
print(len(P),'pairs')
