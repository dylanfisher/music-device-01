# can the back section (with everything mounted in it) be lowered straight down over the base and its boards?
import visor_case as v, cadquery as cq
B=v.bought(); bar=v.bar(); mv=[bar]+[B[k] for k in B if k.startswith(('encoder','jack','display','volume','phones','pbutton','usb','net'))]
fx=[v.base(),v.deck()]+[B[k] for k in('pi5','codec','mux','adc','plugs')]
bad=0
for dz in map(float,__import__("sys").argv[1:] or (0,2,5,8,12,18,25,40,60)):
    for m in mv:
        q=m.translate((0,0,dz))
        for f in fx:
            i=q.intersect(f); vol=sum(s.Volume() for s in i.solids().vals()) if i.vals() else 0
            if vol>.3: bad+=1; print('hits at',dz,round(vol,1))
print('drop test hits:',bad)
