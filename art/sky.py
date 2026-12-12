"""Bake the valley's procedural sunset skydome. Run from the project root."""
from pathlib import Path
import numpy as np
from PIL import Image

W, H = 2048, 1024
rng = np.random.default_rng(964)
lut = rng.random((64,64,64),dtype=np.float32)
def noise(x,y,z):
    xi,yi,zi=(np.floor(v).astype(np.int32) for v in (x,y,z))
    a,b,c=(v-i for v,i in zip((x,y,z),(xi,yi,zi)))
    a,b,c=(v*v*(3-2*v) for v in (a,b,c))
    def plane(k):
        return ((lut[xi%64,yi%64,(zi+k)%64]*(1-a)+lut[(xi+1)%64,yi%64,(zi+k)%64]*a)*(1-b)
                +(lut[xi%64,(yi+1)%64,(zi+k)%64]*(1-a)+lut[(xi+1)%64,(yi+1)%64,(zi+k)%64]*a)*b)
    return plane(0)*(1-c)+plane(1)*c
def density(x,y,z):
    n = noise(x*.11+17,y*.17+31,z*.11)*.55+noise(x*.24,y*.36,z*.24)*.26+noise(x*.55,y*.68,z*.55)*.13+noise(x*1.15,y*1.25,z*1.15)*.06
    h = (y-6)/4
    return np.maximum(n-.47-.28*(2*h-1)**2,0)*7
im=np.empty((H,W,3),np.uint8)
sun=np.array([.66,.17,-.73]);sun/=np.linalg.norm(sun)
for row in range(0,H,16):
    phi = ((np.arange(row,row+16)+.5)[:,None]/H)*np.pi
    th = (np.arange(W)+.5)[None,:]/W*2*np.pi-np.pi
    dx,dy,dz=np.sin(phi)*np.cos(th),np.cos(phi),np.sin(phi)*np.sin(th)
    d=np.maximum(dy,0)
    dot=np.clip(dx*sun[0]+dy*sun[1]+dz*sun[2],-1,1)
    t=np.power(d,.64)[...,None]
    sky=np.array([1.,.797,.72])*(1-t)+np.array([.30,.45,.67])*t
    sky=sky+np.maximum(dot,0)[...,None]**15*np.array([.20,.12,.035])
    sky=sky+np.maximum(dot,0)[...,None]**160*np.array([.24,.19,.08])
    sky=np.where((dot>.99985)[...,None],np.array([1,.987,.88]),sky)
    yy=np.maximum(dy,.045)
    for k in range(19,-1,-1):
        y=6+4*(k+.5)/20
        dist=y/yy
        x,z=dx*dist,dz*dist
        val=density(x,y,z)
        shadow=density(x+sun[0]*1.7,y+sun[1]*1.7,z+sun[2]*1.7)
        lit=np.clip((val-shadow)*1.9+.45,0,1)[...,None]
        warm=np.maximum(dot,0)[...,None]
        shade=np.array([.565,.56,.68])+.08*warm
        light=np.array([.99,.83,.75])+.09*warm
        cloud=shade*(1-lit)+light*lit
        alpha=(1-np.exp(-val*.22/np.maximum(yy,.08)))*np.minimum(d/.09,1)
        sky=sky*(1-alpha[...,None])+cloud*alpha[...,None]
    im[row:row+16]=np.clip(sky*255,0,255).astype(np.uint8)
out=Path(__file__).resolve().parents[1]/'public/scenery/sunset.jpg'
Image.fromarray(im).save(out, quality=94,optimize=True)
