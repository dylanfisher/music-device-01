"""Visor synth case. All sizes in mm. X = left/right, Y = front(0) to back, Z = up from the desk side.
Change the numbers in this block after measuring your parts, then run:  python3 visor_case.py"""
import cadquery as cq, math, sys, os
W=250.0; WALL=2.5; BASE=3.0
DECK_Z=24.0; DECK_T=3.0; DECK_D=150.7           # low part that holds the pads
Y0=151.0; YB=237.0; SLOPE=72.0                    # slanted face starts at Y0, back wall ends at YB
DISP_W=231.3; DISP_H=64.3; DISP_EDGE=8.0          # display glass width, height, and gap behind it (display + foam)
VIEW_W=219.6; VIEW_H=55.5                         # opening you look through
PAD_HOLE=10.8; KNOB_HOLE=7.4; KNOB_PITCH=27.36; KNOB_Y=212.0
INS3=4.0; INS25=3.4                               # holes for M3 and M2.5 heat-set inserts (4.2 / 3.5 mm outside)
PCB_Z=17.8                                        # underside of the pad boards
C,S=0.5,math.sqrt(3)/2                            # 60 degree slope
ZT=DECK_Z+S*SLOPE; YT=Y0+C*SLOPE
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out')
def box(x0,y0,z0,x1,y1,z1): return cq.Workplane('XY').box(x1-x0,y1-y0,z1-z0,centered=False).translate((x0,y0,z0))
def cylz(x,y,z0,z1,d): return cq.Workplane('XY').circle(d/2).extrude(z1-z0).translate((x,y,z0))
def cyly(x,z,y0,y1,d): return cq.Workplane('XZ').circle(d/2).extrude(-(y1-y0)).translate((x,y0,z))
def cylx(y,z,x0,x1,d): return cq.Workplane('YZ').circle(d/2).extrude(x1-x0).translate((x0,y,z))
def prism(pts,x0,x1): return cq.Workplane('YZ').polyline(pts).close().extrude(x1-x0).translate((x0,0,0))
def face(s,n): return (Y0+C*s-S*n, DECK_Z+S*s+C*n)   # point s up the slope, n outward
def slope(wp):  # put a flat XY part on the slope: local x = X, local y = up the slope, local z = outward
    return wp.rotate((0,0,0),(1,0,0),60).translate((0,Y0,DECK_Z))
def add(a,items):
    for i in items: a=a.union(i)
    return a
def cut(a,items):
    c=cq.Workplane(obj=cq.Compound.makeCompound([i.val() if len(i.vals())==1 else cq.Compound.makeCompound(i.vals()) for i in items]))
    return a.cut(c)
PADX=[-112.5+15*i for i in range(16)]; PADY=[26+7.5+15*i for i in range(8)]
KX=[(i-3.5)*KNOB_PITCH for i in range(8)]
BHOLE=10.6; WIN=23.8                              # front row: button hole and small display window
GAP=(W-4*BHOLE-4*WIN)/9                           # one equal gap everywhere, side margins included
UC=[-W/2+GAP+BHOLE/2+i*(BHOLE+WIN+2*GAP) for i in range(4)]   # middle of each button
WIN_H=7.2; WIN_LIP=0.6                            # small display window: height, and straight edge left under its sloped sides
OLED_GAP=0.35                                     # space between the small displays' glass and the deck above it
BTN=0.0; OL=BHOLE/2+GAP+WIN/2-19                  # button and small display board, measured from the button
FRONT=[-118.6,-59.2,0.15,59.5,118.6]; REAR=[-90,0,90]; FY=6.5      # front screws sit near the edge, clear of the small screens' plugs
TIES=[(-100,161),(-48,161),(-20,161),(15,161),(76,161)]; WTIES=[(-41,63.5),(35,63.5),(65,63.5)]   # cable tie loops: base, and back wall
BAR_B=[(-118,163),(-118,230),(17,230),(60,230),(118,230),(118,166)]
USB_X=[-101,-61,-21]; USB_Z=54.0; NET=(-101,36.7)    # panel sockets on the back wall (Adafruit 908 and 909)

def deck():
    a=box(-W/2,0,BASE,W/2,DECK_D,DECK_Z).edges('|Z and <Y').fillet(6).faces('>Z').edges('<Y or <X or >X').chamfer(1)
    a=a.cut(box(-W/2+WALL,WALL,BASE,W/2-WALL,DECK_D,DECK_Z-DECK_T))
    a=add(a,[cylz(x,FY,12.2,DECK_Z-DECK_T+.1,7.6) for x in FRONT])
    a=add(a,[prism([(147,DECK_Z),(149.5,DECK_Z),(149.5,22),(158,13.5),(158,BASE),(147,BASE)],x-7,x+7) for x in REAR])
    h=[box(x-PAD_HOLE/2,y-PAD_HOLE/2,20,x+PAD_HOLE/2,y+PAD_HOLE/2,25) for x in PADX for y in PADY]
    h+=[cylz(x,FY,12,18.5,INS3) for x in FRONT]+[cylz(x,153.8,BASE,BASE+7,INS3) for x in REAR]
    for c in UC: h+=[cylz(c+BTN,14.5,20,25,BHOLE),box(c+OL+19-WIN/2,14.5-WIN_H/2,20,c+OL+19+WIN/2,14.5+WIN_H/2,25)]
    a=cut(a,h)
    # slope the window sides 45 degrees, so the small displays can be read from the front
    z=DECK_Z-DECK_T+WIN_LIP; d=DECK_Z+.1-z
    for c in UC: a=a.cut(cq.Workplane('XY').rect(WIN,WIN_H).workplane(offset=d).rect(WIN+2*d,WIN_H+2*d).loft(combine=True).translate((c+OL+19,14.5,z)))
    return a

def bar():
    prof=[(Y0,BASE),(Y0,DECK_Z),(YT,ZT),(YB,ZT),(YB,BASE)]
    inn=[(Y0-1,BASE-1),(Y0-1,DECK_Z-2),(Y0+3,DECK_Z-2),(YT+1.5,ZT-WALL),(YB-WALL,ZT-WALL),(YB-WALL,BASE-1)]
    a=prism(prof,-W/2,W/2).cut(prism(inn,-W/2+WALL,W/2-WALL))
    a=a.cut(prism([(Y0-2,BASE-1),(Y0-2,DECK_Z+.5),face(1,3),face(1,-6),(Y0+1,BASE-1)],-W/2+WALL,W/2-WALL))
    # posts beside the display, then the opening for it
    for s in(-1,1):
        x0,x1=sorted((s*118.5,s*124)); a=a.union(prism([face(0,0),face(SLOPE,0),face(SLOPE,-9),face(0,-9)],x0,x1))
    a=a.cut(slope(box(-118.5,-8,-7,118.5,SLOPE-.9,1)))
    # ledges behind the display ends (foam tape goes here)
    for s in(-1,1):
        w=cq.Workplane('XZ').polyline([(s*123,-DISP_EDGE),(s*110,-DISP_EDGE),(s*123,-DISP_EDGE-13)]).close().extrude(-44).translate((0,14,0))
        a=a.union(slope(w))
    # screw blocks for the base, sloped underneath so they print without supports
    for x,y in BAR_B:
        if y>220: b=box(x-5,y-5,BASE,x+5,YB-1,BASE+11)
        else:
            s=1 if x>0 else -1; xs=sorted((s*113,s*123.5))
            b=box(xs[0],y-5,BASE,xs[1],y+5,BASE+11).union(cq.Workplane('XY').polyline([(s*113,y+4.9),(s*123.5,y+4.9),(s*123.5,y+15.4)]).close().extrude(11).translate((0,0,BASE)))
        a=a.union(b)
    h=[cylz(x,y,BASE-1,BASE+7,INS3) for x,y in BAR_B]+[cylz(x,KNOB_Y,ZT-5,ZT+1,KNOB_HOLE) for x in KX]
    h+=[slope(cq.Workplane('XY').circle(INS25/2).extrude(7).translate((s*121.7,p,-6.5))) for s in(-1,1) for p in(6,66)]
    for x,z in WTIES: a=a.union(box(x-4,YB-WALL-4.5,z-2.5,x+4,YB-WALL+.1,z+2.5)).cut(box(x-2.3,YB-WALL-3,z-3,x+2.3,YB-WALL-.4,z+3))
    # back wall: Pi power and HDMI, USB and network sockets, audio jacks, headphones, volume, power button, expansion, vents
    y0,y1=YB-6,YB+1
    h+=[box(x-w/2,y0,11.3-t/2,x+w/2,y1,11.3+t/2) for x,w,t in((-0.2,13.5,9),(-14.8,12.5,8.5),(-28.2,12.5,8.5))]
    for x in USB_X: h+=[box(x-7.7,y0,USB_Z-3.95,x+7.7,y1,USB_Z+3.95)]+[cyly(x+d,USB_Z,y0,y1,3.4) for d in(-15,15)]
    x,z=NET; h+=[box(x-8.2,y0,z-7.2,x+8.2,y1,z+7.2)]+[box(x+min(d*12,d*14.2),y0,z-1.7,x+max(d*12,d*14.2),y1,z+1.7) for d in(-1,1)]
    h+=[cyly(x,48,y0,y1,10) for x in(20,50,80)]+[cyly(-8,38,y0,y1,12.2)]
    h+=[cyly(76,28,y0,y1,6.4),cyly(107,47,y0,y1,KNOB_HOLE)]
    h+=[box(95.5,y0,8.6,104.5,y1,14.8),box(89.7,y0,21,110.3,y1,30.3)]
    h+=[box(-74+7*i,y0,24,-71+7*i,y1,42) for i in range(7)]+[box(-113.5+7*i,y0,67,-110.5+7*i,y1,79) for i in range(33)]
    return cut(a,h).cut(cyly(76,28,YB-WALL-1,YB-1.5,11.5))   # wall thinned to 1.5 round the headphone jack: its thread is short

def pi_holes():  # board edges: x -74..11, y 177.6..233.6, turned so power faces the back
    r,b=11.0,232.9; return [(r-3.5,b-3.5),(r-61.5,b-3.5),(r-3.5,b-52.5),(r-61.5,b-52.5)]
CODEC=[(26.5,198),(84.5,198),(26.5,221),(84.5,221)]        # Codec Zero, 58 x 23
MUX=(24,166); MUXH=[(2.54,2.54),(2.54,17.8),(38.1,2.54),(38.1,17.78)]
ADS=(91.1,208.8); ADSH=[(2.54,2.54),(15.24,2.54),(2.54,22.86),(15.24,22.86)]
def small_posts():
    p=[(x+MUX[0],y+MUX[1]) for x,y in MUXH]+[(x+ADS[0],y+ADS[1]) for x,y in ADSH]
    return p
def pad_posts():
    P=[(x,y) for x in(-119.5,-60,0,60,119.5) for y in(28.6,41,71,86,101,131,143.4)]
    return P+[(x,y) for x in(-90,-30,30,90) for y in(41,71,101,131)]
def base():
    a=box(-W/2,0,0,W/2,YB,BASE).edges('|Z and <Y').fillet(6)
    a=add(a,[cylz(x,y,BASE-.1,PCB_Z,6) for x,y in pad_posts()])
    a=add(a,[cylz(x,FY,BASE-.1,10,8) for x in FRONT])
    a=add(a,[cylz(x,y,BASE-.1,8,6.5) for x,y in pi_holes()]+[cylz(x,y,BASE-.1,8,5.6) for x,y in small_posts()]+[cylz(x,y,BASE-.1,17,5.4) for x,y in CODEC])  # audio board stands taller: its screw terminal hangs underneath
    for x,y in TIES: a=a.union(box(x-4,y-2.5,BASE-.1,x+4,y+2.5,8)).cut(box(x-2.3,y-3,BASE+.4,x+2.3,y+3,BASE+3))
    h=[]; cs=[]
    for x,y in [(x,FY) for x in FRONT]+[(x,153.8) for x in REAR]+BAR_B:
        h+=[cylz(x,y,-1,11,3.4)]; cs+=[cq.Workplane('XY').circle(3.2).workplane(offset=1.8).circle(1.6).loft().translate((x,y,-.01))]
    h+=[cylz(x,y,1.2,9,INS25) for x,y in pi_holes()]+[cylz(x,y,1.2,9,2.1) for x,y in small_posts()]+[cylz(x,y,8,18,2.1) for x,y in CODEC]
    h+=[box(8,193,-1,23,218,4)]+[box(-64+7*i,186,-1,-61+7*i,222,4) for i in range(9)]
    a=cut(cut(a,h),cs)
    # rounded edge clearance: trim posts that touch the outer edge
    return a.intersect(box(-122.2,0,-1,122.2,YB,40).union(box(-W/2,0,-1,W/2,YB,BASE)))

def frame():
    a=box(-W/2,0,0,W/2,SLOPE,3).edges('|Z').fillet(2).faces('>Z').edges().chamfer(.6)
    a=a.cut(box(-VIEW_W/2,SLOPE/2-VIEW_H/2,-1,VIEW_W/2,SLOPE/2+VIEW_H/2,4).edges('|Z').fillet(1.5))
    a=cut(a,[cylz(s*121.7,p,-1,4,2.8) for s in(-1,1) for p in(6,66)])
    return cut(a,[cq.Workplane('XY').circle(1.3).workplane(offset=1.5).circle(2.65).loft().translate((s*121.7,p,1.71)) for s in(-1,1) for p in(6,66)])

OLED_Z=DECK_Z-DECK_T-OLED_GAP-2.5                 # underside of the small display boards: glass top is 2.5 above it
def button_bar():
    a=box(-122,2.8,10,122,25.2,12)
    h=[cylz(x,FY,9,13,3.5) for x in FRONT]
    for c in UC:
        a=add(a,[cylz(c+OL+x,3.9+y,11.9,OLED_Z-.05,4.6) for x in(2.54,30.48) for y in(2.41,18.92)])
        a=add(a,[box(c+BTN-7.1,14.5-7.1,11.9,c+BTN+7.1,14.5+7.1,14).cut(box(c+BTN-6.2,14.5-6.2,11,c+BTN+6.2,14.5+6.2,15))])
        h+=[cylz(c+OL+x,3.9+y,10.6,19,2.1) for x in(2.54,30.48) for y in(2.41,18.92)]
        h+=[box(c+BTN-7,14.5+q-1.4,9,c+BTN+7,14.5+q+1.4,12.01) for q in(-2.5,2.5)]
    return cut(a,h)
def cap(): return cylz(0,0,0,1.6,12.6).union(cylz(0,0,0,8,10).faces('>Z').edges().fillet(1)).cut(cylz(0,0,-.1,.6,7.4))

# ---- simplified stand-ins for the bought parts, for fit checks and pictures ----
def elastomer(ix,iy):
    x0,y0=-120+60*ix,26+60*iy
    a=box(x0+.1,y0+.1,19.4,x0+59.9,y0+59.9,20.9)
    return add(a,[box(x0+7.5+15*i-5,y0+7.5+15*j-5,20.8,x0+7.5+15*i+5,y0+7.5+15*j+5,30.9) for i in range(4) for j in range(4)])
def padboard(ix,iy):
    x0,y0=-120+60*ix,26+60*iy
    return box(x0+.02,y0+.02,PCB_Z,x0+59.98,y0+59.98,PCB_Z+1.57).union(box(x0+17.6,y0+25,PCB_Z-4.8,x0+29.5,y0+32.5,PCB_Z+.1))
def display():
    c=SLOPE/2
    a=box(-DISP_W/2,c-DISP_H/2,-6.1,DISP_W/2,c+DISP_H/2,-.1)
    return slope(a.union(box(-80,c-26,-13.5,80,c+26,-6)))
def encoder(x,y=KNOB_Y):
    zb=ZT-WALL-6.8
    a=box(x-12.7,y-12.7,zb-1.57,x+12.7,y+12.7,zb).union(box(x-6.2,y-6.2,zb-.1,x+6.2,y+6.2,ZT-WALL-.05)).union(cylz(x,y,ZT-WALL-.1,ZT+4,7)).union(cylz(x,y,ZT+3.9,zb+21.4,6))
    return a.union(box(x-3,y-12.6,zb-4.5,x+3,y-7.6,zb-1.5)).union(box(x-3,y+7.6,zb-4.5,x+3,y+12.6,zb-1.5))
def knob(x,y=KNOB_Y): return cylz(x,y,ZT+4.2,ZT+18.7,11.5).faces('>Z').edges().chamfer(1)
def pi5():
    x0,x1,y0,y1=-121.5,-36.5,176.9,232.9; z=8.02
    a=box(x0,y0,z,x1,y1,z+1.5)
    p=[box(-124.4,222.7-8,z+1.4,-103,222.7+8,z+15),box(-124.4,203.8-6.6,z+1.4,-107,203.8+6.6,z+17),box(-124.4,185.9-6.6,z+1.4,-107,185.9+6.6,z+17)]
    p+=[box(-47.7-4.5,225.3,z+1.4,-47.7+4.5,234.3,z+4.7),box(-62.3-3.6,226.3,z+1.4,-62.3+3.6,234.3,z+4.6),box(-75.7-3.6,226.3,z+1.4,-75.7+3.6,234.3,z+4.6)]
    p+=[box(-94.6,178.6,z+1.4,-43.8,183.7,z+10),box(-101,186,z+1.4,-44,222,z+13)]
    return add(a,p).translate((47.5,0,0))
def codec(): return box(-25,194.5,17.02,40,224.5,18.6).union(box(-18,195.5,18.5,33,200.5,27)).union(box(23,215,7.5,33.4,224,17.1)).union(box(-13,214,11.5,-3,227.5,17.1)).translate((48,0,0))
def smallboard(o,w,d): return box(o[0],o[1],8.02,o[0]+w,o[1]+d,12.5)
def jack(x): return cyly(x,48,YB-WALL-28,YB-WALL-.05,17).union(cyly(x,48,YB-WALL-.1,YB+8,9.4))
def volume():
    yb=YB-WALL-6.8; x,z=107,47
    a=box(x-12.7,yb-1.57,z-12.7,x+12.7,yb,z+12.7).union(box(x-6.2,yb-.1,z-6.2,x+6.2,YB-WALL-.05,z+6.2)).union(cyly(x,z,YB-WALL-.1,yb+21.4,6))
    return a.union(box(x-3,yb-4.5,z-12.6,x+3,yb-1.5,z-7.6)).union(box(x-3,yb-4.5,z+7.6,x+3,yb-1.5,z+12.6))
def phones(): return cyly(76,28,YB-1.5-23,YB+3,6).union(cyly(76,28,YB-1.5-16,YB-1.55,8))
def usb(x): return box(x-19.1,YB-WALL-6,USB_Z-5.95,x+19.1,YB-WALL-.05,USB_Z+5.95).union(box(x-9,YB-WALL-40,USB_Z-5.9,x+9,YB-WALL-5,USB_Z+5.9)).cut(box(x-6,YB-WALL-9,USB_Z-2.3,x+6,YB,USB_Z+2.3))
def net():
    x,z=NET; return box(x-16.7,YB-WALL-6,z-10.3,x+16.7,YB-WALL-.05,z+10.3).union(box(x-10,YB-WALL-28,z-10,x+10,YB-WALL-5,z+10)).cut(box(x-6,YB-WALL-10,z-5,x+6,YB,z+4))
def plugs(): return box(-107,196+18.7,11,-77.1,196+34.7,24).union(add(box(-107,196,11,-77.1,211,24),[box(-107,178,11,-77.1,193,24)]))   # USB and network plugs on the Pi
def oled(c):
    o=c+OL; return box(o,3.8,18.45,o+33,25.3,20.02).union(box(o+2.3,8.8,20,o+32.3,20.3,20.95)).union(box(o+27.9,11.8,15.4,o+32.8,17.8,18.5)).translate((0,0,OLED_Z-18.45))
def tact(c): return box(c+BTN-6,8.5,12.05,c+BTN+6,20.5,15.8).union(cylz(c+BTN,14.5,15.7,18.05,7))
def capp(c): return cap().translate((c+BTN,14.5,18.06))
def printed(): return dict(deck=deck(),bar=bar(),base=base(),frame=frame(),button_bar=button_bar(),button_cap=cap())
def fit_test():
    a=box(0,0,0,62,34,3); a=add(a,[cylz(44,8,2.9,10,8),cylz(55,8,2.9,10,7)])
    return cut(a,[box(4+15*i,2+15*j,-1,4+15*i+PAD_HOLE,2+15*j+PAD_HOLE,4) for i in(0,1) for j in(0,1)]+[cylz(44,25,-1,4,KNOB_HOLE),cylz(44,8,3.2,11,INS3),cylz(55,8,3.2,11,INS25),cylz(56,25,-1,4,6.4)])
def placed_frame(f): return slope(f)
def bought():
    d={}
    for i in range(4):
        for j in range(2): d[f'silicone{i}{j}']=elastomer(i,j); d[f'padboard{i}{j}']=padboard(i,j)
    d['display']=display(); d['pi5']=pi5(); d['codec']=codec(); d['mux']=smallboard(MUX,40.64,20.32)
    d['adc']=smallboard(ADS,17.78,25.4)
    for i,x in enumerate(KX): d[f'encoder{i}']=encoder(x); d[f'knob{i}']=knob(x)
    for i,x in enumerate((20,50,80)): d[f'jack{i}']=jack(x)
    d['net']=net(); d['plugs']=plugs()
    for i,x in enumerate(USB_X): d[f'usb{i}']=usb(x)
    d['volume']=volume(); d['phones']=phones(); d['pbutton']=cyly(-8,38,YB-WALL-20,YB+3,11.8)
    for i,c in enumerate(UC): d[f'oled{i}']=oled(c); d[f'switch{i}']=tact(c); d[f'cap{i}']=capp(c)
    return d
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True); p=printed()
    flat=dict(deck=p['deck'].rotate((0,0,0),(1,0,0),180),bar=p['bar'].rotate((0,0,0),(1,0,0),-90),base=p['base'],frame=p['frame'].rotate((0,0,0),(1,0,0),180),button_bar=p['button_bar'],button_cap=p['button_cap'],fit_test=fit_test())
    for k,v in flat.items():
        b=v.val().BoundingBox(); v=v.translate((-(b.xmin+b.xmax)/2,-(b.ymin+b.ymax)/2,-b.zmin))
        cq.exporters.export(v,f'{OUT}/visor_{k}.stl',tolerance=.05,angularTolerance=.2); cq.exporters.export(v,f'{OUT}/visor_{k}.step')
        print(k,'%.1f x %.1f x %.1f mm'%(b.xlen,b.ylen,b.zlen),'%.1f cm3'%(sum(s.Volume() for s in v.solids().vals())/1000),'solids',len(v.solids().vals()),'valid',v.val().isValid())
