"""Acorda Portugal: offline production art for the 19 earned arenas.
Run: blender -b -t 6 --python scripts/render_merit_cinematic.py -- [slug...]
The color and depth frames are rendered from the same real 3D set. The game
reprojects them in depth in real time; no floating mesh icons or stock videos.
"""
import bpy, math, sys, os, random, time
from mathutils import Vector
from pathlib import Path
from math import sin,cos,pi
ROOT=Path(__file__).resolve().parents[1]
OUT=Path(os.environ.get("MERIT_RENDER_DIR","/tmp/merit-cinematic"))
OUT.mkdir(parents=True,exist_ok=True)
# art, theme, bronze/structural tint, practical light, complementary light
DESIGNS={
 'portugal':('Génese Lusitana.jfif','armillary','a07837','54eca5','f5ca7a'),
 'futebol-portugues':('Estádio do Fim dos Tempos.jfif','stadium','647c82','88f5c5','f2d077'),
 'historia':('Cidadela de Guimarães.jpg','citadel','927052','ffb25d','ffd291'),
 'gastronomia':('Tasca da Saudade.jpg','banquet','9f6733','ffb56b','ffdc98'),
 'geografia':('Floresta dos Açores.jpg','ocean','526f6c','65e9b7','afe5ff'),
 'atualidade':('Metrópole Tejo.jfif','news','586d8a','93e4ff','f4ce81'),
 'cultura':('Terreiro Dourado.jpg','tiles','8c98ab','79baff','ffcb79'),
 'portugal-politico':('Hemiciclo dos Fundadores.jpg','senate','b39569','f5d490','79e2b9'),
 'empresas-portuguesas':('Baixa Futurista.jpg','finance','58707c','84dbff','f9d487'),
 'ciencia-tecnologia':('Nexus Neural.jpg','reactor','583b80','76ddff','bd91fe'),
 'personalidades':('Panteão dos Reis.jpg','pantheon','9b754e','fadc98','b2bbff'),
 'mundo':('Vértice Cósmico.jpg','observatory','546f8d','7dd9ff','86cbb0'),
 'desporto':('Glória Eterna.jpg','olympic','88734b','ffda8c','fc9364'),
 'humor':('Tribunal Barroco.jpg','cabaret','914f6e','f9a4e0','ffd18a'),
 'musica':('Alfama 2077.jpg','sound','775477','de9eff','ffd391'),
 'cinema-tv':('Galeria dos Espelhos.jpg','cinema','826b41','ffe0a2','9cdaff'),
 'desafio-visual':('Observatório das Profundezas.jfif','optics','50787f','8cffe9','63b2ff'),
 'modo-maluco':('Fenda do Tempo.jpg','paradox','695088','d9a1ff','37e6d9'),
 'trono':('Sala do Trono.jpg','royal','bc9044','ffdaa0','6df0b6'),
}
def col(h):
 return tuple((int(h[i:i+2],16)/255/12.92 if int(h[i:i+2],16)/255<=.04045 else ((int(h[i:i+2],16)/255+.055)/1.055)**2.4) for i in (0,2,4))+(1,)
def material(n, h, metal=0, rough=.35, grain=0, emit=0):
 m=bpy.data.materials.new(n);m.use_nodes=True;m.diffuse_color=col(h)
 nt=m.node_tree; p=nt.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=col(h);p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough
 if emit:p.inputs['Emission Color'].default_value=col(h);p.inputs['Emission Strength'].default_value=emit
 if grain:
  tex=nt.nodes.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=55 if metal else 14;tex.inputs['Detail'].default_value=3.0;tex.inputs['Roughness'].default_value=.65
  bump=nt.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=grain;bump.inputs['Distance'].default_value=.035 if metal else .09
  nt.links.new(tex.outputs['Fac'],bump.inputs['Height']);nt.links.new(bump.outputs['Normal'],p.inputs['Normal'])
  remap=nt.nodes.new('ShaderNodeMapRange');remap.inputs['To Min'].default_value=max(.05,rough-.13);remap.inputs['To Max'].default_value=min(.95,rough+.15);nt.links.new(tex.outputs['Fac'],remap.inputs[0]);nt.links.new(remap.outputs[0],p.inputs['Roughness'])
 return m
def finish(obj,mat,bevel=0,smooth=False):
 if mat:obj.data.materials.append(mat)
 if bevel:
  mod=obj.modifiers.new('Precision machined edges','BEVEL');mod.width=bevel;mod.segments=3
  mod=obj.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
 if smooth:
  for p in obj.data.polygons:p.use_smooth=True
 return obj
def box(name,loc,dimensions,mat,bevel=.04,rot=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=(0,0,rot));o=bpy.context.object;o.name=name;o.dimensions=dimensions;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);return finish(o,mat,bevel)
def cyl(name,loc,radius,height,mat,vert=96,bevel=.04,rot=None):
 bpy.ops.mesh.primitive_cylinder_add(vertices=vert,radius=radius,depth=height,location=loc);o=bpy.context.object;o.name=name
 if rot:o.rotation_euler=rot
 return finish(o,mat,bevel,True)
def mesh(name,verts,faces,mat,smooth=False):
 me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update();o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);return finish(o,mat,0,smooth)
def pipe(name,points,r,mat):
 cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.resolution_u=16;cu.bevel_depth=r;cu.bevel_resolution=4
 spl=cu.splines.new('POLY');spl.points.add(len(points)-1)
 for p,co in zip(spl.points,points):p.co=(*co,1)
 obj=bpy.data.objects.new(name,cu);bpy.context.collection.objects.link(obj);obj.data.materials.append(mat);return obj
def ring(name,r,z,mat,t=.025,a=0,b=2*pi,y=0,x=0):
 pts=[(x+r*cos(a+(b-a)*i/144),y+r*sin(a+(b-a)*i/144),z) for i in range(145)]
 return pipe(name,pts,t,mat)
def frame(name,r,cy,z,mat,t=.04,start=0,end=pi,x=0):
 pts=[(x+r*cos(start+(end-start)*i/128),cy,z+r*sin(start+(end-start)*i/128)) for i in range(129)]
 return pipe(name,pts,t,mat)
def area(n,loc,target,energy,color,size=5):
 l=bpy.data.lights.new(n,'AREA');l.energy=energy;l.color=col(color)[:3];l.shape='DISK';l.size=size;o=bpy.data.objects.new(n,l);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def ring_deck(theme,r,z=.08):
 # Visible foyer floor, not a floating trophy podium. Each set has an
 # exclusive surface and real inlays, with narrow integrated lighting.
 stone=theme in ('citadel','senate','pantheon','royal','armillary','tiles','banquet')
 theatre=theme in ('cabaret','cinema','sound','banquet')
 sport=theme in ('stadium','olympic')
 shape=128 if not theme in ('finance','news','reactor','paradox') else 12
 def slab(n,z0,rr,h,mat,v=shape):
  ob=cyl(n,(0,0,z0),rr,h,mat,v,.075);return ob
 slab('Foundation',z-.22,r+.10,.30,M['dark'])
 slab('Machined bronze fascia',z-.06,r+.06,.10,M['metal'])
 slab('Exclusive arena surface',z+.065,r,.115,(M['grass'] if theme=='stadium' else M['track']) if sport else M['woodfloor'] if theatre else M['marble'] if stone else M['floor'])
 if sport:
  if theme=='stadium':
   # Fine, level turf stripes and real pitch markings.
   for i in range(-10,11):
    x=i*.5;length=2*math.sqrt(max(.1,r*r-x*x))-.18
    box('Mown turf strip',(x,0,z+.125),(.49,length,.012),M['grass'] if i%2 else M['grass2'],.008)
   for x in (-3.75,3.75):pipe('Painted football touchline',[(x,-3.65,z+.139),(x,3.65,z+.139)],.016,M['ivory'])
   for y in (-3.65,0,3.65):pipe('Painted football line',[(-3.75,y,z+.139),(3.75,y,z+.139)],.016,M['ivory'])
   ring('Centre circle',1.40,z+.139,M['ivory'],.017)
  else:
   for i in range(5):ring('Athletics lane markings',r-.28-i*.25,z+.128,M['ivory'],.013,pi*.96,pi*2.04)
   for s in (-1,1):
    for j in range(7):
     x=s*(2.5+.40*j);box('Start line',(x,-3.84,z+.128),(.038,1.15,.011),M['ivory'],.006,s*.30)
 elif theatre:
  for j in range(-23,24):
   x=j*.25;length=2*math.sqrt(max(.1,r*r-x*x))-.18
   if length>.3:box('Fine timber seam',(x,0,z+.125),(.009,length,.007),M['dark'],.002)
  for rr in (r-.20,r-.40):ring('Flush gilded stage edge',rr,z+.128,M['gold'],.017)
 elif stone:
  for i in range(-6,7):
   for j in range(-6,7):
    x=i*.82;y=j*.82
    if math.hypot(x,y)<r-.61:
     ma=M['marble'] if theme not in ('tiles','royal') else M['marbleL']
     box('Individually laid stone tile',(x,y,z+.124),(.81,.81,.018),ma,.009)
     if theme=='tiles':
      box('Glazed ceramic central diamond',(x,y,z+.14),(.39,.39,.010),M['blue'],.008,pi/4)
      for dx,dy in [(-.30,-.30),(.30,-.30),(.30,.30),(-.30,.30)]:
       box('Hand-painted tile rosette',(x+dx,y+dy,z+.141),(.11,.11,.008),M['blue'],.005,pi/4)
     elif theme=='royal' and (i+j)%2==0:
      box('Royal marble inlay',(x,y,z+.140),(.27,.27,.008),M['gold'],.005,pi/4)
     elif theme=='senate' and (i+j)%3==0:
      box('Bronze marble ornament',(x,y,z+.140),(.21,.21,.008),M['gold'],.005,pi/4)
  for rr in (r-.18,r-.38,r*.72):ring('Inlaid solid brass',rr,z+.146,M['gold'],.014)
 else:
  for i in range(12):
   a=i*2*pi/12
   ring('Machined light channel',r-.25,z+.135,M['emit'],.013,a+.04,a+.30)
   ring('Brushed rail inset',r-.45,z+.135,M['metal'],.023,a+.02,a+.43)
   for rr in (r*.64,r*.67):ring('Inset light trace',rr,z+.133,M['secondary'],.012,a+.07,a+.34)
  for i in range(12):
   a=i*pi/6
   pipe('Floor panel joint',[(r*.59*cos(a),r*.59*sin(a),z+.132),((r-.62)*cos(a),(r-.62)*sin(a),z+.132)],.008,M['dark'])
 # Grounded recessed warm practical lights, rather than a luminous outline.
 for i in range(16):
  a=i*2*pi/16
  box('Recessed architectural marker',((r-.12)*cos(a),(r-.12)*sin(a),z+.132),(.23,.05,.024),M['secondary'],.012,a+pi/2)
def pylons(theme,side):
 x=side*5.25;y=1.2
 if theme in ('citadel','senate','pantheon','royal','armillary','tiles','banquet'):
  r=.24 if theme in ('citadel','banquet') else .29
  # monument: layered plinth, twenty flutes and ornate trim (no primitive icon).
  for z,sz,h,m in [(.25,.90,.25,M['stone']),(.43,.75,.10,M['gold']),(.51,.68,.10,M['stone']),(3.69,.64,.13,M['gold']),(3.82,.83,.15,M['stone']),(3.94,.96,.08,M['metal'])]:
   box('Carved architectural cornice',(x,y,z),(sz,sz*.78,h),m,.055)
  cyl('Fluted column',(x,y,2.1),r,3.16,M['stone'],64,.025)
  for i in range(18):
   a=2*pi*i/18;cx=x+(r-.012)*cos(a);cy=y+(r-.012)*sin(a)
   pipe('Flute',( (cx,cy,.62),(cx,cy,3.64) ),.024,M['metal'] if theme=='royal' else M['stone'])
  for z in (.62,.72,3.50,3.59):cyl('Column collar',(x,y,z),r+.045,.045,M['gold'],64,.012)
  if theme=='tiles':
   for j in range(16):
    z=.8+j*.174
    box('Hand glazed blue tile',(x,y-.35,z),(.39,.038,.153),M['blue'] if j%2 else M['stone'],.02)
    box('Glazed tile inset',(x,y-.38,z),(.12,.018,.12),M['gold'],.012,pi/4)
  if theme in ('royal','pantheon','senate'):
   for i in range(2):
    cx=x+side*(.42+.45*i)
    box('Carved side panel',(cx,y+.45,1.7),(.38,.13,2.73),M['wood'],.05)
    box('Inlay',(cx,y+.36,1.7),(.29,.032,2.52),M['metal'],.016)
 else:
  # slender architectural truss with bevels, structural bolts and metal/grille inserts.
  for z in (.19,.33):
   box('Pylon base',(x,y,z),(.85,.76,.14),M['metal'] if z>.2 else M['dark'],.05)
  for off in (-.22,.22):
   pipe('Structural strut',[(x+off,y,.38),(x+off,y,2.7),(x+off*1.35,y+.16,3.66)],.045,M['metal'])
  box('Recessed vertical casing',(x,y,1.89),(.36,.29,2.95),M['dark'],.06)
  box('Brushed vertical casing',(x,y-.18,1.89),(.24,.065,2.79),M['metal'],.025)
  for z in [0.61+i*.25 for i in range(11)]:
   box('Vent grille',(x,y-.225,z),(.17,.032,.055),M['dark'],.01)
  pipe('Practical LED',( (x-side*.19,y-.24,.52),(x-side*.19,y-.24,3.36) ),.022,M['emit'])
  for z in (.49,3.46):
   box('Pylon light module',(x,y-.20,z),(.39,.25,.19),M['dark'],.05)
   box('Frosted light diffuser',(x,y-.343,z),(.28,.025,.085),M['secondary'],.015)
def detailed_lamp(loc,ang=0):
 x,y,z=loc
 box('Spotlight heat-sink',(x,y,z),(.22,.28,.22),M['dark'],.05)
 cyl('Optical reflector',(x,y-.18,z),.094,.10,M['gold'],64,.02,(pi/2,0,0))
 cyl('Frosted lamp lens',(x,y-.24,z),.068,.022,M['white'],64,.012,(pi/2,0,0))
def thematic(theme):
 # All props are attached to the architecture. Open center remains the panorama.
 if theme in ('stadium','olympic'):
  # Stadium tunnel + actual lane inlays; floodlight towers, no toy medals.
  for i in range(3):
   rr=4.0+i*.20;ring('Regulation track lane',rr,.215,M['ivory'],.012,pi*.99,pi*2.01)
  for side in (-1,1):
   x=side*5.25
   for z in (2.65,2.92,3.19):
    for j in range(4):detailed_lamp((x+(j-1.5)*.24,1.9,z))
   box('Floodlight housing',(x,2.0,2.92),(1.15,.22,1.02),M['dark'],.08)
   pipe('Floodlight support',[(x,2.09,.25),(x,2.09,2.92)],.057,M['metal'])
   for a in range(3):box('Starting gate rail',(side*(2.5+a*.38),1.6,.24),(.22,.54,.08),M['metal'],.03)
 elif theme in ('armillary','royal','pantheon','senate','tiles','citadel'):
  # Fine engraved arch and sculpted architecture over the panoramic opening.
  if theme in ('citadel','armillary','tiles','pantheon'):
   for r,t,m in [(5.22,.13 if theme=='citadel' else .075,M['stone']),(5.10,.038,M['gold']),(5.01,.013,M['metal'])]:
    frame('Decorative arched cornice',r,1.12,.87,m,t,0,pi)
   for i in range(23 if theme=='citadel' else 17):
    count=23 if theme=='citadel' else 17
    a=pi*(i+.5)/count
    x=5.17*cos(a);z=.87+5.17*sin(a)
    ob=box('Masonry arch block',(x,1.11,z),(.46 if theme=='citadel' else .26,.33,.32 if theme=='citadel' else .23),M['stone'],.045);ob.rotation_euler[1]=a-pi/2
   if theme=='armillary':
    for r in (4.92,5.35):frame('Bronze armillary architectural chase',r,1.14,.87,M['gold'],.028,.07,pi-.07)
    for i in range(35):
     a=pi*(i+.5)/35
     pipe('Engraved armillary gradation',[(4.94*cos(a),1.04,.87+4.94*sin(a)),(5.08*cos(a),1.04,.87+5.08*sin(a))],.012,M['metal'])
  else:
   # The civic and royal interiors are open to their actual architecture.
   for side in (-1,1):
    x=side*4.85
    for j in range(4):
     cyl('Ceremonial bronze baluster',(x+side*.30*j,1.55,.61),.065,.85,M['gold'],40,.016)
    pipe('Handcrafted railing',[(x,1.55,1.04),(x+side*.9,1.55,1.04)],.045,M['gold'])
  if theme in ('royal','pantheon','citadel','senate'):
   for side in (-1,1):
    x=side*4.50;y=1.5
    for z,rr,h,m in [(.23,.36,.25,M['stone']),(.40,.28,.10,M['gold']),(.75,.16,.66,M['stone']),(1.11,.26,.08,M['gold'])]:cyl('Brazier pier',(x,y,z),rr,h,m,64,.04)
    cyl('Bronze light bowl',(x,y,1.20),.31,.13,M['gold'],64,.03)
    cyl('Inlaid practical',(x,y,1.28),.24,.045,M['emit'],64,.014)
  if theme=='royal':
   # Raised red carpet procession and gold edging leading to the real throne beyond.
   box('Crimson velvet carpet',(0,-.8,.244),(1.76,7.2,.045),M['royalcarpet'],.012)
   for x in (-.85,.85):pipe('Embroidered carpet edge',[(x,-4.38,.271),(x,2.75,.271)],.016,M['gold'])
   for y in [-3.5,-2.5,-1.5,-.5,.5,1.5]:
    box('Woven carpet inlay',(0,y,.271),(.45,.045,.009),M['gold'],.008)
 elif theme in ('news','finance','sound','optics','observatory','reactor','paradox','ocean'):
  # Technical arcs, inset plaques and dense panel assembly, subtle high-tech lighting.
  for s in (-1,1):
   x=s*4.45;y=1.75
   for z in (.35,.48):
    box('Technical side console base',(x,y,z),(1.22,.63,.16),M['dark'],.05)
   box('Instrument panel',(x,y-.12,.66),(1.15,.42,.23),M['metal'],.04)
   for j in range(11):
    box('Calibrated illuminated indicator',(x+(j-5)*.087,y-.35,.69),(.036,.024,.075),M['emit'] if j%3 else M['secondary'],.008)
   for j in range(5):
    box('Vented alloy panel',(x+(j-2)*.2,y-.12,.795),(.14,.37,.025),M['dark'],.01)
  if theme in ('reactor','paradox','optics','observatory'):
   for r,t,m in [(5.05,.10,M['dark']),(4.98,.039,M['metal']),(4.91,.023,M['emit']),(4.82,.017,M['secondary'])]:
    frame('Optical aperture',r,1.22,1.3,m,t,.03,pi-.03)
   for j in range(24):
    a=pi*(j+.5)/24; x=5.04*cos(a);z=1.3+5.04*sin(a)
    box('Aperture machined segment',(x,1.2,z),(.16,.27,.12),M['metal'],.025)
  if theme=='ocean':
   for side in (-1,1):
    for x in (side*4.15,side*4.60,side*5.05):
     cyl('Observation rail support',(x,1.8,.72),.04,1.02,M['metal'],40,.012)
    pipe('Brushed observation deck balustrade',[(side*4.05,1.8,1.22),(side*5.65,1.8,1.22)],.035,M['metal'])
  if theme=='sound':
   for side in (-1,1):
    x=side*4.75;y=1.6
    box('Professional sound reinforcement',(x,y,1.70),(.74,.53,2.1),M['dark'],.075)
    for z,rr in [(1.13,.25),(1.83,.24),(2.34,.14)]:
     cyl('Recessed speaker baffle',(x,y-.292,z),rr,.056,M['metal'],64,.018,(pi/2,0,0))
     cyl('Acoustic fibre cone',(x,y-.330,z),rr*.84,.045,M['dark'],64,.018,(pi/2,0,0))
     cyl('Speaker dust cap',(x,y-.365,z),rr*.29,.034,M['metal'],48,.012,(pi/2,0,0))
  if theme in ('news','finance','sound'):
   for s in (-1,1):
    for i in range(7):
     x=s*(3.65+i*.265);z=.75+.105*(i%4)
     box('Broadcast mixer module',(x,1.95,.45+z*.5),(.19,.27,z),M['dark'],.035)
     for j in range(3):
      box('Live signal stripe',(x,1.79,.44+z-.08*j),(.12,.023,.021),M['emit'],.008)
 elif theme in ('cabaret','cinema','banquet'):
  for side in (-1,1):
   # Real pleated fabric, floor-to-ceiling side curtains.
   v=[];f=[];n=40;k=15
   for j in range(k+1):
    z=.05+5.25*j/k; draw=.38*sin(pi*j/k)
    for i in range(n+1):
     x=side*(4.4+1.55*i/n+draw);y=1.15+.12*cos(i/n*2*pi*12)
     v.append((x,y,z))
   for j in range(k):
    for i in range(n):
     a=j*(n+1)+i;f.append((a,a+1,a+n+2,a+n+1))
   o=mesh('Velvet drapery',v,f,M['velvet'],True)
   solid=o.modifiers.new('Heavy cloth','SOLIDIFY');solid.thickness=.035
   pipe('Gold curtain tie',[(side*(4.9+.1*cos(i/24*2*pi)),1.0+.12*sin(i/24*2*pi),1.55) for i in range(25)],.044,M['gold'])
   for j in range(3):detailed_lamp((side*(3.85+j*.38),1.75,4.40))
  frame('Theatre proscenium',5.10,1.28,.72,M['gold'],.052,0,pi)
  frame('Fine decorative trim',4.97,1.29,.72,M['metal'],.018,0,pi)
 # Extra thin illuminated rails and actual fastener housings.
 for side in (-1,1):
  for j in range(5):
   x=side*(2.67+j*.33);y=-.12+(.16*j)
   cyl('In-floor bolt',(x,y,.218),.035,.018,M['metal'],24,.006)
def backdrop(camera,file):
 s=bpy.context.scene
 distance=28
 forward=camera.rotation_euler.to_matrix()@Vector((0,0,-1));right=camera.rotation_euler.to_matrix()@Vector((1,0,0));up=camera.rotation_euler.to_matrix()@Vector((0,1,0))
 center=camera.location+forward*distance
 width=distance*camera.data.sensor_width/camera.data.lens*1.004
 height=width*s.render.resolution_y/s.render.resolution_x
 verts=[center-right*width/2-up*height/2,center+right*width/2-up*height/2,center+right*width/2+up*height/2,center-right*width/2+up*height/2]
 mat=bpy.data.materials.new('Panoramic environmental plate');mat.use_nodes=True;nt=mat.node_tree;nt.nodes.clear()
 output=nt.nodes.new('ShaderNodeOutputMaterial');em=nt.nodes.new('ShaderNodeEmission');em.inputs['Strength'].default_value=.86
 img=nt.nodes.new('ShaderNodeTexImage');img.image=bpy.data.images.load(str(ROOT/'public/arenas'/file));img.interpolation='Linear';nt.links.new(img.outputs['Color'],em.inputs['Color']);nt.links.new(em.outputs[0],output.inputs[0])
 o=mesh('Environmental panorama',verts,[(0,1,2,3)],mat);uv=o.data.uv_layers.new(name='Screen UV');im=img.image;aspect=im.size[0]/im.size[1];target=width/height
 u=(1-target/aspect)/2 if aspect>target else 0;v=(1-aspect/target)/2 if aspect<target else 0
 for i,p in enumerate([(u,v),(1-u,v),(1-u,1-v),(u,1-v)]):uv.data[i].uv=p
 return o
def render(slug):
 start=time.time()
 bpy.ops.wm.read_factory_settings(use_empty=True)
 scene=bpy.context.scene
 file,theme,metal,primary,second=DESIGNS[slug]
 global M
 mcolor=metal
 M={'metal':material('Brushed alloy',mcolor,.78,.27,.19),'gold':material('Polished bronze inlay','d3ae66',.88,.21,.10),'dark':material('Black titanium','172027',.64,.32,.16),'floor':material('Polished stone floor','1b2428' if theme not in ('citadel','banquet','royal') else '352b24',.38,.29,.26),'stone':material('Carved limestone',mcolor,.10,.46,.25),'wood':material('Dark rosewood','44252a',.18,.36,.24),'blue':material('Portuguese ceramic glaze','164b84',.12,.17,.10),'velvet':material('Heavy theatre velvet','310c1d' if theme!='cinema' else '1c153a',0,.66,.28),'emit':material('Practical LED',primary,.18,.22,0,.92),'secondary':material('Warm light',second,.12,.20,0,.72),'white':material('Frosted optics','f2eee4',.09,.28,0,1.35)}
 M.update({'track':material('Vulcanised dark athletics track','542725',.02,.68,.38),'ivory':material('Matt regulation markings','eee2ca',.05,.48,.12),'woodfloor':material('Dark polished stage hardwood','392218',.16,.29,.26),'marble':material('Dark polished limestone','4a463d',.12,.24,.25),'marbleL':material('Warm honed limestone','6d6554',.09,.28,.18),'grass':material('Turf blade colour','244c2a',.0,.62,.44),'grass2':material('Alternate mown turf','315a35',.0,.62,.44)})
 if theme in ('olympic','cabaret','royal'):
  # Darker grounded materials for the flagship stages; light comes from
  # realistic practicals, not an over-exposed plastic sculpture.
  M['track']=material('Premium textured burgundy track','251311',0,.78,.45)
  M['woodfloor']=material('Dark stained theatre oak','20110e',.05,.38,.35)
  M['marbleL']=material('Polished dark royal marble','25231d',.13,.27,.25)
  M['royalcarpet']=material('Crimson woven wool','6d0614',0,.83,.44)
 else:M['royalcarpet']=M['velvet']
 scene.render.engine='BLENDER_EEVEE_NEXT'
 scene.eevee.use_raytracing=True
 scene.eevee.taa_render_samples=int(os.getenv("MERIT_SAMPLES","20"))
 scene.render.resolution_x=int(os.getenv("MERIT_WIDTH","1280"));scene.render.resolution_y=round(scene.render.resolution_x*9/16);scene.render.resolution_percentage=100
 scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB'
 scene.view_settings.view_transform='Standard';scene.view_settings.look='None';scene.view_settings.exposure=-.08
 scene.world=bpy.data.worlds.new('Evening world');scene.world.use_nodes=True;scene.world.node_tree.nodes.get('Background').inputs[0].default_value=col('70899e');scene.world.node_tree.nodes.get('Background').inputs[1].default_value=.35
 bpy.ops.object.camera_add(location=(0,-13.1,2.65));camera=bpy.context.object;camera.rotation_euler=(Vector((0,.3,2.80))-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.lens=39;camera.data.clip_end=50;scene.camera=camera
 backdrop(camera,file)
 ring_deck(theme,5.85,.08)
 if theme not in ('cabaret','cinema','stadium','olympic','royal'):
  for s in (-1,1):pylons(theme,s)
 thematic(theme)
 area('Large softbox',(0,-5,7.2),(0,0,1.0),1200,'fce2bd',7)
 area('Left bounce',(-5,-1,4.7),(0,0,1.8),470,primary,4)
 area('Right rim',(5,2,5.2),(0,0,1.4),780,second,3)
 area('Overhead practical',(0,1.5,6.7),(0,0,.2),900,'ffffff',5)
 # Real camera Z, normalized for depth reprojection on Android/WebGL.
 bpy.context.view_layer.use_pass_z=True
 scene.use_nodes=True; nt=scene.node_tree;nt.nodes.clear();rl=nt.nodes.new('CompositorNodeRLayers')
 comp=nt.nodes.new('CompositorNodeComposite');glare=nt.nodes.new('CompositorNodeGlare');glare.glare_type='FOG_GLOW';glare.quality='HIGH';glare.threshold=1.6;glare.size=8;nt.links.new(rl.outputs['Image'],glare.inputs[0]);nt.links.new(glare.outputs[0],comp.inputs[0])
 mp=nt.nodes.new('CompositorNodeMapRange');mp.inputs[1].default_value=7;mp.inputs[2].default_value=28;mp.inputs[3].default_value=0;mp.inputs[4].default_value=1;mp.use_clamp=True;nt.links.new(rl.outputs['Depth'],mp.inputs[0])
 depth=nt.nodes.new('CompositorNodeOutputFile');depth.base_path=str(OUT);depth.file_slots[0].path=slug+'-depth-';depth.format.file_format='PNG';depth.format.color_mode='BW';depth.format.color_depth='8';nt.links.new(mp.outputs[0],depth.inputs[0])
 scene.render.filepath=str(OUT/(slug+'.png'));bpy.ops.render.render(write_still=True)
 p=OUT/(slug+'-depth-0001.png')
 if p.exists():p.rename(OUT/(slug+'-depth.png'))
 print('CINEMATIC COMPLETE',slug,round(time.time()-start,1),flush=True)
if __name__=='__main__':
 args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
 for slug in args or DESIGNS: render(slug)
