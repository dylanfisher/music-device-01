import view as V,cadquery as cq,visor_case as v,json
from PIL import Image,ImageChops
p=v.printed(); R=lambda k,a:p[k].rotate((0,0,0),(1,0,0),a) if a else p[k]
d=dict(deck=R('deck',180),bar=R('bar',-90),base=R('base',0),frame=R('frame',180),button_bar=R('button_bar',0),button_cap=R('button_cap',0),fit_test=v.fit_test(),long_test=v.long_test())
for k,s in d.items():
    b=s.val().BoundingBox(); V.A['p_'+k]=s.translate((-(b.xmin+b.xmax)/2,-(b.ymin+b.ymax)/2,-b.zmin))
    V.scene('p_'+k,[('p_'+k,(0,0,0),(1,1,1))],(-28,35),size=(900,640),zoom=.8)
    a=Image.open(f'img/p_{k}.png').convert('RGB'); bx=ImageChops.difference(a,Image.new('RGB',a.size,(255,255,255))).getbbox(); a.crop((bx[0]-12,bx[1]-12,bx[2]+12,bx[3]+12)).quantize(32,dither=0).save(f'img/c_p_{k}.png',optimize=True)
