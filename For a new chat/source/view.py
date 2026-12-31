# line-art renderer: exploded steps drawn as black outlines on white, via VTK
import visor_case as v, vtk, cadquery as cq, sys, math, os
P=v.printed(); P['frame']=v.placed_frame(P['frame']); P.pop('button_cap'); B=v.bought()
A={**P,**B}
def mesh(w):
    c=w.val() if len(w.vals())==1 else cq.Compound.makeCompound(w.vals()); c=c.copy(); pts,tri=c.tessellate(.02,.18)
    p=vtk.vtkPoints(); [p.InsertNextPoint(q.x,q.y,q.z) for q in pts]; ca=vtk.vtkCellArray()
    for t in tri:
        ca.InsertNextCell(3); [ca.InsertCellPoint(i) for i in t]
    d=vtk.vtkPolyData(); d.SetPoints(p); d.SetPolys(ca); return d
M={}
def get(k):
    if k not in M:
        M[k]=mesh(A[k])
    return M[k]
def scene(name,items,cam,size=(1500,1000),zoom=1,focal=None,flip=None,extra=()):
    ren=vtk.vtkRenderer(); ren.SetBackground(1,1,1); win=vtk.vtkRenderWindow(); win.SetOffScreenRendering(1); win.SetMultiSamples(8); win.SetSize(*size); win.AddRenderer(ren)
    for it in items:
        k,off,col=it[0],it[1],it[2]; pd=get(k); t=vtk.vtkTransform(); t.Translate(*off)
        if flip: t.PostMultiply(); t.RotateX(flip)
        n=vtk.vtkPolyDataNormals(); n.SetInputData(pd); n.SplittingOn(); n.SetFeatureAngle(25); n.ConsistencyOn()
        m=vtk.vtkPolyDataMapper(); m.SetInputConnection(n.GetOutputPort()); m.ScalarVisibilityOff(); m.SetResolveCoincidentTopologyToPolygonOffset()
        a=vtk.vtkActor(); a.SetMapper(m); a.SetUserTransform(t); pr=a.GetProperty(); pr.SetColor(*col); pr.SetAmbient(.72); pr.SetDiffuse(.3); pr.SetSpecular(0); ren.AddActor(a)
        cl=vtk.vtkCleanPolyData(); cl.SetInputData(pd); e=vtk.vtkFeatureEdges(); e.SetInputConnection(cl.GetOutputPort()); e.SetFeatureAngle(28); e.ColoringOff(); e.ManifoldEdgesOff(); e.NonManifoldEdgesOff(); e.BoundaryEdgesOn(); e.FeatureEdgesOn()
        em=vtk.vtkPolyDataMapper(); em.SetInputConnection(e.GetOutputPort()); em.ScalarVisibilityOff(); ea=vtk.vtkActor(); ea.SetMapper(em); ea.SetUserTransform(t); ea.GetProperty().SetColor(.08,.08,.08); ea.GetProperty().SetLineWidth(2.0); ea.GetProperty().LightingOff(); ren.AddActor(ea)
        sil=vtk.vtkPolyDataSilhouette(); tf=vtk.vtkTransformPolyDataFilter(); tf.SetInputConnection(cl.GetOutputPort()); tf.SetTransform(t); sil.SetInputConnection(tf.GetOutputPort()); sil.SetCamera(ren.GetActiveCamera()); sil.SetEnableFeatureAngle(0)
        sm=vtk.vtkPolyDataMapper(); sm.SetInputConnection(sil.GetOutputPort()); sm.ScalarVisibilityOff(); sa=vtk.vtkActor(); sa.SetMapper(sm); sa.GetProperty().SetColor(.05,.05,.05); sa.GetProperty().SetLineWidth(3); sa.GetProperty().LightingOff(); ren.AddActor(sa)
    c=ren.GetActiveCamera(); c.ParallelProjectionOn(); f=focal or (0,118,40); az,el=map(math.radians,cam); d=900
    c.SetFocalPoint(*f); c.SetPosition(f[0]+d*math.cos(el)*math.sin(az),f[1]-d*math.cos(el)*math.cos(az),f[2]+d*math.sin(el)); c.SetViewUp(0,0,1) if el<1.5 else c.SetViewUp(0,1,0)
    if not focal: ren.ResetCamera()
    ren.ResetCameraClippingRange()
    if not focal: c.Zoom(zoom*1.25)
    else: c.SetParallelScale(zoom)
    win.Render(); w2=vtk.vtkWindowToImageFilter(); w2.SetInput(win); w2.ReadFrontBufferOff(); w=vtk.vtkPNGWriter(); os.makedirs('img',exist_ok=True); w.SetFileName(f'img/{name}.png'); w.SetInputConnection(w2.GetOutputPort()); w.Write()
    def proj(p):
        ren.SetWorldPoint(*p,1); ren.WorldToDisplay(); x,y,_=ren.GetDisplayPoint(); return round(x/size[0],4),round(1-y/size[1],4)
    proj.keep=(win,ren); return proj
WH=(1,1,1); G=(.86,.86,.86); D=(.55,.55,.55); HL=(1,.80,.28)
def g(prefix,off=(0,0,0),col=WH): return [(k,off,col) for k in A if k.startswith(prefix)]
if __name__=='__main__':
    allp=g('silicone')+g('display',col=D)+g('knob',col=D)+g('oled',col=D)+g('cap')+g('jack',col=D)+g('phones',col=D)+g('volume',col=D)+g('pbutton',col=D)+g('pi5',col=G)+[(k,(0,0,0),WH) for k in('deck','bar','base','frame')]
    scene('front',allp,(-28,38)); scene('back',allp,(150,30))
