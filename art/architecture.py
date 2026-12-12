"""Generate Aetheria's architectural library. Run with Blender --background --python."""
from pathlib import Path
from math import sin, cos, pi, sqrt
import random
import bpy
import bmesh
from mathutils import Vector

OUT = Path(__file__).resolve().parents[1] / 'public' / 'models'
OUT.mkdir(parents=True, exist_ok=True)
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
WOOD = ['623a29','754931','835639','553329','916345']
TRIM = ['ba8958','b07e50','c99b64']
STONE = ['b7aaa0','c5b5a3','d1bda7','a2978d','baa998','c3b7ad']
DARKSTONE = ['807c78','938880','9f9486','aaa18d']
SLATE = ['335b65','396b70','467679','487d7d','527f80','44696e','567d78','456375']
CLAY = ['a35440','b36848','a9624b','bc7553','985f4b','b56c54']
PLUM = ['6d586d','756274','655467','836a78','6c6071','876b75']
IVORY = ['e9d6ad','dfcaa4','ebd6b5','d7bf9d']
GOLD = ['ce9d4d','d3ab61','b98d4e']
GREEN = ['536e3b','617c40','778841','818f46','485f39']
FLOWER = ['d45f85','dc7897','ecc18e','bd80ae','d76576']
LO = False
V, F, COLORS, M = [], [], [], []
mats = []
for name, glow in [('Paint, stone and timber',False), ('Amber glass',True)]:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    p = nodes.get('Principled BSDF')
    col = nodes.new('ShaderNodeVertexColor')
    col.layer_name = 'Color'
    mat.node_tree.links.new(col.outputs['Color'],p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = .83
    if glow:
        p.inputs['Emission Color'].default_value=(1.0,.46,.11,1.0)
        p.inputs['Emission Strength'].default_value = .65
    mats.append(mat)

glass = bpy.data.materials.new('Conservatory glazing')
glass.use_nodes = True
glass.surface_render_method = 'DITHERED'
glass_bsdf = glass.node_tree.nodes.get('Principled BSDF')
glass_bsdf.inputs['Base Color'].default_value = (.37,.70,.55,1)
glass_bsdf.inputs['Roughness'].default_value = .24
glass_bsdf.inputs['Alpha'].default_value = .31
mats.append(glass)
# Each trade has its own metre-scaled UVs and photographed surface in the engine.
def lin(v):
    return ((v+.055)/1.055)**2.4 if v>.04045 else v/12.92


palette_material = {}
for name, colors in [('Ashlar',STONE+DARKSTONE+['d4c2ae']),('Timber',WOOD+TRIM),('Slate',SLATE+CLAY+PLUM),('Limewash',IVORY)]:
    family = set(colors)
    for color in sorted(family):
        material = mats[0].copy()
        material.name = f'{name} #{color}'
        shader = material.node_tree.nodes.get('Principled BSDF')
        for link in list(material.node_tree.links):
            if link.to_node == shader and link.to_socket == shader.inputs['Base Color']:
                material.node_tree.links.remove(link)
        srgb = [int(color[i:i+2],16)/255 for i in (0,2,4)]
        shader.inputs['Base Color'].default_value = tuple(lin(value) for value in srgb)+(1.0,)
        index = len(mats)
        mats.append(material)
        palette_material[color] = index



def shape(points, faces, color, mat=0):
    if isinstance(color,list): color = random.choice(color)
    if mat == 0: mat = palette_material.get(color, 0)
    c = tuple(lin(int(color[i:i+2],16)/255) for i in (0,2,4)) + (1,)
    base=len(V)
    V.extend((x,-z,y) for x,y,z in points)
    F.extend(tuple(i+base for i in face) for face in faces)
    COLORS.extend([c]*len(points))
    M.extend([mat]*len(faces))

def extrude(poly, direction, color, mat=0):
    n=len(poly)
    pts=[Vector(p) for p in poly]
    shape(pts+[p+Vector(direction) for p in pts], [tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],color,mat)

def box(x,y,z,w,h,d,c):
    # Every box is a hair larger than the last few so flush faces never share a plane (no z-fighting).
    e=.0015*(1+len(F)%5); w+=e; h+=e; d+=e
    extrude([(x-w/2,y-h/2,z-d/2),(x+w/2,y-h/2,z-d/2),(x+w/2,y-h/2,z+d/2),(x-w/2,y-h/2,z+d/2)],(0,h,0),c)

def beam(a,b,width,c,n=4,deep=None):
    a,b=Vector(a),Vector(b)
    axis=(b-a).normalized()
    ref=Vector((0,0,1)) if abs(axis.z)<.96 else Vector((1,0,0))
    u=axis.cross(ref).normalized()
    v=axis.cross(u).normalized()
    pts=[a+u*(width*.5*cos((i+.5)*2*pi/n)/cos(pi/n))+v*((deep or width)*.5*sin((i+.5)*2*pi/n)/cos(pi/n)) for i in range(n)]
    extrude(pts,b-a,c)

def rings(x,z,levels,c,sides=10,twist=0):
    pts=[]
    for y,r in levels:
        pts.extend((x+r*cos(2*pi*i/sides+twist),y,z+r*sin(2*pi*i/sides+twist)) for i in range(sides))
    faces=[tuple(reversed(range(sides)))]
    for k in range(len(levels)-1):
        for j in range(sides):
            a=k*sides+j; b=k*sides+(j+1)%sides
            faces.append((a,b,b+sides,a+sides))
    faces.append(tuple(range(len(pts)-sides,len(pts))))
    shape(pts,faces,c)

def sign(x,y,z,name):
    # Carved heraldic emblem with a brass lozenge and twisted hanging bracket.
    beam((x,y+.7,z-.3),(x,y+.7,z+.65),.09,WOOD)
    for dz in (.12,.53): beam((x,y+.67,z+dz),(x,y+.40,z+dz),.038,GOLD)
    poly=[(x,y+.40,z),(x,y+.40,z+.63),(x,y-.12,z+.63),(x,y-.25,z+.30),(x,y-.12,z)]
    extrude(poly,(.085,0,0),'405858')
    extrude([(x+.09,y+.30,z+.32),(x+.09,y+.10,z+.52),(x+.09,y-.07,z+.32),(x+.09,y+.10,z+.13)],(.012,0,0),GOLD)

def frame(x,y,z,normal,width,height,door=False,castle=False,flowers=False):
    # Local arched facade unit, tangent u and outward v.
    nx,nz=normal
    def p(u,h,v): return (x+nz*u+nx*v, y+h, z-nx*u+nz*v)
    def bar(a,b,w,c): beam(p(*a),p(*b),w,c)
    r=width/2; spring=height-r
    segments=4 if LO else 10
    rim=[(-r,0),(r,0),(r,spring)]+[(r*cos(i*pi/segments),spring+r*sin(i*pi/segments)) for i in range(1,segments+1)]
    extrude([p(u,h,.025) for u,h in rim],(nx*.075,0,nz*.075),WOOD if door else 'ffc674',0 if door else 1)
    sides=[(-r,0),(-r,spring)]+[(r*cos(pi-i*pi/segments),spring+r*sin(pi-i*pi/segments)) for i in range(1,segments+1)]+[(r,0)]
    trim=STONE if castle else WOOD
    for (u,h),(v,k) in zip(sides,sides[1:]):
        bar((u,h,.12),(v,k,.12),.17 if door or castle else .105,trim)
    if LO:
        if not door:
            bar((0,0,.12),(0,height,.12),.067,WOOD)
        if flowers:
            bar((-r,-.18,.22),(r,-.18,.22),.26,WOOD)
        return
    if door:
        for i in range(1,7):
            u=(i/7-.5)*width
            bar((u,.04,.11),(u,spring+sqrt(max(0,r*r-u*u))-.05,.11),.032,'553c31')
        for h in (.29,spring*.70): bar((-r+.06,h,.15),(r-.06,h,.15),.075,TRIM)
        a=p(r*.55,.85,.18); rings(a[0],a[2],[(a[1]-.045,.05),(a[1]+.045,.05)],GOLD,6)
    else:
        for u in ([0] if width<1.3 else [-r*.34,r*.34]):
            bar((u,.01,.12),(u,spring+sqrt(r*r-u*u),.12),.053,WOOD)
        bar((-r,spring*.62,.12),(r,spring*.62,.12),.055,WOOD)
        bar((-r,spring,.12),(r,spring,.12),.05,WOOD)
        for ang in (pi/4,3*pi/4): bar((0,spring,.12),(r*cos(ang),spring+r*sin(ang),.12),.045,WOOD)
        bar((-r-.13,-.07,.1),(r+.13,-.07,.1),.16,TRIM if not castle else STONE)
        if flowers:
            bar((-r,-.18,.22),(r,-.18,.22),.26,WOOD)

def roof(x,z,w,d,eave,rise,pal,skew=.17):
    # Concave swept eaves; each shingle has a beveled, clipped lower edge.
    half=w/2; dz=d/2
    def at(side,t,depth,lift=0):
        return (x+side*half*(1-t)+skew*t,eave+.36*t*rise+.64*t*t*rise+.16*(abs(depth)/dz)**4+lift,z+depth)
    for s in (-1,1):
        steps=3 if LO else 8
        for j in range(steps):
            a,b=j/steps,(j+1)/steps
            for seg in range(steps):
                l=-dz+d*seg/steps; r=l+d/steps
                extrude([at(s,a,l),at(s,a,r),at(s,b,r),at(s,b,l)],(0,-.11,0),pal[0])
        if not LO:
            rows=max(4,round(rise/.36)); cols=max(5,round(d/.49))
            for j in range(rows):
                t=j/rows; top=min(1,(j+1.23)/rows)
                for k in range(-1,cols):
                    left=max(-dz,-dz+(k+.5*(j%2))*d/cols); right=min(dz,-dz+(k+1+.5*(j%2))*d/cols)
                    if right-left<.08: continue
                    bevel=min(.055,(right-left)*.17)
                    poly=[at(s,t,left+bevel,.083),at(s,t,right-bevel,.083),at(s,t+.014,right,.081),at(s,top,right-.009,.019),at(s,top,left+.009,.019),at(s,t+.014,left,.081)]
                    extrude(poly,(0,-.041,0),pal)
        for end in (-dz,dz):
            for j in range(6):
                a,b=j/6,(j+1)/6
                beam(at(s,a,end,.035),at(s,b,end,.035),.195,TRIM)
    beam(at(1,1,-dz-.14,.07),at(1,1,dz+.14,.07),.19,WOOD,8)

def cottage(typ=0,w=6,d=5):
    h=[3.65,4.2,3.85][typ]; rise=[2.9,3.35,2.7][typ]
    pal=[SLATE,CLAY,PLUM][typ]; x=0; z=0
    box(0,.31,0,w+.13,.62,d+.13,DARKSTONE)
    # Slightly overhanging upper storey.
    box(0,1.35,0,w-.12,2.0,d-.12,IVORY)
    box(0,(h+2.15)/2,0,w,h-2.15,d,IVORY)
    for side in (-1,1):
        z=side*(d/2+.018)
        half=(w+1)/2
        def gable_y(xx):
            t=(half-abs(xx))/(half-(.17 if xx>0 else -.17))
            return h+.14+(.36*t+.64*t*t)*rise
        xxline=[w/2-i*w/12 for i in range(13)]
        gable=[(-w/2,h-.02,z),(w/2,h-.02,z)]+[(xx,gable_y(xx),z) for xx in xxline]
        extrude(gable,(0,0,-side*.16),IVORY)
        for yy in (.57,2.12,h-.085):
            box(0,yy,z,w+.12,.16,.19,WOOD)
        # Corner posts stand 1 cm proud of the side walls instead of sharing their plane.
        for xx in (-w/2+.07,-w*.245,w*.245,w/2-.07):
            box(xx,(h+.5)/2,z,.16,h-.5,.18,WOOD)
        for xx in (-w*.35,w*.35):
            beam((xx-.38,2.18,z),(xx+.38,h-.14,z),.12,WOOD)
        for xx in (-.65,0,.65):
            top=gable_y(xx)-.10
            box(xx,(h+top)/2,z,.12,top-h,.14,WOOD)
        frame(0,.49,z,(0,side),1.1,1.93,door=True)
        for xx in (-w*.34,w*.34):
            frame(xx,.94,z,(0,side),.92,1.10,flowers=True)
        frame(.12,h+.22,z,(0,side),.78,1.00)
    for side in (-1,1):
        xx=side*w/2
        for yy in (.57,2.12,h-.09): box(xx,yy,0,.18,.16,d,WOOD)
        for zz in (-d*.34,0,d*.34): box(xx,(h+.5)/2,zz,.17,h-.5,.15,WOOD)
        for zz in (-d*.23,d*.23): frame(xx,.98,zz,(side,0),.92,1.09,flowers=True)
    # Plinth courses, rounded edges simulated by individual protruding stones.
    if not LO:
        for side in (-1,1):
            for row in range(2):
                for i in range(9): box((i-4)*w/9,.14+.28*row,side*(d/2+.052),w/9-.032,.24,.14,DARKSTONE)
    roof(0,0,w+1.0,d+.95,h+.11,rise,pal)
    for side in (-1,1):
        dz = (-.16 if side==-1 else .15)*d
        yf = h+.71
        xx = side*(w*.38)
        # Front wall, gable and pitched roof project at right angles to the main ridge.
        outline=[(xx,yf-.29,dz-.80),(xx,yf-.29,dz+.80),(xx,yf+.77,dz+.80),(xx,yf+1.67,dz),(xx,yf+.77,dz-.8)]
        extrude(outline,(-side*1.55,0,0),IVORY)
        frame(xx,yf-.08,dz,(side,0),.82,1.08)
        for edge in (-1,1):
            zedge=dz+edge*.96
            roofplane=[(xx+side*.18,yf+.69,zedge),(xx-side*1.6,yf+.69,zedge),(xx-side*1.6,yf+1.75,dz),(xx+side*.18,yf+1.75,dz)]
            extrude(roofplane,(0,-.10,0),pal)
            beam(roofplane[0],roofplane[3],.12,TRIM)
            box(xx,yf+.13,dz+edge*.76,.14,1.14,.12,WOOD)
        beam((xx+side*.20,yf+1.77,dz),(xx-side*1.65,yf+1.77,dz),.11,WOOD)
    if typ != 2:
        z=d*.5+.02
        for xx in (-1.15,1.15):
            beam((xx,.16,z+.83),(xx,2.61,z+.83),.135,WOOD)
            beam((xx,2.05,z+.83),(xx*.66,2.54,z+.83),.11,WOOD)
        roof(0,z+.39,2.83,1.46,2.58,.90,pal,0)
    else:
        # A gallery with projecting knee braces and a balcony over the entrance.
        z=d*.5+.40
        box(0,2.65,z,4.80,.19,.94,WOOD)
        for xx in (-2.15,-.83,.83,2.15):
            beam((xx,1.85,z-.4),(xx,2.54,z+.40),.16,WOOD)
        for j in range(15):
            xx=(j-7)*.30
            beam((xx,2.75,z+.42),(xx,3.43,z+.42),.07,TRIM)
        box(0,3.44,z+.42,4.55,.13,.14,WOOD)
    if not LO:
        for side in (-1,1):
            for xx in (-w*.34,w*.34):
                for edge in (-1,1):
                    pos=xx+edge*.64
                    box(pos,1.43,side*(d/2+.13),.25,.96,.09,WOOD)
                    for yy in (1.09,1.75):
                        box(pos,yy,side*(d/2+.2),.26,.06,.06,TRIM)
    box(-w*.26,h+1.14,-d*.21,.55,3.04,.62,DARKSTONE)
    for dy in (2.5,2.67): box(-w*.26,h+dy,-d*.21,.72,.13,.77,STONE)
    for dy in (.16,.33,.47): box(0,dy/2,d/2+(.49-dy*.55),1.53,dy,.40,STONE)
    sign(w*.47,2.05,d/2+.13,typ)

def turret(x,z,r,h,spire_h,windows=True):
    n=10; phi=pi/n
    rings(x,z,[(0,r*1.12),(.49,r*1.12),(.67,r),(h*.61,r*.94),(h*.64,r*1.02),(h*.67,r*1.01),(h*.70,r*.94),(h-.74,r*.98),(h-.43,r*1.13),(h,r*1.13)],STONE,n,phi)
    for y,rad in [(h*.19,r),(h*.62,r*1.03),(h-.48,r*1.115),(h-.09,r*1.15)]:
        rings(x,z,[(y-.055,rad),(y,rad*1.035),(y+.10,rad*1.035)],TRIM if y==h-.09 else STONE,n,phi)
    if windows:
        for ang in range(0,10,2):
            a=2*pi*(ang+1)/10; nx,nz=cos(a),sin(a)
            frame(x+nx*r*.951,h*.73,z+nz*r*.951,(nx,nz),r*.42,min(r*1.30,h*.22),castle=True)
    levels=[(h-.03,r*1.36),(h+.20,r*1.33),(h+spire_h*.16,r*.93),(h+spire_h*.44,r*.57),(h+spire_h*.74,r*.25),(h+spire_h,.055)]
    rings(x,z,levels,SLATE,n,phi)
    for i in range(len(levels)-1):
        a,ra=levels[i]; b,rb=levels[i+1]
        for j in range(0 if LO else 4):
            t=j/4; y=a+(b-a)*t; rad=ra+(rb-ra)*t
            rings(x,z,[(y,rad+.04),(y+.07,rad+.04),(y+.12,rad-.01)],SLATE,n,phi)
    for k in range(0 if LO else n):
        a=2*pi*k/n+phi
        for (ya,ra),(yb,rb) in zip(levels,levels[1:]):
            beam((x+cos(a)*ra,ya,z+sin(a)*ra),(x+cos(a)*rb,yb,z+sin(a)*rb),.055,GOLD,5)
    rings(x,z,[(h+spire_h-.04,.12),(h+spire_h+.16,.17),(h+spire_h+.29,.065),(h+spire_h+.75,.014)],GOLD,8)
    if spire_h>3:
        beam((x,h+spire_h+.45,z),(x,h+spire_h+1.15,z),.035,GOLD,6)
        extrude([(x,h+spire_h+1.15,z),(x+.78,h+spire_h+1.03,z+.06),(x+.98,h+spire_h+1.11,z+.18),(x+.46,h+spire_h+.82,z+.14),(x,h+spire_h+.87,z)],(0,0,.016),'a74459')

def keep():
    w,d,h=13.4,8.4,7.9
    box(0,h/2,0,w,h,d,'d4c2ae')
    for y,ww,hh in [(.38,.4,.76),(2.9,.19,.19),(5.05,.26,.28),(7.48,.37,.23)]:
        box(0,y,0,w+ww,hh,d+ww,STONE)
    for s in (-1,1):
        z=s*d/2
        for x in (-5.1,-3.5,-1.8,0,1.8,3.5,5.1):
            frame(x,5.39,z,(0,s),.81,1.76,castle=True)
            if abs(x)>1.9: frame(x,1.04,z,(0,s),.76,1.52,castle=True)
        frame(0,.15,z,(0,s),2.25,3.9,door=True,castle=True)
        for x in (-4.4,-2.55,2.55,4.4):
            box(x,3.53,z+s*.16,.35,7.06,.51,STONE)
    roof(0,0,w+.74,d+.82,h,3.7,SLATE,0)
    for x in (-w*.49,w*.49):
        for z in (-d*.48,d*.48): turret(x,z,1.31,8.9,4.85)
    turret(0,-1.5,1.87,12.9,5.4)
    for x in (-3.45,3.45): turret(x,-2.95,1.02,11.25,4.45)

def clocktower():
    box(0,3.3,0,3.1,6.6,3.1,STONE)
    box(0,.23,0,3.45,.46,3.45,DARKSTONE)
    for y,sz in [(2.37,3.3),(5.85,3.34),(6.53,3.55),(9.25,3.78)]:
        box(0,y,0,sz,.21,sz,TRIM)
    box(0,7.85,0,3.42,2.72,3.42,IVORY)
    for nx,nz in ((0,1),(1,0),(0,-1),(-1,0)):
        frame(nx*1.55,3.01,nz*1.55,(nx,nz),.77,1.55,castle=True)
        def face(u,v,dep): return (nx*dep+nz*u,7.91+v,nz*dep-nx*u)
        beam(face(0,0,1.7),face(0,0,1.83),1.92,WOOD,32)
        beam(face(0,0,1.831),face(0,0,1.86),1.70,'ffd18b',32)
        for i in range(0,12,3 if LO else 1):
            a=i*2*pi/12; beam(face(.70*sin(a),.70*cos(a),1.88),face(.79*sin(a),.79*cos(a),1.88),.051,WOOD)
        for dx,dy in [(.47,.32),(-.17,.61)]:
            beam(face(0,0,1.90),face(dx,dy,1.90),.069,'553c35')
    for x in (-1.62,1.62):
        for z in (-1.62,1.62):
            box(x,7.84,z,.19,2.74,.19,WOOD)
            rings(x,z,[(9.30,.18),(9.49,.18),(10.30,.025)],GOLD,6)
    rings(0,0,[(9.40,2.73),(9.66,2.65),(10.25,1.78),(11.21,1.17),(12.48,.81),(13.73,.11)],SLATE,4,pi/4)
    rings(0,0,[(13.63,.13),(13.93,.15),(14.66,.023)],GOLD,8)

def greenhouse():
    a,b,base,h=3.5,2.5,2.05,2.74
    n=8 if LO else 16
    for k in range(n):
        t,tt=2*pi*k/n,2*pi*(k+1)/n
        def pt(lon,lat,scale=1): return (a*cos(lon)*cos(lat)*scale,base+h*sin(lat),b*sin(lon)*cos(lat)*scale)
        p=pt(t,0); q=pt(tt,0)
        pp=(p[0],.13,p[2]); qq=(q[0],.13,q[2])
        shape([pp,qq,q,p],[(0,1,2,3)],'87b6a3',2)
        beam(pp,p,.113,'517961'); beam(pp,qq,.30,STONE); beam(p,q,.16,GOLD)
        beam((pp[0],.54,pp[2]),(qq[0],.54,qq[2]),.12,'658270')
        for j in range(5):
            lat=j*pi/10; lat2=(j+1)*pi/10
            pts=[pt(t,lat),pt(tt,lat),pt(tt,lat2),pt(t,lat2)]
            if j==4: pts=pts[:3]
            shape(pts,[tuple(range(len(pts)))],'b6cdc0',2)
            beam(pt(t,lat),pt(t,lat2),.077,'597964',6)
            beam(pt(t,lat),pt(tt,lat),.067,'688a70',6)
    rings(0,0,[(base+h-.05,.23),(base+h+.16,.28),(base+h+.50,.07),(base+h+.76,.016)],GOLD,8)
    for side in (-1,1):
        box(side*1.58,.64,0,.61,.14,2.56,WOOD)
        for i in range(1 if LO else 5):
            x=side*(1.4+random.random()*.33); z=-1+i*.49
            rings(x,z,[(.72,.14),(1.0,.19)],CLAY,8)
            for j in range(5):
                ang=j*2*pi/5; xx=x+cos(ang)*.19; zz=z+sin(ang)*.19
                beam((x,.98,z),(xx,1.31,zz),.028,GREEN,5)
                rings(xx,zz,[(1.16,.02),(1.38,.13),(1.66,.013)],GREEN,5)
    frame(0,.03,b,(0,1),1.28,2.21,castle=True)

def windmill():
    rings(0,0,[(0,2.10),(.31,2.17),(.51,2.05),(3.25,1.81),(6.59,1.46),(6.92,1.54)],IVORY,12,pi/12)
    for h,r in [(.48,2.06),(3.33,1.83),(6.34,1.63),(6.80,1.62)]:
        rings(0,0,[(h-.10,r),(h,r+.07),(h+.12,r)],WOOD,12,pi/12)
    rings(0,0,[(6.93,1.90),(7.18,1.83),(7.69,1.55),(8.42,.81),(8.64,.04)],CLAY,12)
    for i in range(0,12,2 if LO else 1):
        ang=i*2*pi/12+pi/12
        beam((2.04*cos(ang),.49,2.04*sin(ang)),(1.48*cos(ang),6.8,1.48*sin(ang)),.12,WOOD)
    frame(0,.12,1.99,(0,1),1.01,2.12,door=True)
    for nx,nz in [(1,0),(-1,0),(0,-1)]: frame(nx*1.68,4.35,nz*1.68,(nx,nz),.73,1.01)
    beam((0,6.60,1.36),(0,6.60,2.20),.47,WOOD,12)

def wall():
    box(0,1.80,0,5,3.60,.94,STONE)
    for yy in (.19,2.90,3.55): box(0,yy,0,5,.22,1.12,DARKSTONE if yy<1 else STONE)
    for i in range(5):
        xx=i-2
        box(xx,3.85,0,.63,.65,1.0,STONE)
        box(xx,4.17,0,.69,.11,1.08,STONE)
    if not LO:
        for side in (-1,1):
            for j in range(5):
                for i in range(5):
                    x=-1.99+i+(.25 if j%2 else -.15)
                    box(x,.50+j*.47,side*.466,.69+random.random()*.18,.34,.065,STONE)

def gatehouse():
    # Real pointed arch void through the entire gate body.
    gap=1.77; spring=2.50
    def top(x): return spring+sqrt(max(0,gap**2-x**2))+.36*(1-abs(x)/gap)
    for side in (-1,1):
        box(side*2.66,2.58,0,1.78,5.16,1.72,STONE)
        turret(side*2.85,0,.90,5.38,2.55)
    for i in range(16):
        a=-gap+2*gap*i/16; b=-gap+2*gap*(i+1)/16
        extrude([(a,top(a),-.87),(b,top(b),-.87),(b,5.19,-.87),(a,5.19,-.87)],(0,0,1.74),STONE)
        for z in (-.91,.91):
            beam((a,top(a)+.04,z),(b,top(b)+.04,z),.22,TRIM)
    for i in range(-3,4):
        box(i*.79,5.39,0,.49,.51,1.87,STONE)
    for x in (-1.89,1.89):
        box(x,1.20,.89,.22,2.4,.22,TRIM)

def stall():
    for x in (-1.56,1.56):
        for z in (-1.02,1.02):
            beam((x,0,z),(x,2.43,z),.10,WOOD)
            beam((x,1.92,z),(x*.78,2.36,z),.083,WOOD)
    box(0,.53,0,3.20,.96,1.92,WOOD)
    for i in range(12):
        x=(i-5.5)*.26
        box(x,.53,1.0,.24,.83,.05,TRIM)
    box(0,1.03,0,3.45,.15,2.29,TRIM)
    for i in range(9):
        a=-1.79+i*3.58/9; b=a+3.58/9+.009
        col='bb4d55' if i%2==0 else 'f2d5a5'
        for side in (-1,1):
            extrude([(a,3.36,0),(b,3.36,0),(b,2.44,side*1.37),(a,2.44,side*1.37)],(0,-.035,0),col)
            extrude([(a,2.46,side*1.37),(b,2.46,side*1.37),(b-.03,2.24,side*1.37),((a+b)*.5,2.17,side*1.37),(a+.03,2.24,side*1.37)],(0,0,.026),col)
    for i in range(4):
        x=-1.20+i*.79
        box(x,1.17,.43,.71,.16,.75,TRIM)
        for j in range(2 if LO else 8):
            xx=x+random.uniform(-.24,.24); zz=.44+random.uniform(-.25,.25)
            rings(xx,zz,[(1.23,.05),(1.30,.105),(1.39,.064)],['ce8056','b74e54','80934a','dda55a'][i],7)

def create_model(asset, low_detail=False):
    global LO
    LO = low_detail
    name = asset + ('_lod' if LO else '')
    builder = models[asset]
    V.clear(); F.clear(); COLORS.clear(); M.clear()
    random.seed(sum(name.encode()))
    builder()
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(V,[],F)
    for mat in mats: mesh.materials.append(mat)
    mesh.polygons.foreach_set('material_index',M)
    bm=bmesh.new(); bm.from_mesh(mesh)
    palette=bm.verts.layers.float_color.get('Color')
    if palette is None: palette=bm.verts.layers.float_color.new('Color')
    bm.verts.ensure_lookup_table()
    for vertex in bm.verts: vertex[palette]=COLORS[vertex.index]
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bm.verts.index_update()
    colors_by_vertex=[tuple(vertex[palette]) for vertex in bm.verts]
    bm.to_mesh(mesh); bm.free()
    colors=mesh.color_attributes.get('Color')
    if colors is None: colors=mesh.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT')
    colors.data.foreach_set('color',[value for color in colors_by_vertex for value in color])
    mesh.color_attributes.active_color=colors
    uv = mesh.uv_layers.new(name='Craft UV')
    for face in mesh.polygons:
        nx,ny,nz=map(abs,face.normal)
        for loop_id in face.loop_indices:
            x,y,z=mesh.vertices[mesh.loops[loop_id].vertex_index].co
            if face.material_index == 5:
                # Slate courses run along the roof ridge; rake follows its pitch.
                if nz>.20 and nx>ny: u,v=y*.48,(z-.2*abs(x))*.53
                elif nz>.20 and ny>=nx: u,v=x*.48,(z-.2*abs(y))*.53
                else: u,v=(x if ny>nx else y)*.48,z*.53
            elif nz>max(nx,ny): u,v=x*.48,y*.48
            else: u,v=(x if ny>=nx else y)*.48,z*.48
            uv.data[loop_id].uv=(u,v)
    obj=bpy.data.objects.new(name,mesh); bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True); bpy.context.view_layer.objects.active=obj
    return obj

def export(asset, low_detail=False):
    obj = create_model(asset, low_detail)
    mesh = obj.data
    name = asset + ('_lod' if low_detail else '')
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',use_selection=True,export_texcoords=True,export_yup=True,export_extras=False,export_all_vertex_colors=False)
    bpy.data.objects.remove(obj,do_unlink=True); bpy.data.meshes.remove(mesh)

models={'cottage1':lambda:cottage(0),'cottage2':lambda:cottage(1),'cottage3':lambda:cottage(2),'mill':lambda:cottage(0,7,6),'clocktower':clocktower,'windmill':windmill,'keep':keep,'spire':lambda:turret(0,0,2.1,10.5,6.6),'wall':wall,'gatehouse':gatehouse,'stall':stall,'greenhouse':greenhouse}
if __name__ == '__main__':
    for nm in models:
        for low in (False, True):
            export(nm, low)
