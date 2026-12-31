import trimesh,numpy as np
for k in 'deck bar base frame button_bar button_cap fit_test long_test'.split():
    m=trimesh.load(f'out/visor_{k}.stl'); n=m.face_normals; c=m.triangles_center
    d=(n[:,2]<-0.72)&(c[:,2]>.3); print(k,'watertight',m.is_watertight,'overhang area',round(m.area_faces[d].sum()))
    if d.any():
        sub=m.submesh([np.where(d)[0]],append=True)
        for g in sorted(trimesh.graph.connected_components(sub.face_adjacency,nodes=np.arange(len(sub.faces))),key=lambda g:-sub.area_faces[g].sum())[:9]:
            t=sub.triangles[g].reshape(-1,3); e=t.max(0)-t.min(0)
            print('   area %.0f size %s at %s'%(sub.area_faces[g].sum(),e.round(1),t.min(0).round(1)))
