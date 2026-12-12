"""Capture a real Blender viewport while the architectural generator assembles each asset.
Launch in a separate Blender GUI with --factory-startup -p 60 60 1400 860 --python record.py.
Set AETHERIA_FRAMES to a new directory for the viewport screenshots.
"""
import bpy, bmesh, blf, os, runpy, traceback, math, random
from pathlib import Path
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
frames = Path(os.environ['AETHERIA_FRAMES'])
frames.mkdir(parents=True,exist_ok=True)
a=runpy.run_path(str(root/'art'/'architecture.py'))
globals_a=a['create_model'].__globals__
for obj in list(bpy.context.scene.objects): bpy.data.objects.remove(obj,do_unlink=True)
bpy.context.preferences.view.show_splash=False
bpy.context.scene.display_settings.display_device='sRGB'
bpy.context.scene.view_settings.view_transform='Standard'
win=bpy.context.window_manager.windows[0]
area=next(ar for ar in win.screen.areas if ar.type=='VIEW_3D')
space=area.spaces.active
space.shading.type='SOLID'
space.shading.color_type='VERTEX'
space.shading.background_type='VIEWPORT'
space.shading.background_color=(.038,.049,.064)
space.shading.light='STUDIO'
space.shading.show_shadows=True
space.shading.show_cavity=True
space.shading.cavity_type='WORLD'
space.shading.cavity_ridge_factor=1.12
space.shading.cavity_valley_factor=1.05
space.overlay.show_floor=True
space.overlay.show_axis_x=False
space.overlay.show_axis_y=False
space.overlay.show_cursor=False
space.overlay.show_text=False
space.overlay.show_outline_selected=False
space.show_region_ui=False
space.show_region_toolbar=False
view=space.region_3d
view.view_perspective='ORTHO'

# Per chapter: name, placement, construction frames, inspection frames,
# center of the shot, view distance and caption.
sequence=[
 ('cottage1',(-4,-6,0),51,18,(-4,-6,2.6),12,'Timber frame and slate shingles'),
 ('cottage2',(3,-5,0),33,14,(.2,-5,3.0),17,'A second roofline in terracotta'),
 ('stall',(-.6,-12,0),27,13,(-.5,-9,2.1),12,'A striped canopy for the market'),
 ('clocktower',(8,2,0),38,19,(7.5,1,6.5),21,'Fitting the four clock faces'),
 ('keep',(0,18,0),80,28,(0,17,8.3),31,'Raising the keep and its gilded spires'),
 ('spire',(-10,20,0),27,5,(-4,17,8),35,'Extending the castle skyline'),
 ('spire',(10,20,0),24,5,(1,17,8),40,'Extending the castle skyline'),
 ('wall',(-6,9,0),12,1,(0,10,5),32,'Masonry around the courtyard'),
 ('wall',(6,9,0),12,1,(0,10,5),32,'Masonry around the courtyard'),
 ('gatehouse',(0,9,0),33,30,(0,8,4),23,'Opening a passage into the courtyard'),
]
nframes=sum(r[2]+r[3] for r in sequence)+65
state={'i':0,'chapter':-1,'caption':'','objects':[], 'angle':.42, 'focus':Vector((-4,-6,2.6)), 'distance':12.0}
def label():
    if bpy.context.area != area: return
    width=bpy.context.region.width; height=bpy.context.region.height
    scale=max(.88,min(2,width/1140))
    x=round(28*scale); y=round(38*scale)
    blf.size(0,round(14*scale)); blf.color(0,.86,.82,.71,1)
    blf.position(0,x,y+round(34*scale),0); blf.draw(0,'A E T H E R I A    /    M A K I N G   O F')
    blf.size(0,round(23*scale)); blf.color(0,.97,.95,.89,1)
    blf.position(0,x,y,0); blf.draw(0,state['caption'])
bpy.types.SpaceView3D.draw_handler_add(label,(), 'WINDOW','POST_PIXEL')

def collect(name):
    """Run the same generator and retain its construction order per closed solid."""
    original=globals_a['shape']
    solids=[]
    def stage(points,faces,color,mat=0):
        if isinstance(color,list): color=random.choice(color)
        solids.append((list(points),list(faces),color,mat))
    globals_a['shape']=stage
    random.seed(sum(name.encode()))
    try: a['models'][name]()
    finally: globals_a['shape']=original
    return solids

def assemble(name, location, solids, n):
    for key in ('V','F','COLORS','M'): globals_a[key].clear()
    for args in solids: globals_a['shape'](*args)
    verts=globals_a['V']; faces=globals_a['F']
    if not verts: return
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    for mat in a['mats']: mesh.materials.append(mat)
    mesh.polygons.foreach_set('material_index',globals_a['M'])
    colors=mesh.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT')
    colors.data.foreach_set('color',[v for col in globals_a['COLORS'] for v in col])
    mesh.color_attributes.active_color=colors
    bm=bmesh.new(); bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(mesh); bm.free()
    obj=bpy.data.objects.new(f'{name} · assembly {n+1:02}',mesh)
    state['collection'].objects.link(obj); obj.location=location

def advance():
    try:
        i=state['i']; base=0
        if i>=nframes:
            (frames/'complete').write_text(str(i))
            bpy.ops.wm.quit_blender(); return
        for chapter,row in enumerate(sequence):
            name,loc,duration,hold,focus,dist,caption=row
            if i<base+duration+hold:
                age=i-base
                if chapter!=state['chapter']:
                    state['chapter']=chapter; state['solids']=collect(name)
                    col=bpy.data.collections.new(caption); bpy.context.scene.collection.children.link(col)
                    state['collection']=col
                solids=state['solids']
                if age<duration: assemble(name,loc,solids[round(age*len(solids)/duration):round((age+1)*len(solids)/duration)],age)
                break
            base+=duration+hold
        else:
            focus=(0,4.5,4.8); dist=52; caption='The village and castle, assembled in Blender'
        state['caption']=caption
        state['distance']+=(dist-state['distance'])*.13
        state['focus']=state['focus'].lerp(Vector(focus),.13)
        az=.38+math.sin(i*.010)*.26
        vector=Vector((math.sin(az),-math.cos(az),.40 if i<base else .43))
        view.view_rotation=(-vector).to_track_quat('-Z','Y')
        view.view_location=state['focus']
        view.view_distance=state['distance']
        area.tag_redraw()
        state['i']+=1
        bpy.app.timers.register(capture,first_interval=.075)
    except Exception:
        (frames/'error').write_text(traceback.format_exc())
        bpy.ops.wm.quit_blender()
    return None

def capture():
    try:
        with bpy.context.temp_override(window=win,area=area):
            bpy.ops.screen.screenshot(filepath=str(frames/f"frame_{state['i']:04}.png"))
        bpy.app.timers.register(advance,first_interval=.001)
    except Exception:
        (frames/'error').write_text(traceback.format_exc())
        bpy.ops.wm.quit_blender()
    return None

bpy.app.timers.register(advance,first_interval=1.5)
