import re,shutil,os
from openpyxl import load_workbook
from openpyxl.styles import Font,PatternFill,Alignment,Border,Side
from openpyxl.worksheet.datavalidation import DataValidation
R='Visor project/'
src=open('page.py').read(); ns={}; exec(src[src.index("AF='https"):src.index("tot=sum(")],ns); P=ns['P']
p=R+'Visor shopping list.xlsx'; wb=load_workbook(p); w=wb['Shopping list']; F='Arial'; line=Side(style='thin',color='CFD5D4'); strip=lambda t:re.sub('<[^>]+>','',t).strip()
for row in w.iter_rows(min_row=6,max_row=80):
    for c in row: c.value=None; c.hyperlink=None; c.fill=PatternFill(); c.border=Border(); c.font=Font(name=F,size=10)
known=('Raspberry Pi 5','Waveshare','Adafruit NeoTrellis','Silicone','Adafruit I2C','Slim rubber','Adafruit 0.91','Adafruit PCA9548','Raspberry Pi Codec','USB panel','Network panel','USB plug cable','Pad cable','12 mm tactile','3.5 mm stereo'); row=6
for g,rs in P:
    for n,q,pr,note,wh,c,s in rs:
        m=re.search(r'href="([^"]+)"',wh)
        for col,val in enumerate(['No',g,n,q,pr,f'=D{row}*E{row}',strip(wh),None,s,'Yes' if n.startswith(known) else 'No',note],1):
            x=w.cell(row,col,val); x.font=Font(name=F,size=10,bold=col==3,color='0000FF' if col in(4,5) else '000000'); x.alignment=Alignment(wrap_text=True,vertical='top'); x.border=Border(bottom=line)
        w.cell(row,1).fill=PatternFill('solid',fgColor='FFF3CF'); w.cell(row,5).number_format=w.cell(row,6).number_format='$#,##0.00'
        if m: x=w.cell(row,8,'Open shop page'); x.hyperlink=m.group(1); x.font=Font(name=F,size=10,color='0A6549',underline='single')
        if c=='ok': w.cell(row,9).font=Font(name=F,size=10,color='0A6549',bold=True)
        row+=1
last=row-1
for i,(t,f) in enumerate([('Total, before tax and shipping',f'=SUM(F6:F{last})'),('Still to buy',f'=SUMIFS(F6:F{last},A6:A{last},"No")')]):
    a=w.cell(row+1+i,3,t); b=w.cell(row+1+i,6,f); a.font=b.font=Font(name=F,bold=True,size=12); b.number_format='$#,##0.00'
w.data_validations.dataValidation=[]; dv=DataValidation(type='list',formula1='"No,Yes"',allow_blank=False); w.add_data_validation(dv); dv.add(f'A6:A{last}'); w.auto_filter.ref=f'A5:K{last}'
wb.save(p)
old=open(R+'Build guide/Visor build guide.html').read(); css=re.search(r'<style>@media print.*?</style>',old,re.S).group(0)
g=open('site/index.html').read()
open(R+'Build guide/Visor build guide.html','w').write(g.replace('</head>',css+'</head>',1).replace(' loading="lazy"',''))
shutil.rmtree(R+'Build guide/img'); shutil.copytree('site/img',R+'Build guide/img')
for f in os.listdir('out'): shutil.copy('out/'+f,R+'Print files/'+f)
shutil.copy('visor_case.py',R+'Print files/'); shutil.copy('visor_first_test.py',R+'Software/')
if os.path.isdir(R+'Rendering'): shutil.move(R+'Rendering',R+'3D views')
lib=open('/home/claude/visor/three/package/build/three.min.js').read().replace('</script','<\\/script')
for a,b in(('/home/claude/visor/index.html','Visor synth rendering.html'),('wire/index.html','Visor wiring in 3D.html')):
    v=open(a).read(); tag=re.search(r'<script[^>]*three\.min\.js"[^>]*></script>',v).group(0); open(R+'3D views/'+b,'w').write(v.replace(tag,'<script>'+lib+'</script>'))
for r in w.iter_rows(min_row=6,max_row=50):
    if str(r[2].value).startswith('Screws'): r[10].value='Exact list on the "Screws and small bits" sheet.'
h=wb['Screws and small bits']
if h['B12'].value is None:
    for c,t in enumerate(('','M7 x 0.75 nut and washer, only if the knob boards come without',9,'9 if missing','Knobs, volume'),1): h.cell(12,c,t).font=Font(name=F,size=10)
if h['B11'].value is None:
    for c,t in enumerate(('','Small cable ties, 2.5 mm wide, 100 mm long',10,'1 pack','Printed tie loops'),1): h.cell(11,c,t).font=Font(name=F,size=10)
wb.save(p)
