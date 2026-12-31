import numpy as np, itertools, cables as c
Q=[(k,c.at(k)) for k in c.C]
for (a,p),(b,q) in itertools.combinations(Q,2):
    if a['r']<1.4 and b['r']<1.4: continue
    p=p[8:-8]; q=q[8:-8]
    if len(p)<2 or len(q)<2: continue
    d=np.linalg.norm(p[:,None]-q[None],axis=2); m=d.min(); 
    if m<(a['r']+b['r'])*.75: i,j=np.unravel_index(d.argmin(),d.shape); print(a['name'],'|',b['name'],round(m,1),p[i].round())
