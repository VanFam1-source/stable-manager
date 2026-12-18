# Unpack textures from the source .blend, bake AO into the coat, save web-sized copies.
import bpy, numpy as np, os
OUT=os.path.abspath('tex')
def px(img):
    a=np.array(img.pixels[:],dtype=np.float32).reshape(img.size[1],img.size[0],4); return a
def save(arr,name,fmt,size=1024):
    h,w,_=arr.shape
    im=bpy.data.images.new(name,w,h,alpha=True); im.pixels[:]=arr.ravel()
    im.scale(size,size)
    im.filepath_raw=os.path.join(OUT,name); im.file_format=fmt
    if fmt=='JPEG': bpy.context.scene.render.image_settings.quality=88
    im.save()
I=bpy.data.images
d=px(I['HorseMain4k00.png']); ao=px(I['HorseMain4k00AO00.png'])
c=d.copy(); c[...,:3]=d[...,:3]*(0.6+0.4*ao[...,:3]); c[...,3]=1
save(c,'horse_coat_bay.jpg','JPEG')
# recolourable coat: grey detail. Coat ~0.7, white markings ~1.0, hooves stay dark.
rgb=c[...,:3]; L=rgb@np.array([0.299,0.587,0.114],dtype=np.float32)
mx=rgb.max(-1); mn=rgb.min(-1); sat=(mx-mn)/np.maximum(mx,1e-4)
coat=(sat>0.35)&(L>0.08)
k=0.70/np.median(L[coat]); print('coat median L',np.median(L[coat]))
browny=np.clip((sat-0.15)/0.2,0,1)                         # 1 = coat hair, 0 = grey (hooves, markings)
white=np.clip((L-0.45)/0.15,0,1)*(1-browny)                # bright and grey = white marking
g=browny*np.clip(L*k,0,0.82) + (1-browny)*(white*np.clip(0.8+0.4*L,0,1) + (1-white)*L)
out=np.dstack([g,g,g,np.ones_like(g)]); save(out,'horse_coat.jpg','JPEG')
n=px(I['HorseMain4k00Norm00.p']); n[...,3]=1; save(n,'horse_normal.jpg','JPEG')
h=px(I['Hair12Main2k.png']); hl=h[...,:3]@np.array([0.299,0.587,0.114],dtype=np.float32)
a=h[...,3]>0.5; hk=0.8/np.median(hl[a]); hg=np.clip(hl*hk,0,1); h[...,0]=h[...,1]=h[...,2]=hg
save(h,'horse_hair.png','PNG',512)
e=px(I['eye_texture.bmp.001']); e[...,3]=1; save(e,'horse_eye.jpg','JPEG',128)
