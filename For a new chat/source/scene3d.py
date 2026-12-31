import json,base64,numpy as np,cadquery as cq,visor_case as v,cables as c
P={k:x for k,x in v.printed().items() if k!='button_cap'}; P['frame']=v.placed_frame(P['frame']); B=v.bought(); B.pop('plugs')
B['vknob']=v.cyly(107,47,241,255.5,11.5)
G={'base':('base',),'deck':('deck',),'back':('bar',),'frame':('frame',),'bar2':('button_bar',),
 'pads':[k for k in B if k.startswith('padboard')],'rubber':[k for k in B if k.startswith('silicone')],'pi':['pi5'],'codec':['codec'],'hub':['mux'],'adc':['adc'],
 'screen':['display'],'enc':[k for k in B if k.startswith('encoder')]+['volume'],'knobs':[k for k in B if k.startswith('knob')]+['vknob'],
 'jacks':[k for k in B if k.startswith(('jack','phones','pbutton'))],'usb':[k for k in B if k.startswith('usb')]+['net'],'oled':[k for k in B if k.startswith('oled')],'sw':[k for k in B if k.startswith(('switch','cap'))]}
A={**P,**B}; out={}
for g,ks in G.items():
    V=[];T=[]
    for k in ks:
        x=A[k]; s=x.val() if len(x.vals())==1 else cq.Compound.makeCompound(x.vals()); p,t=s.copy().tessellate(.12,.35); o=len(V); V+=[q.toTuple() for q in p]; T+=[[a+o for a in q] for q in t]
    a=np.round(np.array(V)*100).astype('<i2'); assert abs(np.array(V)*100).max()<32767; i=np.array(T).astype('<u2'); assert len(V)<65536
    out[g]=[base64.b64encode(a.tobytes()).decode(),base64.b64encode(i.tobytes()).decode()]
cab=[dict(n=k['name'],s=k['sys'],c=k['col'],r=k['r'],b=k['buy'],w=k.get('ribbon',0),l=round(float(c.L(c.at(k)))),p=[[round(q,1) for q in p] for p in k['pts']]) for k in c.C]
json.dump(dict(g=out,c=cab,lift=c.LIFT.tolist(),ties=v.TIES,wties=v.WTIES),open('scene.json','w'),separators=(',',':'))
import os; print(os.path.getsize('scene.json'),{k:len(x[0]) for k,x in out.items()})
