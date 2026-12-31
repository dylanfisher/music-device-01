"""Visor synth case. All sizes in mm. X = left/right, Y = front(0) to back, Z = up from the desk side.
Change the numbers in this block after measuring your parts, then run:  python3 visor_case.py"""
import cadquery as cq, math, sys, os
W=250.0; WALL=2.5; BASE=3.0
DECK_Z=24.0; DECK_T=3.0; DECK_D=150.7           # low part that holds the pads
Y0=151.0; YB=237.0; SLOPE=85.4                    # slanted face starts at Y0, back wall ends at YB. SLOPE fits the 68 mm glass, a screw strip below it, and room for the knob plugs above it
DISP_W=240.5; DISP_H=68.0; DISP_EDGE=8.0          # display glass from Waveshare's drawing (both +-0.1), and gap behind it: 6.45 display + 2 mm foam squeezed to 1.55
DISP_GAP=(1.0,0.4)                                # space beside the glass, and above and below it. Wide at the sides because PETG can shrink 1 to 2 mm over this length
SCR=40.7                                          # middle of the glass, measured up the slope
PAD_IN=24.5; PAD_X=104.0                          # foam goes only above and below this distance from the middle: a delicate flat circuit sits between
VIEW_W=220.2; VIEW_H=55.9                         # opening you look through: picture is 218.9 x 54.7, black glass round it
PAD_HOLE=11.0; KNOB_HOLE=7.4; KNOB_PITCH=27.36; KNOB_Y=213.0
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
ROW_Y=13.65                                       # front row middle: the lit part of the small displays is 0.85 in front of their board's middle
USB_CUT=(18.0,9.4); USB_FL=(38.9,12.5)            # USB opening (room for a plug's body) and pocket for the socket's 38.3 x 11.9 flange
BTN=0.0; OL=BHOLE/2+GAP+WIN/2-19                  # button and small display board, measured from the button
FRONT=[-118.6,-59.2,0.15,59.5,118.6]; REAR=[-90,0,90]; FY=6.5      # front screws sit near the edge, clear of the small screens' plugs
TIES=[(-100,161),(-48,161),(-20,161),(15,161),(76,161)]; WTIES=[(-41,63.5),(35,63.5),(65,63.5)]   # cable tie loops: base, and back wall
BAR_B=[(-118,163),(-118,230),(17,230),(60,230),(118,230),(118,166)]
USB_X=[-101,-61,-21]; USB_Z=54.0; NET=(-101,36.7)    # panel sockets on the back wall (Adafruit 908 and 909)

FSX=117.0; FSY=(3.2,80.3)                         # frame screws: from the middle, and up the slope
def tabring(r=(5.4,7.8)): return cq.Workplane('XY').circle(r[1]).circle(r[0]).extrude(1.2)   # groove for the small tab on the knob's front face
def deck():
    a=box(-W/2,0,BASE,W/2,DECK_D,DECK_Z).edges('|Z and <Y').fillet(6).faces('>Z').edges('<Y or <X or >X').chamfer(1)
    a=a.cut(box(-W/2+WALL,WALL,BASE,W/2-WALL,DECK_D,DECK_Z-DECK_T))
    a=add(a,[cylz(x,FY,12.2,DECK_Z-DECK_T+.1,7.6) for x in FRONT])
    a=add(a,[prism([(147,DECK_Z),(149.5,DECK_Z),(149.5,22),(158,13.5),(158,BASE),(147,BASE)],x-7,x+7) for x in REAR])
    h=[box(x-PAD_HOLE/2,y-PAD_HOLE/2,20,x+PAD_HOLE/2,y+PAD_HOLE/2,25) for x in PADX for y in PADY]
    h+=[cylz(x,FY,12,18.5,INS3) for x in FRONT]+[cylz(x,153.8,BASE,BASE+7,INS3) for x in REAR]
    for c in UC: h+=[cylz(c+BTN,ROW_Y,20,25,BHOLE),box(c+OL+19-WIN/2,ROW_Y-WIN_H/2,20,c+OL+19+WIN/2,ROW_Y+WIN_H/2,25)]
    a=cut(a,h)
    # slope the window sides 45 degrees, so the small displays can be read from the front
    z=DECK_Z-DECK_T+WIN_LIP; d=DECK_Z+.1-z
    for c in UC: a=a.cut(cq.Workplane('XY').rect(WIN,WIN_H).workplane(offset=d).rect(WIN+2*d,WIN_H+2*d).loft(combine=True).translate((c+OL+19,ROW_Y,z)))
    return a

def bar():
    prof=[(Y0,BASE),(Y0,DECK_Z),(YT,ZT),(YB,ZT),(YB,BASE)]
    inn=[(Y0-1,BASE-1),(Y0-1,DECK_Z-2),(Y0+3,DECK_Z-2),(YT+1.5,ZT-WALL),(YB-WALL,ZT-WALL),(YB-WALL,BASE-1)]
    a=prism(prof,-W/2,W/2).cut(prism(inn,-W/2+WALL,W/2-WALL))
    a=a.cut(prism([(Y0-2,BASE-1),(Y0-2,DECK_Z+.5),face(1,3),face(1,-6),(Y0+1,BASE-1)],-W/2+WALL,W/2-WALL))
    # posts beside the display, then the opening for it
    for s in(-1,1):
        x0,x1=sorted((s*118.5,s*124)); a=a.union(prism([face(0,0),face(SLOPE,0),face(SLOPE,-9),face(0,-9)],x0,x1))
    gx=DISP_W/2+DISP_GAP[0]; g0=SCR-DISP_H/2-DISP_GAP[1]; g1=SCR+DISP_H/2+DISP_GAP[1]
    a=a.cut(slope(box(-gx,g0,-10,gx,g1,1)))
    a=a.cut(slope(box(-112.5,-8,-7,112.5,g0+1,1)))   # open below the glass: a strip here would have to print as a 225 mm bridge
    t=face(g1,-2.5); q=ZT-WALL-t[1]   # fill behind the strip above the glass, so it prints at 45 degrees
    a=a.union(prism([face(g1,0),t,(t[0]+q,ZT-WALL+.01),(YT+2,ZT-1),face(SLOPE-1,0)],-W/2+WALL-.1,W/2-WALL+.1))
    # corner blocks for the frame screws, above and below the glass
    for s in(-1,1):
        for q0,q1 in((0,g0),(g1,SLOPE)):
            a=a.union(slope(cq.Workplane('XZ').polyline([(s*123,0),(s*112.5,0),(s*112.5,-7),(s*123,-17.5)]).close().extrude(-(q1-q0)).translate((0,q0,0))))
    # four small ledges behind the display corners (foam goes here), clear of the display's flat circuit
    for s in(-1,1):
        for q0,q1 in((g0,SCR-PAD_IN),(SCR+PAD_IN,g1)):
            w=cq.Workplane('XZ').polyline([(s*123,-DISP_EDGE),(s*PAD_X,-DISP_EDGE),(s*123,-DISP_EDGE-123+PAD_X)]).close().extrude(-(q1-q0)).translate((0,q0,0))
            a=a.union(slope(w))
    # screw blocks for the base, sloped underneath so they print without supports
    for x,y in BAR_B:
        if y>220: b=box(x-5,y-5,BASE,x+5,YB-1,BASE+11)
        else:
            s=1 if x>0 else -1; xs=sorted((s*113,s*123.5))
            b=box(xs[0],y-5,BASE,xs[1],y+5,BASE+11).union(cq.Workplane('XY').polyline([(s*113,y+4.9),(s*123.5,y+4.9),(s*123.5,y+15.4)]).close().extrude(11).translate((0,0,BASE)))
        a=a.union(b)
    h=[cylz(x,y,BASE-1,BASE+7,INS3) for x,y in BAR_B]+[cylz(x,KNOB_Y,ZT-5,ZT+1,KNOB_HOLE) for x in KX]
    h+=[slope(cq.Workplane('XY').circle(INS25/2).extrude(7).translate((s*FSX,p,-6.5))) for s in(-1,1) for p in FSY]
    for x,z in WTIES: a=a.union(box(x-4,YB-WALL-4.5,z-2.5,x+4,YB-WALL+.1,z+2.5)).cut(box(x-2.3,YB-WALL-3,z-3,x+2.3,YB-WALL-.4,z+3))
    # back wall: Pi power and HDMI, USB and network sockets, audio jacks, headphones, volume, power button, expansion, vents
    y0,y1=YB-6,YB+1
    h+=[box(x-w/2,y0,11.3-t/2,x+w/2,y1,11.3+t/2) for x,w,t in((-0.2,13.5,9),(-14.8,12.5,8.5),(-28.2,12.5,8.5))]
    for x in USB_X: h+=[box(x-USB_CUT[0]/2,y0,USB_Z-USB_CUT[1]/2,x+USB_CUT[0]/2,y1,USB_Z+USB_CUT[1]/2)]+[cyly(x+d,USB_Z,y0,y1,3.4) for d in(-15,15)]
    x,z=NET; h+=[box(x-8.2,y0,z-7.2,x+8.2,y1,z+7.2)]+[box(x+min(d*10.4,d*14.2),y0,z-1.7,x+max(d*10.4,d*14.2),y1,z+1.7) for d in(-1,1)]   # screws are 24 to 25 apart and 2.9 thick
    h+=[cyly(x,48,y0,y1,10) for x in(20,50,80)]+[cyly(-8,38,y0,y1,12.2)]
    h+=[cyly(76,28,y0,y1,6.4),cyly(107,47,y0,y1,KNOB_HOLE)]
    h+=[tabring().translate((x,KNOB_Y,ZT-WALL-.01)) for x in KX]+[tabring().rotate((0,0,0),(1,0,0),-90).translate((107,YB-WALL-.01,47))]
    h+=[box(95.5,y0,8.6,104.5,y1,14.8),box(89.7,y0,21,110.3,y1,30.3)]
    h+=[box(-74+7*i,y0,24,-71+7*i,y1,42) for i in range(7)]+[box(-113.5+7*i,y0,67,-110.5+7*i,y1,79) for i in range(33)]
    a=cut(a,h)
    for x in USB_X: a=a.cut(box(x-USB_FL[0]/2,y0,USB_Z-USB_FL[1]/2,x+USB_FL[0]/2,YB-WALL+1,USB_Z+USB_FL[1]/2))   # the sockets sit 1 mm into the wall, so plugs reach further in
    return a.cut(cyly(76,28,YB-WALL-1,YB-1.5,11.5))   # wall thinned to 1.5 round the headphone jack: its thread is short

def pi_holes():  # board edges: x -74..11, y 177.6..233.6, turned so power faces the back
    r,b=11.0,232.9; return [(r-3.5,b-3.5),(r-61.5,b-3.5),(r-3.5,b-52.5),(r-61.5,b-52.5)]
CODEC=[(26.5,198),(84.5,198),(26.5,221),(84.5,221)]        # Codec Zero, 58 x 23
MUX=(24,166); MUXH=[(2.54,2.54),(2.54,17.8),(38.1,2.54),(38.1,17.78)]
ADS=(91.1,208.8); ADSH=[(2.54,2.54),(15.24,2.54),(2.54,22.86),(15.24,22.86)]
def small_posts():
    p=[(x+MUX[0],y+MUX[1]) for x,y in MUXH]+[(x+ADS[0],y+ADS[1]) for x,y in ADSH]
    return p
def pad_posts():
    y1=[c+d for c in(56,116) for d in(-10.5,19.5)]    # clear of the eight holes per pad board that the silicone's pegs sit in (15 mm from each board's middle)
    P=[(x,y) for x in(-119.5,-60,0,60,119.5) for y in(28.6,86,143.4,*y1)]
    return P+[(x,y) for x in(-90,-30,30,90) for y in y1]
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
    a=a.cut(box(-VIEW_W/2,SCR-VIEW_H/2,-1,VIEW_W/2,SCR+VIEW_H/2,4).edges('|Z').fillet(1.5))
    a=cut(a,[cylz(s*FSX,p,-1,4,2.8) for s in(-1,1) for p in FSY])
    return cut(a,[cq.Workplane('XY').circle(1.3).workplane(offset=1.5).circle(2.65).loft().translate((s*FSX,p,1.71)) for s in(-1,1) for p in FSY])

OLED_Z=DECK_Z-DECK_T-OLED_GAP-2.5                 # underside of the small display boards: glass top is 2.5 above it
def button_bar():
    a=box(-122,2.8,10,122,25.2,12)
    h=[cylz(x,FY,9,13,3.5) for x in FRONT]
    for c in UC:
        a=add(a,[cylz(c+OL+x,3.9+y,11.9,OLED_Z-.05,4.6) for x in(2.54,30.48) for y in(2.41,18.92)])
        a=add(a,[box(c+BTN-7.1,ROW_Y-7.1,11.9,c+BTN+7.1,ROW_Y+7.1,14).cut(box(c+BTN-6.2,ROW_Y-6.2,11,c+BTN+6.2,ROW_Y+6.2,15))])
        h+=[cylz(c+OL+x,3.9+y,10.6,19,2.1) for x in(2.54,30.48) for y in(2.41,18.92)]
        h+=[box(c+BTN-7.2,ROW_Y+q-1.4,9,c+BTN+7.2,ROW_Y+q+1.4,15) for q in(-2.5,2.5)]
    return cut(a,h)
def cap(): return cylz(0,0,0,3.2,12.6).union(cylz(0,0,0,9.2,10).faces('>Z').edges().fillet(1)).cut(cylz(0,0,-.1,1.2,7.5))   # deep recess and tall rim: it cannot slip off the switch

# ---- simplified stand-ins for the bought parts, for fit checks and pictures ----
def elastomer(ix,iy):
    x0,y0=-120+60*ix,26+60*iy
    a=box(x0+.1,y0+.1,19.4,x0+59.9,y0+59.9,20.9)
    return add(a,[box(x0+7.5+15*i-5,y0+7.5+15*j-5,20.8,x0+7.5+15*i+5,y0+7.5+15*j+5,30.9) for i in range(4) for j in range(4)])
def padboard(ix,iy):
    x0,y0=-120+60*ix,26+60*iy
    return box(x0+.02,y0+.02,PCB_Z,x0+59.98,y0+59.98,PCB_Z+1.57).union(box(x0+17.6,y0+27.4,PCB_Z-4.8,x0+29.5,y0+35.1,PCB_Z+.1))
def display():   # Waveshare 28982, from the maker's model: glass, metal body, board, flat circuit, power socket, posts, pins
    c=SCR; p=lambda x0,x1,y0,y1,n0,n1: box(x0,c+y0,n0,x1,c+y1,n1)
    a=add(p(-120.25,120.25,-34,34,-.7,0),[p(-113.45,117.85,-32.15,32.15,-6.45,-.6),p(-51.8,57.2,-32,32,-8.5,-6.4),p(-51.8,57.2,-32,32,-10.8,-8.4),
      p(88.3,118.8,-23.5,16.1,-7.75,-6.4),p(-43.3,-31.3,-31.8,-23.5,-15,-8.4),p(-29.3,-24.2,-31.5,-27.4,-17.6,-8.4)])
    return slope(add(a,[p(x,x+5.5,y,y+5.5,-16.5,-8.4) for x in(-39.05,18.95) for y in(-23.25,25.75)]))
def encoder(x,y=KNOB_Y):
    zb=ZT-WALL-6.5
    a=box(x-12.7,y-12.7,zb-1.57,x+12.7,y+12.7,zb).union(box(x-6.2,y-6.2,zb-.1,x+6.2,y+6.2,ZT-WALL-.05)).union(cylz(x,y,ZT-WALL-.1,ZT+4,7)).union(cylz(x,y,ZT+3.9,zb+21.5,6))
    return a.union(box(x-3,y-12.6,zb-4.5,x+3,y-7.6,zb-1.5)).union(box(x-3,y+7.6,zb-4.5,x+3,y+12.6,zb-1.5))
def knob(x,y=KNOB_Y): return cylz(x,y,ZT+4.2,ZT+18.7,11.5).faces('>Z').edges().chamfer(1)
def pi5():
    x0,x1,y0,y1=-121.5,-36.5,176.9,232.9; z=8.02
    a=box(x0,y0,z,x1,y1,z+1.5)
    p=[box(-124.4,222.7-8,z+1.4,-103,222.7+8,z+15),box(-124.4,203.8-6.6,z+1.4,-107,203.8+6.6,z+17),box(-124.4,185.9-6.6,z+1.4,-107,185.9+6.6,z+17)]
    p+=[box(-47.7-4.5,225.3,z+1.4,-47.7+4.5,234.3,z+4.7),box(-62.3-3.6,226.3,z+1.4,-62.3+3.6,234.3,z+4.6),box(-75.7-3.6,226.3,z+1.4,-75.7+3.6,234.3,z+4.6)]
    p+=[box(-94.6,178.6,z+1.4,-43.8,183.7,z+10),box(-100.5,183.8,z+1.4,-37,222,z+15.2)]
    return add(a,p).translate((47.5,0,0))
def codec(): return box(-25,194.5,17.02,40,224.5,18.6).union(box(-18,195.5,18.5,33,200.5,27)).union(box(23,215,7.5,33.4,224,17.1)).union(box(-13,214,11.5,-3,227.5,17.1)).translate((48,0,0))
def smallboard(o,w,d): return box(o[0],o[1],8.02,o[0]+w,o[1]+d,12.5)
def jack(x): return cyly(x,48,YB-WALL-26,YB-WALL-.05,19.1).union(cyly(x,48,YB-WALL-.1,YB+8,9.4))
def volume():
    yb=YB-WALL-6.5; x,z=107,47
    a=box(x-12.7,yb-1.57,z-12.7,x+12.7,yb,z+12.7).union(box(x-6.2,yb-.1,z-6.2,x+6.2,YB-WALL-.05,z+6.2)).union(cyly(x,z,YB-WALL-.1,yb+21.5,6))
    return a.union(box(x-3,yb-4.5,z-12.6,x+3,yb-1.5,z-7.6)).union(box(x-3,yb-4.5,z+7.6,x+3,yb-1.5,z+12.6))
def phones(): return cyly(76,28,YB-1.5-23,YB+3,6).union(cyly(76,28,YB-1.5-16,YB-1.55,8))   # M6 thread is 4.5 long
def usb(x): return box(x-19.15,YB-WALL-4.5,USB_Z-5.95,x+19.15,YB-WALL+.95,USB_Z+5.95).union(box(x-10.3,YB-WALL-30,USB_Z-5.9,x+10.3,YB-WALL-4,USB_Z+5.9)).cut(box(x-6,YB-WALL-9,USB_Z-2.3,x+6,YB,USB_Z+2.3))
def net():
    x,z=NET; return box(x-16.7,YB-WALL-6,z-10.3,x+16.7,YB-WALL-.05,z+10.3).union(box(x-10,YB-WALL-28,z-10,x+10,YB-WALL-5,z+10)).cut(box(x-6,YB-WALL-10,z-5,x+6,YB,z+4))
def plugs(): return box(-107,196+18.7,11,-77.1,196+34.7,24).union(add(box(-107,196,11,-77.1,211,24),[box(-107,178,11,-77.1,193,24)]))   # USB and network plugs on the Pi
def oled(c):
    o=c+OL; return box(o,3.8,18.45,o+33,25.3,20.02).union(box(o+2.3,8.8,20,o+32.3,20.3,20.95)).union(box(o+27.9,11.8,15.4,o+32.8,17.8,18.5)).translate((0,0,OLED_Z-18.45))
def tact(c): return box(c+BTN-6,ROW_Y-6,12.05,c+BTN+6,ROW_Y+6,15.8).union(cylz(c+BTN,ROW_Y,15.7,18.05,7.1)).union(add(box(c+BTN-6.46,ROW_Y-3,9.1,c+BTN-5.87,ROW_Y-2,12.3),[box(c+BTN+a,ROW_Y+b,9.1,c+BTN+a+.59,ROW_Y+b+1,12.3) for a,b in((5.87,-3),(5.87,2),(-6.46,2))]))
def capp(c): return cap().translate((c+BTN,ROW_Y,16.86))
def printed(): return dict(deck=deck(),bar=bar(),base=base(),frame=frame(),button_bar=button_bar(),button_cap=cap())
def fit_test():
    a=box(0,0,0,74,34,3); a=add(a,[cylz(44,8,2.9,10,8),cylz(55,8,2.9,10,7),cylz(66,8,2.9,10,5.4)])
    return cut(a,[box(4+15*i,2+15*j,-1,4+15*i+PAD_HOLE,2+15*j+PAD_HOLE,4) for i in(0,1) for j in(0,1)]+[cylz(44,25,-1,4,KNOB_HOLE),cylz(44,8,3.2,11,INS3),cylz(55,8,3.2,11,INS25),cylz(66,8,3.2,11,2.1),cylz(56,25,-1,4,6.4),cylz(67,25,-1,4,3.4)])
def long_test():   # full-width strip: do 16 pads in a row line up, and does the glass drop between the two end stops?
    a=box(-W/2,0,0,W/2,24,1.6); gx=DISP_W/2+DISP_GAP[0]
    a=add(a,[box(min(s*gx,s*W/2),0,1.5,max(s*gx,s*W/2),8,5) for s in(-1,1)])
    return cut(a,[box(x-PAD_HOLE/2,10.5,-1,x+PAD_HOLE/2,10.5+PAD_HOLE,3) for x in PADX])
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
    flat=dict(deck=p['deck'].rotate((0,0,0),(1,0,0),180),bar=p['bar'].rotate((0,0,0),(1,0,0),-90),base=p['base'],frame=p['frame'].rotate((0,0,0),(1,0,0),180),button_bar=p['button_bar'],button_cap=p['button_cap'],fit_test=fit_test(),long_test=long_test())
    for k,v in flat.items():
        b=v.val().BoundingBox(); v=v.translate((-(b.xmin+b.xmax)/2,-(b.ymin+b.ymax)/2,-b.zmin))
        cq.exporters.export(v,f'{OUT}/visor_{k}.stl',tolerance=.05,angularTolerance=.2); cq.exporters.export(v,f'{OUT}/visor_{k}.step')
        print(k,'%.1f x %.1f x %.1f mm'%(b.xlen,b.ylen,b.zlen),'%.1f cm3'%(sum(s.Volume() for s in v.solids().vals())/1000),'solids',len(v.solids().vals()),'valid',v.val().isValid())
