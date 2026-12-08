"""Original 3D Vasco character. blender -b -t 6 --python scripts/render-presenter.py"""
import bpy,math,os
from mathutils import Vector
from math import sin,cos,pi
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
def mat(name,c,r=.42,metal=0,sub=0):
 m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=r;p.inputs['Metallic'].default_value=metal;p.inputs['Subsurface Weight'].default_value=sub;return m
skin=mat('Olive skin',(.57,.30,.18),.48,0,.085);ear=mat('Inner ear',(.32,.095,.07),.57);lips=mat('Natural lips',(.29,.075,.055),.45);inner=mat('Mouth interior',(.045,.009,.009),.65);teeth=mat('Ivory teeth',(.88,.81,.65),.37);hair=mat('Espresso hair',(.024,.012,.008),.32);hairlite=mat('Hair highlights',(.065,.033,.019),.31);eye=mat('Eye ivory',(.93,.88,.79),.27);iris=mat('Hazel iris',(.10,.055,.022),.25);pupil=mat('Pupil',(.008,.009,.006),.19);suit=mat('Midnight velvet',(.018,.035,.046),.42);lapel=mat('Satin lapels',(.025,.073,.077),.29);shirt=mat('Ivory shirt',(.82,.87,.83),.54);tie=mat('Emerald silk',(.012,.29,.135),.34);gold=mat('Brushed gold',(.83,.51,.14),.26,.72);red=mat('Crimson enamel',(.50,.018,.026),.27,.1)
def put(o,m):
 o.data.materials.append(m)
 if o.type=='MESH':
  for p in o.data.polygons:p.use_smooth=True
 return o
def ell(name,loc,scale,m,rot=None):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=36,ring_count=24,location=loc);o=bpy.context.object;o.name=name;o.scale=scale
 if rot:o.rotation_euler=rot
 return put(o,m)
def mesh(name,verts,faces,m,sub=0):
 me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update();o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);put(o,m)
 if sub:
  mod=o.modifiers.new('Sculpt smoothing','SUBSURF');mod.levels=mod.render_levels=sub
 return o
def ringform(name,rings,m,n=48,sub=2):
 vs=[];fs=[]
 for z,rx,ry,cy in rings:vs.extend((rx*cos(2*pi*i/n),cy+ry*sin(2*pi*i/n),z) for i in range(n))
 for j in range(len(rings)-1):
  for i in range(n):fs.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
 fs += [tuple(range(n-1,-1,-1)),tuple((len(rings)-1)*n+i for i in range(n))]
 return mesh(name,vs,fs,m,sub)
def curve(name,points,r,m):
 c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.resolution_u=16;c.bevel_depth=r;c.bevel_resolution=4;s=c.splines.new('BEZIER');s.bezier_points.add(len(points)-1)
 for p,v in zip(s.bezier_points,points):p.co=v;p.handle_left_type=p.handle_right_type='AUTO'
 o=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(o);o.data.materials.append(m);return o
def panel(name,points,m):
 o=mesh(name,points,[tuple(range(len(points)))],m);sol=o.modifiers.new('Tailored thickness','SOLIDIFY');sol.thickness=.025;b=o.modifiers.new('Soft seam','BEVEL');b.width=.022;b.segments=3;return o
ringform('Jacket',[(.02,.63,.3,.04),(.12,.69,.34,.04),(.48,.72,.36,.03),(.77,.73,.34,.04),(.96,.62,.30,.05),(1.10,.36,.235,.02),(1.16,.22,.21,0)],suit)
ell('Neck',(0,.015,1.22),(.165,.16,.28),skin)
panel('Shirt bib',[(-.29,-.29,1.12),(.29,-.29,1.12),(.18,-.393,.5),(0,-.409,.35),(-.18,-.393,.5)],shirt)
for s in (-1,1):
 panel('Collar',[(s*.18,-.305,1.15),(s*.34,-.332,1.03),(s*.16,-.418,.86),(0,-.396,1.04)],shirt)
 panel('Satin lapel',[(s*.33,-.287,1.1),(s*.52,-.30,.98),(s*.38,-.394,.80),(s*.46,-.399,.73),(s*.07,-.412,.29),(s*.22,-.397,.88)],lapel)
 curve('Gold shoulder seam',[(s*.35,-.28,1.03),(s*.61,-.25,.95),(s*.75,-.19,.82)],.008,gold)
panel('Silk tie',[(-.068,-.432,.94),(.068,-.432,.94),(.039,-.441,.8),(.09,-.447,.53),(0,-.462,.39),(-.09,-.447,.53),(-.039,-.441,.8)],tie)
ell('Tie knot',(0,-.435,.96),(.078,.039,.065),tie);ell('Pin rim',(-.4,-.418,.765),(.06,.018,.06),gold);ell('Pin enamel',(-.4,-.436,.765),(.044,.009,.044),tie);panel('Pin stripe',[(-.398,-.449,.806),(-.374,-.449,.793),(-.375,-.449,.74),(-.398,-.449,.727)],red)
ringform('Head sculpt',[(1.33,.085,.09,-.03),(1.38,.165,.15,-.035),(1.46,.242,.225,-.004),(1.60,.29,.26,.015),(1.76,.326,.277,.022),(1.90,.32,.273,.026),(2.03,.30,.253,.034),(2.17,.23,.193,.041),(2.22,.11,.11,.05),(2.23,.035,.035,.05)],skin)
for s in (-1,1):
 ell('Ear',(s*.315,.015,1.745),(.058,.060,.105),skin,(0,s*.14,0));ell('Ear concha',(s*.35,-.039,1.74),(.022,.012,.050),ear)
 ell('Eye',(s*.133,-.263,1.824),(.069,.030,.032),eye);ell('Iris',(s*.133,-.295,1.824),(.024,.012,.024),iris);ell('Pupil',(s*.133,-.304,1.824),(.013,.007,.016),pupil);ell('Eye catchlight',(s*.133-.009,-.31,1.835),(.008,.004,.008),eye)
 curve('Upper eyelid',[(s*.064,-.277,1.82),(s*.125,-.301,1.852),(s*.203,-.269,1.825)],.012,skin);curve('Lower eyelid',[(s*.064,-.274,1.82),(s*.132,-.295,1.798),(s*.203,-.264,1.825)],.007,skin);curve('Eyebrow',[(s*.065,-.282,1.895),(s*.14,-.291,1.915),(s*.219,-.251,1.899)],.018,hair)
ell('Nose bridge',(0,-.263,1.78),(.049,.05,.106),skin,(-.23,0,0));ell('Nose tip',(0,-.309,1.716),(.062,.066,.048),skin)
for s in (-1,1):ell('Nose wing',(s*.046,-.293,1.698),(.033,.039,.026),skin);ell('Nostril',(s*.038,-.329,1.687),(.017,.009,.008),inner)
vs=[];fs=[];N=72;R=18
for j in range(R+1):
 for i in range(N):
  a=2*pi*i/N;low=1.84+.16*max(0,-sin(a))-.09*max(0,sin(a))+.025*sin(a*3);th=j/R*math.acos(max(-1,min(1,(low-1.89)/.36)));vs.append((.331*sin(th)*cos(a),.045+.292*sin(th)*sin(a),1.89+.36*cos(th)))
for j in range(R):
 for i in range(N):fs.append((j*N+i,j*N+(i+1)%N,(j+1)*N+(i+1)%N,(j+1)*N+i))
mesh('Sculpted hair cap',vs,fs,hair,1)
for i in range(13):
 x=-.24+i*.037;curve('Swept sculpted strand',[(x,-.184,2.105-.08*abs(x)/.3),(x+.025,-.105,2.19-.06*abs(x)/.3),(x+.04,.03,2.223-.095*abs(x)/.3),(x+.045,.16,2.17-.10*abs(x)/.3)],.012,hairlite if i%4==0 else hair)
for s in (-1,1):ell('Sideburn',(s*.3,-.08,1.865),(.041,.045,.1),hair)
curve('Headset',[(-.337,.0,1.89),(-.37,-.04,1.78),(-.31,-.23,1.64),(-.21,-.31,1.59)],.009,gold);ell('Mic boom tip',(-.207,-.312,1.591),(.03,.017,.019),suit)
mouth=[]
def make_mouth(pose):
 for o in mouth:bpy.data.objects.remove(o,do_unlink=True)
 mouth.clear()
 w={'idle':.100,'open':.085,'round':.047,'smile':.115,'blink':.10}[pose];h={'idle':.006,'open':.046,'round':.039,'smile':.020,'blink':.006}[pose];z=1.568
 mouth.append(ell('Mouth contour',(0,-.257,z),(w+.011,.022,h+.009),lips));mouth.append(ell('Mouth cavity',(0,-.273,z),(w,.014,h),inner))
 if pose in ('open','smile'):mouth.append(ell('Visible upper teeth',(0,-.284,z+h*.55),(w*.81,.008,h*.22),teeth))
 mouth.append(curve('Lower lip',[(-w,-.268,z),(0,-.285,z-h-.004),(w,-.268,z)],.009,lips))
def aim(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(0,-6.8,1.82));cam=bpy.context.object;aim(cam,(0,0,1.19));cam.data.type='ORTHO';cam.data.ortho_scale=2.44;bpy.context.scene.camera=cam
def light(name,loc,energy,col,size):
 bpy.ops.object.light_add(type='AREA',location=loc);l=bpy.context.object;l.name=name;l.data.energy=energy;l.data.color=col;l.data.shape='DISK';l.data.size=size;aim(l,(0,0,1.38))
light('Warm key',(-2.2,-4,4.35),420,(1,.82,.66),3.1);light('Soft fill',(2.5,-3,2.4),180,(.70,.85,1),2.6);light('Emerald rim',(-2.2,1.7,2.7),580,(.10,1,.62),2);light('Gold rim',(2.2,.9,3.8),460,(1,.53,.17),1.5)
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=110;scene.cycles.use_denoising=False;scene.world.color=(.16,.16,.16);scene.render.resolution_x=scene.render.resolution_y=512;scene.render.resolution_percentage=100;scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA';scene.view_settings.view_transform='AgX'
out=os.path.join(os.getcwd(),'public','assets','presenter');os.makedirs(out,exist_ok=True)
for pose in ('idle','open','round','smile','blink'):
 make_mouth(pose);blink=pose=='blink'
 for o in bpy.data.objects:
  if o.name.startswith(('Eye','Iris','Pupil','Upper eyelid','Lower eyelid')) and o.type in ('MESH','CURVE'):o.hide_render=blink
 if blink:
  for s in (-1,1):curve('Blink line',[(s*.065,-.282,1.819),(s*.133,-.301,1.808),(s*.202,-.27,1.823)],.009,hair)
 scene.render.filepath=os.path.join(out,pose+'.png');bpy.ops.render.render(write_still=True)
