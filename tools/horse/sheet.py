import sys,glob,os
from PIL import Image, ImageDraw
d,out=sys.argv[1],sys.argv[2]; scale=float(sys.argv[3]) if len(sys.argv)>3 else 0.5
fs=sorted(glob.glob(os.path.join(d,'*.png')))
rows={}
for f in fs:
    b=os.path.basename(f)[:-4]; k=b.rsplit('_',1)[0]; rows.setdefault(k,[]).append(f)
keys=list(rows); w,h=Image.open(fs[0]).size; w,h=int(w*scale),int(h*scale)
cols=max(len(v) for v in rows.values())
S=Image.new('RGB',(cols*w,len(keys)*h),'white'); dr=ImageDraw.Draw(S)
for r,k in enumerate(keys):
    for c,f in enumerate(rows[k]): S.paste(Image.open(f).convert('RGB').resize((w,h)),(c*w,r*h))
    dr.text((6,r*h+6),k,fill='black')
S.save(out); print(out,S.size)
