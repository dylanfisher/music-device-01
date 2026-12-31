import json,view as V,visor_case as v,cadquery as cq
from view import *
A=V.A
A['cap_z']=A['cap0']
A['vknob']=v.cyly(107,47,241,255.5,11.5)
A['cooler']=v.box(-53.5,186,9.6,3.5,222,21)
A['pi_only']=v.pi5().cut(v.box(-54.5,185.5,9.8,4.1,222.5,40))
_g=(v.SCR-31.5,v.SCR-v.PAD_IN),(v.SCR+v.PAD_IN,v.SCR+31.5)
for k,s in(('foamL',-1),('foamR',1)): A[k]=v.slope(v.add(v.box(min(s*105,s*113),_g[0][0],-8,max(s*105,s*113),_g[0][1],-6.2),[v.box(min(s*105,s*113),_g[1][0],-8,max(s*105,s*113),_g[1][1],-6.2)]))
def ins(x,y,z): return v.cylz(x,y,z,z+5.7,4.6)
def scr(x,y,z,h=8): return v.cylz(x,y,z,z+h,3).union(v.cylz(x,y,z-1.7,z,6))
A['scr_f']=v.add(scr(-118.6,v.FY,-30),[scr(x,v.FY,-30) for x in v.FRONT[1:]]+[scr(x,153.8,-30) for x in v.REAR])
A['scr_b']=v.add(scr(-118,163,-30),[scr(x,y,-30) for x,y in v.BAR_B[1:]])
A['feet']=v.add(v.cylz(-105,30,-14,-8,12),[v.cylz(x,y,-14,-8,12) for x,y in((105,30),(-105,170),(105,215),(0,100))])
A['insd']=v.add(ins(v.FRONT[0],v.FY,-10),[ins(x,v.FY,-10) for x in v.FRONT[1:]]+[ins(x,153.8,-20) for x in v.REAR])
A['insb']=v.add(ins(*v.BAR_B[0],-16),[ins(x,y,-16) for x,y in v.BAR_B[1:]])
A['fscr']=v.slope(v.add(v.cylz(-v.FSX,v.FSY[0],34,42,2.4),[v.cylz(s*v.FSX,p,34,42,2.4) for s in(-1,1) for p in v.FSY]+[v.cylz(s*v.FSX,p,42,43.5,4.6) for s in(-1,1) for p in v.FSY]))
A['joints']=v.add(v.box(-61,51,16.6,-59,61,17.8),[v.box(x-1,y-5,16.6,x+1,y+5,17.8) for x in(-60,0,60) for y in(56,116)]+[v.box(x-5,85,16.6,x+5,87,17.8) for x in(-90,-30,30,90)])
M=(.60,.88,.77); W_=(1,1,1); L=(.90,.90,.90)
z=lambda d:(0,0,d)
def off(n): return (0,-v.S*n,v.C*n)
labels={}
def S(name,items,cam,pts=(),**k):
    p=scene(name,items,cam,**k); labels[name]=[(n,*p(q)) for n,q in pts]
allp=g('silicone')+g('display',col=D)+g('knob',col=D)+g('oled',col=D)+g('cap')+g('jack',col=D)+g('phones',col=D)+g('volume',col=D)+g('vknob',col=D)+g('pbutton',col=D)+g('pi5',col=L)+[(k,z(0),W_) for k in('deck','bar','base','frame')]
allp=[a for a in allp if a[0]!='cap_z']
S('front',allp,(-28,38),[('pads',(-60,60,31)),('screen',(-60,171,62)),('knobs',(KX0:=v.KX[2],v.KNOB_Y,v.ZT+18)),('buttons',(-47,v.ROW_Y,26)),('side',(-125,190,40))],zoom=.92)
S('back',allp+g('usb',col=D)+g('net',col=D),(152,28),[('power',(-0.2,237,11)),('button',(-8,240,38)),('usb',(-61,237,54)),('net',(-101,237,36.7)),('in',(20,245,48)),('outR',(50,245,48)),('outL',(80,245,48)),('exp',(100,237,25)),('vol',(107,255,47)),('phones',(76,241,28))],zoom=1.05)
FL=dict(flip=180)
S('s1a',[('deck',z(0),W_),('insd',z(0),M)],(20,40),flip=180,zoom=.95)
S('s1b',[('bar',z(0),W_),('insb',z(0),M)],(20,35),flip=180,zoom=.95)
S('s2',g('padboard',col=W_)+[('joints',z(0),M)],(12,58),flip=180,zoom=1.05)
S('s3',[('button_bar',z(0),W_)]+g('switch',z(26),M)+g('oled',z(26),M)+[(k,z(46),M) for k in('cap0','cap1','cap2','cap3')],(-22,38),zoom=1.15,size=(1500,800))
S('s4',[('base',z(0),W_),('pi_only',z(38),M),('cooler',z(72),M),('codec',z(38),M),('mux',z(38),M),('adc',z(38),M)],(-20,44),[('Pi 5',(-66,190,62)),('Cooler',(-25,204,94)),('Audio',(56,206,66)),('Hub',(44,176,51)),('Analog',(100,222,51))])
S('s5',[('base',z(0),W_),('pi5',z(0),L),('codec',z(0),L),('mux',z(0),L),('adc',z(0),L)]+g('padboard',z(30),M)+g('silicone',z(56),M)+[('button_bar',z(30),M)]+g('switch',z(30),M)+g('oled',z(30),M)+[(k,z(44),M) for k in('cap0','cap1','cap2','cap3')],(-24,34))
S('s6',[('base',z(0),W_),('pi5',z(0),L),('codec',z(0),L),('mux',z(0),L),('adc',z(0),L),('deck',z(52),M),('scr_f',z(0),M)]+g('silicone')+g('padboard')+[('button_bar',z(0),W_)]+g('oled',col=L)+[(k,z(0),W_) for k in('cap0','cap1','cap2','cap3')],(-26,22))
bk=['jack0','jack1','jack2','pbutton','volume','phones','usb0','usb1','usb2','net']; bk7=bk[:6]
S('s7',[('bar',z(0),W_)]+g('encoder',z(-66),M)+[(k,(0,-118,-6),M) for k in bk7]+g('knob',z(26),M),(-24,20),[('Knobs',(v.KX[1],v.KNOB_Y,v.ZT+36)),('Encoders',(v.KX[7],v.KNOB_Y,v.ZT-78)),('USB',(-101,82,48)),('Net',(-101,95,25)),('Jacks',(20,87,42)),('Volume',(107,100,43)),('Phones',(76,92,20)),('Power button',(-8,94,30))],zoom=1.0)
low=[('base',z(0),W_),('deck',z(0),W_)]+g('silicone')+[(k,z(0),W_) for k in('cap0','cap1','cap2','cap3')]+g('oled',col=L)
S('s8',low+[('pi5',z(0),L),('codec',z(0),L),('mux',z(0),L),('adc',z(0),L),('scr_b',z(0),M)]+[(k,z(70),M) for k in['bar','vknob']+bk+[f'encoder{i}' for i in range(8)]+[f'knob{i}' for i in range(8)]],(-30,24))
S('s9',low+[('bar',z(0),W_),('foamL',z(0),M),('foamR',z(0),M),('display',off(45),M),('frame',off(80),M),('fscr',off(62),M)]+g('knob',col=L)+g('encoder',col=L)+[('volume',z(0),L),('vknob',z(0),L),('phones',z(0),L)],(-34,30))
S('s10',[('base',z(0),W_),('deck',z(0),W_),('bar',z(0),W_),('feet',z(0),M)],(24,42),flip=180)
S('inside',[('base',z(0),W_),('pi5',z(0),L),('codec',z(0),L),('mux',z(0),L),('adc',z(0),L)]+g('padboard')+[('button_bar',z(0),W_)]+g('switch',col=L)+g('oled',col=L),(0,89.9),[('o',(0,0,0)),('x',(100,0,0)),('y',(0,200,0))],size=(1500,1420),zoom=1.12)
PK=lambda x:(1,.62,.45)
cutx=v.box(-29,-5,-20,-12,260,130)
C={'deck':W_,'bar':W_,'base':W_,'frame':W_,'display':(.35,.40,.42),'pi5':(.45,.78,.62),'usb2':(.62,.56,.88),'button_bar':W_,'encoder3':(.98,.80,.35),'knob3':(.35,.35,.35)}
C.update({f'padboard{i}{j}':(.45,.78,.62) for i in(1,) for j in(0,1)}); C.update({f'silicone{i}{j}':(.99,.93,.80) for i in(1,) for j in(0,1)}); C.update({'oled1':(.45,.78,.62)})
its=[]
for k,c in C.items():
    q=A[k].intersect(cutx)
    if q.vals(): A['cut_'+k]=q; its.append(('cut_'+k,z(0),c))
S('stack',its,(-90,0),[('screen',(-29,178,63)),('enc',(-29,v.KNOB_Y,v.ZT-9)),('knob',(-29,v.KNOB_Y,v.ZT+11)),('usb',(-29,214,54)),('cool',(-29,205,16)),('pi',(-29,190,8.8)),('hdmi',(-29,236,11.3)),('pads',(-29,86,26)),('board',(-29,60,18.6)),('space',(-29,60,10)),('feet',(-29,110,1.5))],size=(1700,800),zoom=1.1)
from PIL import Image,ImageChops
os_=__import__('os')
for n in labels:
    f=f'img/{n}.png'; a=Image.open(f).convert('RGB'); bx=ImageChops.difference(a,Image.new('RGB',a.size,(255,255,255))).getbbox(); m=26
    bx=(max(0,bx[0]-m),max(0,bx[1]-m),min(a.width,bx[2]+m),min(a.height,bx[3]+m)); c=a.crop(bx); c.quantize(64,dither=0).save(f'img/c_{n}.png',optimize=True)
    labels[n]=dict(size=c.size,pts=[(k,round((x*a.width-bx[0])/c.width,4),round((y*a.height-bx[1])/c.height,4)) for k,x,y in labels[n]])
json.dump(labels,open('img/labels.json','w'))
