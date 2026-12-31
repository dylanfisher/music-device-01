import view as V,visor_case as v,cadquery as cq,vtk,numpy as np,math,json
from PIL import Image,ImageChops
A=V.A
def slab(w,d,h,r,z=0,c=.6):
    return cq.Workplane('XY').rect(w,d).extrude(h).edges('|Z').fillet(r).faces('>Z').edges().fillet(c).translate((0,0,z))
def mv(o,x,y,a=0): return o.rotate((0,0,0),(0,0,1),a).translate((x,y,0))
A['vknob']=v.cyly(107,47,241,255.5,11.5)
KX,KY=-4,-92
A['p_kb']=mv(slab(278.9,114.9,6,9),KX,KY)
rows=[[1]*14,[1]*13+[1.55],[1.55]+[1]*13,[1.85]+[1]*11+[1.75],[2.35]+[1]*10+[2.3],[1,1,1,1.28,5.3,1.28,1,1,1,1]]; ks=[]
for j,r in enumerate(rows):
    u=(266-2.7*(len(r)-1))/sum(r); x=-133
    for k in r: ks.append(cq.Workplane('XY').rect(u*k,15.6).extrude(2).edges('|Z').fillet(2).translate((x+u*k/2+KX,46-j*18.35+KY,6))); x+=u*k+2.7
A['p_keys']=cq.Workplane(obj=cq.Compound.makeCompound([k.val() for k in ks]))
PX,PY,PA=-186,62,8
A['p_phone']=mv(slab(71.9,150,8.7,11.5),PX,PY,PA); A['p_glass']=mv(slab(67.6,145.7,.3,9.4,8.65,.1),PX,PY,PA)
MX,MY=196,132
body=cq.Workplane('XZ').polyline([(0,0),(37,0),(41,5),(41,95),(38,95),(38,12),(0,12)]).close().revolve(360,(0,0,0),(0,1,0))
A['p_mug']=mv(body,MX,MY); A['p_coffee']=mv(cq.Workplane('XY').circle(37.9).extrude(1).translate((0,0,82)),MX,MY)
A['table']=cq.Workplane('XY').box(1500,1500,22,centered=False).edges('|Z').fillet(26).translate((-272,-196,-22.5))
# mouse 113.5 x 57.1 x 21.6
def mouse(x0,y0,a):
    P=vtk.vtkPoints(); C=vtk.vtkCellArray(); n,m=96,26; se=lambda t,e:math.copysign(abs(t)**e,t); ca,sa=math.cos(a),math.sin(a)
    for j in range(m+1):
        f=j/m*math.pi/2
        for i in range(n):
            t=i/n*2*math.pi; r=se(math.cos(f),.8); x=28.55*r*se(math.cos(t),.72); y=56.75*r*se(math.sin(t),.72); z=2.5+19.1*se(math.sin(f),.75); P.InsertNextPoint(x0+x*ca-y*sa,y0+x*sa+y*ca,z)
    for j in range(m):
        for i in range(n):
            q=[j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i]; C.InsertNextCell(4); [C.InsertCellPoint(k) for k in q]
    d=vtk.vtkPolyData(); d.SetPoints(P); d.SetPolys(C); return d
V.M['p_mouse']=mouse(192,-86,-.12); A['p_mouse']=None
def handle():
    import cables; a=math.radians(-32); q=cables.curve([(39,0,81),(52,0,82),(65,0,74),(69,0,56),(65,0,38),(53,0,26),(39,0,24)],12); P=vtk.vtkPoints(); L=vtk.vtkCellArray(); L.InsertNextCell(len(q))
    for k,(x,_,z) in enumerate(q): P.InsertNextPoint(MX+x*math.cos(a),MY+x*math.sin(a),z); L.InsertCellPoint(k)
    d=vtk.vtkPolyData(); d.SetPoints(P); d.SetLines(L); t=vtk.vtkTubeFilter(); t.SetInputData(d); t.SetRadius(5); t.SetNumberOfSides(40); t.Update(); g=vtk.vtkTriangleFilter(); g.SetInputConnection(t.GetOutputPort()); g.Update(); return g.GetOutput()
V.M['p_handle']=handle(); A['p_handle']=None
def draw(name,items,az,el,size,scale,focal):
    ren=vtk.vtkRenderer(); ren.SetBackground(1,1,1); win=vtk.vtkRenderWindow(); win.SetOffScreenRendering(1); win.SetMultiSamples(8); win.SetSize(*size); win.AddRenderer(ren)
    for k,col,lw,lc,fa in items:
        pd=V.get(k); n=vtk.vtkPolyDataNormals(); n.SetInputData(pd); n.SplittingOn(); n.SetFeatureAngle(25 if k not in('p_mouse','p_handle') else 80); n.ConsistencyOn(); m=vtk.vtkPolyDataMapper(); m.SetInputConnection(n.GetOutputPort()); m.ScalarVisibilityOff(); m.SetResolveCoincidentTopologyToPolygonOffset(); a=vtk.vtkActor(); a.SetMapper(m); p=a.GetProperty(); p.SetColor(*[min(1,c) for c in col]); p.SetAmbient(.74 if col[0]<=1 else (.92 if k=='table' else .82)); p.SetDiffuse(.28 if col[0]<=1 else .2); ren.AddActor(a)
        cl=vtk.vtkCleanPolyData(); cl.SetInputData(pd)
        for f,w in((0,lw),(1,lw*1.5)):
            if f==0: e=vtk.vtkFeatureEdges(); e.SetFeatureAngle(fa); e.ColoringOff(); e.ManifoldEdgesOff(); e.NonManifoldEdgesOff(); e.BoundaryEdgesOn(); e.FeatureEdgesOn()
            else: e=vtk.vtkPolyDataSilhouette(); e.SetCamera(ren.GetActiveCamera()); e.SetEnableFeatureAngle(0)
            e.SetInputConnection(cl.GetOutputPort()); em=vtk.vtkPolyDataMapper(); em.SetInputConnection(e.GetOutputPort()); em.ScalarVisibilityOff(); ea=vtk.vtkActor(); ea.SetMapper(em); q=ea.GetProperty(); q.SetColor(*lc); q.SetLineWidth(w); q.LightingOff(); ren.AddActor(ea)
    c=ren.GetActiveCamera(); c.ParallelProjectionOn(); az,el=math.radians(az),math.radians(el); d=2500; c.SetFocalPoint(*focal); c.SetPosition(focal[0]+d*math.cos(el)*math.sin(az),focal[1]-d*math.cos(el)*math.cos(az),focal[2]+d*math.sin(el)); c.SetViewUp(0,0,1); c.SetParallelScale(scale); ren.ResetCameraClippingRange(); win.Render()
    w=vtk.vtkWindowToImageFilter(); w.SetInput(win); w.ReadFrontBufferOff(); o=vtk.vtkPNGWriter(); o.SetFileName(f'img/{name}.png'); o.SetInputConnection(w.GetOutputPort()); o.Write()
    L={}
    for k,p in dict(visor=(-125,20,14),keyboard=(-60,-92,8),mouse=(192,-86,22),phone=(PX,PY-20,9),mug=(MX-14,MY-40,40)).items():
        ren.SetWorldPoint(*p,1); ren.WorldToDisplay(); x,y,_=ren.GetDisplayPoint(); L[k]=(x/size[0],1-y/size[1])
    return L
K=(.06,.06,.06); G=(.5,.53,.54); W=(1,1,1)
it=[('table',(1.13,1.13,1.13),1.3,(.62,.65,.66),40)]
for k in('p_kb','p_keys','p_phone','p_handle','p_mug','p_mouse'): it.append((k,(1.04,1.04,1.04),1.5,G,30 if k not in('p_mouse','p_handle') else 170))
it+=[('p_glass',(.90,.915,.92),1.2,G,30),('p_coffee',(.60,.62,.63),1.2,G,30)]
S=[('deck',(.93,.94,.94)),('bar',(.93,.94,.94)),('base',(.93,.94,.94)),('frame',W)]+[(k,W) for k in A if k.startswith('silicone')]+[(k,(.24,.27,.28)) for k in A if k.startswith(('knob','display','oled'))]+[(k,(.24,.27,.28)) for k in('cap0','cap1','cap2','cap3')]
it+=[(k,c,2.3,K,28) for k,c in S]
L=draw('scale',it,-33,34,(2000,1320),232,(6,62,34)); json.dump(L,open('img/scale.json','w'))
Image.open('img/scale.png').convert('L').quantize(48,dither=0).save('img/c_scale.png',optimize=True)
