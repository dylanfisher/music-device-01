"""Fit check with the makers' own 3D models instead of simple boxes.
    python3 realfit.py <folder holding the maker files>     reports every overlap between a real part and a print or another part
Maker files: 1119 3692 3954 4440 5626 5880 1085 .step (github.com/adafruit/Adafruit_CAD_Parts), screen.stp (files.waveshare.com, 8.8inch DSI LCD),
pi5/rpi-5b_no_graphics.step (datasheets.raspberrypi.com/rpi5/RaspberryPi5-step.zip)"""
import sys, os, hashlib, itertools, cadquery as cq
D=os.path.abspath(sys.argv[1]); sys.path.insert(0,os.getcwd())
import visor_case as v
ROW=getattr(v,'ROW_Y',14.5); W=v.WALL; X,Y,Z=(1,0,0),(0,1,0),(0,0,1); O=(0,0,0)
def load(f,mn=0):   # keeps solids whose outer box is over mn mm3; remembers the result, because the Pi model takes a minute to read
    h=hashlib.sha256(open(os.path.join(D,f),'rb').read()).hexdigest()[:12]; c=os.path.join(D,f'{f.replace("/","_")}.{mn}.{h}.brep')   # named after the contents, so a new model is never mistaken for the old one
    if os.path.exists(c): return cq.Shape.importBrep(c).Solids()
    ss=cq.importers.importStep(os.path.join(D,f)).solids().vals()
    if mn: ss=[s for s in ss if (lambda b:b.xlen*b.ylen*b.zlen)(s.BoundingBox())>mn]
    cq.Compound.makeCompound(ss).exportBrep(c); return ss
def put(ss,*ops):   # ops: ('r',axis,deg) or ('t',(x,y,z))
    for o in ops: ss=[s.rotate(O,o[1],o[2]) if o[0]=='r' else s.translate(cq.Vector(*o[1])) for s in ss]
    return ss
def parts(turn=0):
    P={}
    a=load('3954.step',1)
    for i in range(4):
        for j in range(2): P[f'padboard{i}{j}']=put(a,('r',X,180),('t',(-120+60*i+30,26+60*j+30,v.PCB_Z+1.57)))
    a=load('4440.step',.5)
    for i,c in enumerate(v.UC): P[f'oled{i}']=put(a,('r',X,180),('t',(c+v.OL,3.9+21.33,v.OLED_Z+1.57)))
    a=load('1119.step')
    for i,c in enumerate(v.UC): P[f'switch{i}']=put(a,('r',X,90),('t',(c+v.BTN,ROW,12.05)))
    P['hub']=put(load('5626.step',.5),('t',(*v.MUX,8.02)))
    P['analog']=put(load('1085.step',.5),('r',Z,90),('t',(v.ADS[0]+17.78,v.ADS[1],8.02)))
    a=load('5880.step',.5)
    for i,x in enumerate(v.KX): P[f'knobboard{i}']=put(a,('t',(-12.7,-12.7,0)),('r',X,180),('r',Z,90),('t',(x,v.KNOB_Y,v.ZT-W-6.55)))
    P['volume']=put(a,('t',(-12.7,-12.7,0)),('r',Z,90),('r',X,90),('t',(107,v.YB-W-6.55,47)))
    P['phones']=put([s for s in load('3692.step') if s.BoundingBox().zmin>=3.2 or s.BoundingBox().zmin<.1],('r',X,90),('t',(76,v.YB-1.5+4.62,28)))
    P['pi5']=put(load('pi5/rpi-5b_no_graphics.step',4),('r',Z,180),('t',(11,232.9,7.99)))
    P['screen']=put([s for s in load('screen.stp',2)],('r',Z,turn),('t',(0,getattr(v,'SCR',v.SLOPE/2),-6.46)),('r',X,60),('t',(0,v.Y0,v.DECK_Z)))
    return P
def bb(s): b=s.BoundingBox(); return (b.xmin,b.xmax,b.ymin,b.ymax,b.zmin,b.zmax)
def hit(a,b): return a[0]<b[1]-.02 and b[0]<a[1]-.02 and a[2]<b[3]-.02 and b[2]<a[3]-.02 and a[4]<b[5]-.02 and b[4]<a[5]-.02
def clash(A,B):
    tot=0; box=None
    for s,sb in A:
        for t,tb in B:
            if hit(sb,tb):
                try: i=s.intersect(t); w=i.Volume()
                except Exception: continue
                if w>.02: q=bb(i); tot+=w; box=q if box is None else tuple(f(m,n) for f,m,n in zip((min,max)*3,box,q))
    return tot,box
if __name__=='__main__':
    turn=int(sys.argv[2]) if len(sys.argv)>2 else 0
    pr=v.printed(); pr['frame']=v.placed_frame(pr['frame']); del pr['button_cap']
    pr={k:[(s,bb(s)) for s in x.solids().vals()] for k,x in pr.items()}
    P={k:[(s,bb(s)) for s in x] for k,x in parts(turn).items()}
    B=v.bought()   # no maker model exists for these: silicone, audio board, 1/4 inch jacks, USB, network, plugs, power button, caps
    P.update({k:[(s,bb(s)) for s in B[k].solids().vals()] for k in B if k.startswith(('silicone','codec','jack','net','plugs','usb','pbutton','cap'))})
    n=0
    for a,b in itertools.combinations([*pr,*P],2):
        if a in pr and b in pr: continue
        w,q=clash((pr.get(a) or P.get(a)),(pr.get(b) or P.get(b))); n+=1
        if w>.05: print(f'{a} x {b}: {w:.2f} mm3 at',[round(t,1) for t in q])
    print(n,'pairs checked, screen turned',turn)
