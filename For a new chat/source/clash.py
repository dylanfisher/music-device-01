import visor_case as v, itertools
P=v.printed(); P['frame']=v.placed_frame(P['frame']); del P['button_cap']; B=v.bought(); A={**P,**B}
bb={k:x.val().BoundingBox() if len(x.vals())==1 else __import__('cadquery').Compound.makeCompound(x.vals()).BoundingBox() for k,x in A.items()}
def ov(a,b): return a.xmin<b.xmax-.01 and b.xmin<a.xmax-.01 and a.ymin<b.ymax-.01 and b.ymin<a.ymax-.01 and a.zmin<b.zmax-.01 and b.zmin<a.zmax-.01
n=0
for a,b in itertools.combinations(A,2):
    if ov(bb[a],bb[b]):
        n+=1; i=A[a].intersect(A[b]); vol=sum(s.Volume() for s in i.solids().vals()) if i.vals() else 0
        if vol>.05:
            q=__import__('cadquery').Compound.makeCompound(i.solids().vals()).BoundingBox()
            print(a,b,round(vol,2),[round(t,1) for t in(q.xmin,q.xmax,q.ymin,q.ymax,q.zmin,q.zmax)])
print('pairs checked',n)
