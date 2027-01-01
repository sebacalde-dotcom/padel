# Arma a los personajes en Blender 4.5 con el complemento MPFB, y les saca fotos. Prueba: todavía no están en el juego.
# Uso: blender -b --python tools/blender/personaje.py -- <fer|jochi|paloma|pajaro|gato|tincho> <carpeta de salida>
# Cada uno tiene su ficha en FICHAS: ahí van sólo rasgos, nunca fotos.
import bpy,bmesh,os,sys,time,math,random,importlib
from mathutils import Vector,Matrix,Quaternion
from mathutils.bvhtree import BVHTree
t0=time.time(); ID,OUT=sys.argv[sys.argv.index('--')+1:][:2]; random.seed(4)
M='bl_ext.user_default.mpfb.services.'
HS=importlib.import_module(M+'humanservice').HumanService; TS=importlib.import_module(M+'targetservice').TargetService; LS=importlib.import_module(M+'locationservice').LocationService
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc=bpy.context.scene; V=Vector
def sm(a,b,v): t=max(0,min(1,(v-a)/(b-a))); return t*t*(3-2*t)
def log(*a): print('>>',round(time.time()-t0,1),*a)
# ---------- fichas ----------
AMBOS=lambda n,w:[(n.replace('?',k),w) for k in 'lr']      # rasgo que va igual de los dos lados
EXP='expression/units/caucasian/'
REF=dict(alto=1.72,cuerpo=dict(age=.55,muscle=.68,weight=.56,proportions=.65),
  rasgos=[('head/head-square',.35),('chin/chin-width-incr',.5),('chin/chin-prominent-incr',.3),('neck/neck-scale-horiz-incr',.35),('torso/torso-vshape-incr',.35),('nose/nose-scale-horiz-incr',.3),('nose/nose-point-up',.2),('mouth/mouth-angles-up',.6),('mouth/mouth-scale-horiz-incr',.3)],
  )
FICHAS=dict(
 fer=dict(alto=1.72,cuerpo=dict(age=.55,muscle=.68,weight=1.,proportions=.5),
  rasgos=[('head/head-square',.3),('head/head-scale-horiz-incr',.15),('head/head-fat-incr',.12),('head/head-age-incr',.15),('chin/chin-width-incr',.5),('chin/chin-prominent-incr',.25),('neck/neck-scale-horiz-incr',.45),('torso/torso-scale-horiz-incr',.35),('torso/measure-shoulder-dist-decr',.35),('torso/torso-scale-depth-incr',.6),('torso/measure-waist-circ-incr',.7),('torso/measure-hips-circ-incr',.3),
   ('nose/nose-scale-horiz-incr',.35),('nose/nose-volume-incr',.35),('nose/nose-point-width-incr',.45),('nose/nose-scale-vert-incr',.1),
   ('mouth/mouth-scale-horiz-incr',.55),('mouth/mouth-angles-up',.9),('mouth/mouth-lowerlip-volume-decr',.35),('mouth/mouth-lowerlip-height-decr',.2),('mouth/mouth-upperlip-height-decr',.35),('mouth/mouth-trans-backward',.4),('mouth/mouth-laugh-lines-in',.6),(EXP+'mouth-corner-puller',.35),(EXP+'mouth-compression',.6),(EXP+'eye-left-slit',.4),(EXP+'eye-right-slit',.4)]
   +AMBOS('cheek/?-cheek-volume-incr',.35)+AMBOS('ears/?-ear-scale-incr',.15)+AMBOS('arms/?-upperarm-muscle-incr',.85)+AMBOS('arms/?-upperarm-fat-incr',.35)+AMBOS('arms/?-upperarm-shoulder-muscle-incr',.15)+AMBOS('arms/?-lowerarm-muscle-incr',1.)+AMBOS('arms/?-lowerarm-fat-incr',.3),
  piel=0xc08863,pelo=0x1f1a18,canoso=0x4d4642,musculosa=True,ancho=1.04,remera=0xa3a6ab,ribete=0x6d7076,barba='sombra',fuerza=1.35,grano=(.55,.95),canas=.8,labio=.6,rapado=.8,anteojos=False,gorra=0x1b1c20,pala=0xf5c542,atras=True,aros=True,cadena=True,manga=True,dientes=False),
 paloma=dict(alto=1.66,cuerpo=dict(age=.62,muscle=.70,weight=.60,proportions=.58),
  rasgos=[('head/head-round',.25),('head/head-square',.2),('forehead/forehead-temple-incr',.7),('head/head-age-incr',.35),('head/head-scale-vert-decr',.08),('chin/chin-prominent-incr',.15),('neck/neck-scale-horiz-incr',.25),('torso/torso-vshape-incr',.15),
   ('nose/nose-point-up',.35),('nose/nose-point-width-incr',.35),('nose/nose-scale-horiz-incr',.2),
   ('mouth/mouth-scale-horiz-incr',.6),('mouth/mouth-angles-up',1.),('mouth/mouth-lowerlip-volume-decr',.5),('mouth/mouth-lowerlip-height-decr',.4),('mouth/mouth-upperlip-height-decr',.3),('mouth/mouth-trans-backward',.5),('mouth/mouth-laugh-lines-in',.6),(EXP+'eye-left-opened-up',.15),(EXP+'eye-right-opened-up',.15)]
   +AMBOS('eyes/?-eye-height2-incr',.6)+AMBOS('eyes/?-eye-height1-incr',.4)+AMBOS('eyes/?-eye-height3-incr',.4)
   +AMBOS('cheek/?-cheek-volume-incr',.2)+AMBOS('ears/?-ear-scale-incr',.1)+AMBOS('arms/?-upperarm-muscle-incr',.2)+AMBOS('arms/?-lowerarm-muscle-incr',.25),
  piel=0xcf9674,pelo=0x654a30,canoso=0x5c4a39,remera=0x3f7ccb,ribete=0x2f62a8,jaspeado=True,barba='nada',labio=.35,rapado=0,cejas=.8,anteojos=False,pala=0xff7a1f,cabello=True,dientes=False,arrugas=True,pulsera=0xc22a24,zapas=(0x8f9093,0xc23a2e)),
 pajaro=dict(alto=1.78,cuerpo=dict(age=.56,muscle=.52,weight=.36,proportions=.62),
  rasgos=[('head/head-oval',.4),('head/head-age-incr',.3),('chin/chin-prominent-incr',.2),('torso/torso-vshape-incr',.1),
   ('nose/nose-scale-vert-incr',.25),('nose/nose-scale-depth-incr',.25),('nose/nose-hump-incr',.25),('nose/nose-point-width-incr',.2),
   ('mouth/mouth-scale-horiz-incr',.6),('mouth/mouth-angles-up',1.),('mouth/mouth-lowerlip-volume-decr',.9),('mouth/mouth-lowerlip-height-decr',.75),('mouth/mouth-upperlip-volume-decr',.3),('mouth/mouth-upperlip-height-decr',.55),('mouth/mouth-trans-backward',.5),('mouth/mouth-laugh-lines-in',.6)]
   +AMBOS('eyes/?-eye-eyefold-down',.35)+AMBOS('ears/?-ear-scale-incr',.15)+AMBOS('cheek/?-cheek-volume-decr',.15),
  piel=0xcd9776,pelo=0x2a211c,canoso=0x2a211c,remera=0x541a2c,ribete=0x3a101d,costado=0xc23a78,barba='sombra',fuerza=1.5,grano=(.74,.92),labio=.75,labio_fino=True,rapado=0,anteojos='marco',pala=0xd4ff3f,cabello=True,peinado='parado',dientes=False,pulsera=0x2b4c9b,zapas=(0x2b2c30,0xd9d9d9)),
 gato=dict(alto=1.75,cuerpo=dict(age=.52,muscle=.70,weight=.92,proportions=.6),
  rasgos=[('head/head-oval',.25),('head/head-rectangular',.2),('chin/chin-width-incr',.3),('chin/chin-prominent-incr',.35),('neck/neck-scale-horiz-incr',.45),('torso/torso-scale-horiz-incr',.35),('torso/torso-scale-depth-incr',.4),('torso/torso-vshape-incr',.2),('torso/measure-waist-circ-incr',.4),
   ('nose/nose-scale-vert-incr',.15),('nose/nose-volume-incr',.2),('nose/nose-point-width-incr',.35),
   ('mouth/mouth-scale-horiz-incr',.65),('mouth/mouth-angles-up',1.),('mouth/mouth-lowerlip-volume-decr',.6),('mouth/mouth-lowerlip-height-decr',.5),('mouth/mouth-upperlip-height-decr',.35),('mouth/mouth-trans-backward',.5),('mouth/mouth-laugh-lines-in',.6)]
   +AMBOS('cheek/?-cheek-volume-incr',.15)+AMBOS('eyes/?-eye-height2-incr',.3)+AMBOS('arms/?-upperarm-muscle-incr',.75)+AMBOS('arms/?-upperarm-fat-incr',.25)+AMBOS('arms/?-lowerarm-muscle-incr',.8)+AMBOS('arms/?-lowerarm-fat-incr',.2),
  piel=0xcb9270,pelo=0x35251b,canoso=0x35251b,remera=0x86a5c4,ribete=0x7492b1,jaspeado=True,escote=.020,short=0x45424a,palmeras=0x8f9298,frente=.6,barba='sombra',barba_color=0x4d2e1e,bigote=True,fuerza=1.12,grano=(.70,.92),labio=.75,labio_fino=True,rapado=0,anteojos=False,pala=0x7cff6b,cabello=True,peinado='largo',dientes=False,arrugas=True,zapas=(0x9a9da2,0x5d7186)),
 tincho=dict(alto=1.70,cuerpo=dict(age=.54,muscle=.68,weight=.78,proportions=.58),
  rasgos=[('head/head-oval',.35),('head/head-age-incr',.12),('chin/chin-width-incr',.15),('chin/chin-prominent-incr',.2),('neck/neck-scale-horiz-incr',.35),('torso/torso-scale-horiz-incr',.2),('torso/measure-waist-circ-incr',.25),
   ('nose/nose-scale-vert-incr',.2),('nose/nose-scale-depth-incr',.15),('nose/nose-point-width-incr',.2),
   ('mouth/mouth-scale-horiz-incr',.6),('mouth/mouth-angles-up',1.),('mouth/mouth-lowerlip-volume-decr',.6),('mouth/mouth-lowerlip-height-decr',.5),('mouth/mouth-upperlip-height-decr',.35),('mouth/mouth-trans-backward',.5),('mouth/mouth-laugh-lines-in',.5)]
   +AMBOS('eyes/?-eye-height2-incr',.35)+AMBOS('ears/?-ear-scale-incr',.35)+AMBOS('arms/?-upperarm-muscle-incr',.5)+AMBOS('arms/?-lowerarm-muscle-incr',.5),
  piel=0xd49e7e,pelo=0x5c554f,canoso=0x6f6862,mezcla=(0x443d37,0x6c655e,0x98918a),cejas_color=0x2b211b,cejas=1.15,ojos=(0x7f9aaa,0x3b4d59),remera=0x3b3d44,ribete=0x2b2d32,barba='sombra',fuerza=1.5,grano=(.74,.92),labio=.7,labio_fino=True,rapado=0,anteojos=False,pala=0xff3d7f,cabello=True,peinado='ondas',dientes=False,zapas=(0x26325c,0x8a52c4)),
 jochi=dict(alto=1.65,cuerpo=dict(age=.6,muscle=.74,weight=.62,proportions=.6),
  rasgos=[('head/head-oval',.15),('head/head-scale-horiz-incr',.2),('head/head-fat-incr',.18),('head/head-age-incr',.25),('chin/chin-width-incr',.6),('chin/chin-prominent-incr',.3),('neck/neck-scale-horiz-incr',.4),('torso/torso-vshape-incr',.25),
   ('nose/nose-scale-vert-incr',.22),('nose/nose-scale-depth-incr',.5),('nose/nose-volume-incr',.35),('nose/nose-point-down',.1),('nose/nose-hump-incr',.3),('nose/nose-point-width-incr',.35),
   ('eyebrows/eyebrows-trans-down',.35),('mouth/mouth-scale-horiz-incr',.35),('mouth/mouth-laugh-lines-in',.5),('mouth/mouth-upperlip-height-decr',.4),('mouth/mouth-lowerlip-height-decr',.35),('mouth/mouth-lowerlip-volume-decr',.4),(EXP+'mouth-corner-puller',.8),(EXP+'eye-left-slit',.25),(EXP+'eye-right-slit',.25)]
   +AMBOS('ears/?-ear-scale-incr',.25)+AMBOS('cheek/?-cheek-volume-incr',.4)+AMBOS('arms/?-upperarm-muscle-incr',.4)+AMBOS('arms/?-lowerarm-muscle-incr',.4),
  piel=0xa86f4d,pelo=0x1a1412,remera=0xff5b35,ribete=0xb13c1f,barba='sombra',labio=.45,rapado=.4,anteojos=False,gorra=0x17171a,parche=0x202023,pala=0x39b8e6,lobo=True,visera=.095,curva=.044,red=True,tatuajes=True,alta=.02))
F=FICHAS[ID]
# ---------- cuerpo ----------
TT=LS.get_mpfb_data('targets')
def humano(f):
    h=HS.create_human(macro_detail_dict=dict(gender=1.0,height=.5,cupsize=.5,firmness=.5,race=dict(asian=0.,caucasian=1.,african=0.),**f['cuerpo']))
    for p,w in f['rasgos']: TS.load_target(h,os.path.join(TT,p+'.target.gz'),weight=w)
    TS.bake_targets(h); return h
q=humano(REF); O=[v.co.copy() for v in q.data.vertices]; bpy.data.objects.remove(q)   # cara de referencia: ubica barba, cejas y gorra vértice por vértice
h=humano(F)
HC=V((0,-.04,1.5)); K=.25
def big(p): return HC+(p-HC)*(1+K*sm(1.47,1.57,p.z))
for v in h.data.vertices: v.co=big(v.co)
rig=HS.add_builtin_rig(h,'game_engine')
# huesos de giro: el brazo se tuerce de a poco y no se estrangula en el codo ni en el hombro
bpy.context.view_layer.objects.active=rig; bpy.ops.object.mode_set(mode='EDIT'); eb=rig.data.edit_bones; GIRO={}
for s in 'lr':
    for b,ts in (('upperarm',(0,.5)),('lowerarm',(.33,.66))):
        p=eb[f'{b}_{s}']; a,c=p.head.copy(),p.tail.copy()
        for i,t in enumerate(ts): n=eb.new(f'{b}_giro{i+1}_{s}'); n.head=a.lerp(c,t); n.tail=a.lerp(c,t+.3); n.roll=p.roll; n.parent=p
        GIRO[f'{b}_{s}']=(a,c)
bpy.ops.object.mode_set(mode='OBJECT')
for n,(a,c) in GIRO.items():
    b,s=n.split('_'); d=c-a; g0=h.vertex_groups[n]; g=[h.vertex_groups.new(name=f'{b}_giro{i}_{s}') for i in (1,2)]
    for v in h.data.vertices:
        w=next((q.weight for q in v.groups if q.group==g0.index),0)
        if w<=0: continue
        t=max(0,min(1,(v.co-a).dot(d)/d.length_squared))
        P_=((0,g[0]),(.4,g[1]),(.8,g0)) if b=='upperarm' else ((.12,g0),(.45,g[0]),(.8,g[1]))       # dónde manda cada hueso
        k=[0,0,0]
        if t<=P_[0][0]: k[0]=1
        elif t>=P_[2][0]: k[2]=1
        else: i=0 if t<P_[1][0] else 1; x=(t-P_[i][0])/(P_[i+1][0]-P_[i][0]); k[i]=1-x; k[i+1]=x
        for (_,q),x in zip(P_,k): q.add([v.index],w*x,'REPLACE')
bones=set(rig.data.bones.keys()); gn=[g.name for g in h.vertex_groups]
def dom(v):
    b=[(g.weight,gn[g.group]) for g in v.groups if gn[g.group] in bones]; return max(b)[1] if b else ''
DOM=[dom(v) for v in h.data.vertices]
grp={n:h.vertex_groups[n].index for n in ('lips','ears')}
def ing(v,n): return any(g.group==grp[n] and g.weight>.5 for g in v.groups)
LIP=[ing(v,'lips') for v in h.data.vertices]; EAR=[ing(v,'ears') for v in h.data.vertices]
log('cuerpo')
# ---------- materiales ----------
def mat(name,col,rough=.6,sss=0,attr=False,bump=None,metal=0,coat=0,sheen=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree; b=n.nodes['Principled BSDF']; I=b.inputs
    I['Base Color'].default_value=(*col,1); I['Roughness'].default_value=rough; I['Metallic'].default_value=metal; I['Coat Weight'].default_value=coat; I['Sheen Weight'].default_value=sheen
    if sss: I['Subsurface Weight'].default_value=sss; I['Subsurface Radius'].default_value=(.02,.008,.004)
    if attr: a=n.nodes.new('ShaderNodeVertexColor'); a.layer_name='col'; n.links.new(a.outputs['Color'],I['Base Color'])
    if bump:
        sx,sy,sz,st,dist=bump; c=n.nodes.new('ShaderNodeTexCoord'); mp=n.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(sx,sy,sz); t=n.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=1; t.inputs['Detail'].default_value=3; bp=n.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=st; bp.inputs['Distance'].default_value=dist
        n.links.new(c.outputs['Object'],mp.inputs[0]); n.links.new(mp.outputs[0],t.inputs[0]); n.links.new(t.outputs[0],bp.inputs['Height']); n.links.new(bp.outputs[0],I['Normal'])
    return m
def rgb(x): f=lambda c:(c/255/12.92 if c<11 else ((c/255+.055)/1.055)**2.4); return (f(x>>16),f(x>>8&255),f(x&255))
SKIN=V(rgb(F['piel'])); HAIR=V(rgb(F.get('cejas_color',F['pelo']))); ORG=rgb(F['remera']); DARK=rgb(F['ribete']); BLK=rgb(F.get('short',0x17191f))
piel=mat('piel',SKIN,.48,.12,True,(260,260,260,.12,.002)); tela2=mat('costado' if F.get('costado') else 'remera2',rgb(F['costado']) if F.get('costado') else DARK,.85,bump=(900,900,900,.15,.001),sheen=.2); raya=mat('raya',(.75,.75,.75),.8); tela=mat('remera',ORG,.82,bump=(900,900,900,.15,.001),sheen=.25); short=mat('short',BLK,.78,bump=(800,800,800,.15,.001),sheen=.2)
barba=mat('barba',HAIR*1.3,.62 if F['barba']=='larga' else .85); gorra=mat('gorra',rgb(F.get('gorra',0x222222)),.85,bump=(1200,1200,1200,.3,.001),sheen=.3); parche=mat('parche',rgb(F.get('parche',0x202023)),.7); negro=mat('marco',(.006,.006,.008),.18,coat=.6); lente=mat('lente',(.004,.005,.008),.05,coat=1)
media=mat('media',rgb(0xf0f1f4),.9); zapa=mat('zapa',(1,1,1),.55,attr=True); suela=mat('suela',rgb(0xf4f4f2),.6); goma=mat('goma',rgb(0x20232b),.7)
def paint(o,f):
    a=o.data.color_attributes.new('col','FLOAT_COLOR','POINT')
    for i,v in enumerate(o.data.vertices): a.data[i].color=(*f(i,v),1)
def finish(o,m,levels=1):
    if len(o.data.materials)<2:     # con dos materiales ya viene pintado
        o.data.materials.clear(); o.data.materials.append(m)
        for p in o.data.polygons: p.material_index=0
    for p in o.data.polygons: p.use_smooth=True
    if levels: s=o.modifiers.new('sub','SUBSURF'); s.levels=s.render_levels=levels
def attach(o,bone=None):   # bone: pieza rígida pegada a un hueso
    if bone:
        o.vertex_groups.clear(); o.vertex_groups.new(name=bone).add(range(len(o.data.vertices)),1,'REPLACE')
    o.parent=rig; a=o.modifiers.new('arm','ARMATURE'); a.object=rig
    while o.modifiers.find('arm')>0: o.modifiers.move(o.modifiers.find('arm'),0)
def obj(name,verts,faces):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts],[],faces); me.update(); o=bpy.data.objects.new(name,me); sc.collection.objects.link(o); return o
def part(name,keep):       # copia de una zona del cuerpo, con sus pesos
    o=h.copy(); o.data=h.data.copy(); o.name=name; o.parent=None; o.modifiers.clear(); o.data.materials.clear(); sc.collection.objects.link(o)
    bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not keep(v.index)],context='VERTS'); bm.to_mesh(o.data); bm.free(); return o
def apply(o):
    dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg); o.modifiers.clear(); o.data=me
def gw(o,name):
    g=o.vertex_groups.get(name); return g.index if g else -1
# piel visible: el cuerpo sin las partes tapadas
cuerpo=part('cuerpo',lambda i:i<13380)
colision=part('colision',lambda i:i<13380); colision.modifiers.new('c','COLLISION'); colision.collision.thickness_outer=.004; colision.collision.cloth_friction=8
# ---------- remera ----------
B={b.name:(b.head_local.copy(),b.tail_local.copy()) for b in rig.data.bones}
def cutplane(o,co,no,side):  # corta y borra lo que queda del lado de la normal, sólo donde side(centro)
    bm=bmesh.new(); bm.from_mesh(o.data); f=[f for f in bm.faces if side(f.calc_center_median())]; g=set(f)
    for x in f: g.update(x.verts); g.update(x.edges)
    bmesh.ops.bisect_plane(bm,geom=list(g),plane_co=co,plane_no=no,dist=1e-5)
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if side(f.calc_center_median()) and (f.calc_center_median()-co).dot(no)>1e-6],context='FACES'); bm.to_mesh(o.data); bm.free()
tights=lambda i:15328<=i<=18001
def inflate(o,f):
    me=o.data; n=[v.normal.copy() for v in me.vertices]
    for v in me.vertices: v.co+=n[v.index]*f(v.co)
HEM=.905
def skirt(o,z,drop,rings,grow):   # agrega tela recta desde el borde de abajo
    bm=bmesh.new(); bm.from_mesh(o.data); E=[e for e in bm.edges if e.is_boundary and max(v.co.z for v in e.verts)<z+.06 and max(abs(v.co.x) for v in e.verts)<.3]; VS=list({v for e in E for v in e.verts})
    for v in VS: v.co.z=z
    C=V((0,sum(v.co.y for v in VS)/len(VS),0)); H2=[V((VS[i].co.x,VS[i].co.y)) for i in __import__('mathutils').geometry.convex_hull_2d([V((v.co.x,v.co.y)) for v in VS])]
    def out(v,k):
        d=V((v.co.x,v.co.y-C.y)); d=d.normalized(); best=0
        for i in range(len(H2)):
            a=H2[i]-V((0,C.y)); b=H2[(i+1)%len(H2)]-V((0,C.y)); den=d.x*(b-a).y-d.y*(b-a).x
            if abs(den)<1e-9: continue
            t=(a.x*(b-a).y-a.y*(b-a).x)/den; u=(a.x*d.y-a.y*d.x)/den
            if t>0 and -1e-6<=u<=1+1e-6: best=max(best,t)
        v.co.x,v.co.y=d.x*(best+k),C.y+d.y*(best+k)
    for v in VS: out(v,.0)
    for k in range(rings):
        q=bmesh.ops.extrude_edge_only(bm,edges=E)['geom']; E=[e for e in q if isinstance(e,bmesh.types.BMEdge)]; nv=[v for v in q if isinstance(v,bmesh.types.BMVert)]; E=[e for e in E if e.is_boundary and all(v in nv for v in e.verts)]
        for v in nv: v.co.z-=drop/rings; d=V((v.co.x,v.co.y-C.y)).normalized(); v.co.x+=d.x*grow/rings; v.co.y+=d.y*grow/rings
    bm.to_mesh(o.data); bm.free()
def stripe(o,co,no,side,test,mi):   # parte las caras con un corte limpio y les pone otro material
    bm=bmesh.new(); bm.from_mesh(o.data)
    for c,n in zip(co,no):
        f=[f for f in bm.faces if side(f.calc_center_median())]; g=set(f)
        for x in f: g.update(x.verts); g.update(x.edges)
        bmesh.ops.bisect_plane(bm,geom=list(g),plane_co=c,plane_no=n,dist=1e-4)
    for f in bm.faces:
        c=f.calc_center_median()
        if side(c) and test(c): f.material_index=mi
    bm.to_mesh(o.data); bm.free()
def weave(o,size,smooth):     # trama pareja: cierra la malla, la rehace con cuadros iguales y copia los pesos
    from mathutils.kdtree import KDTree
    src=[(v.co.copy(),{gn_[g.group]:g.weight for g in v.groups if gn_[g.group] in bones}) for gn_ in [[g.name for g in o.vertex_groups]] for v in o.data.vertices]
    kd=KDTree(len(src)); [kd.insert(c,i) for i,(c,_) in enumerate(src)]; kd.balance()
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free()
    m=o.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=size; q=o.modifiers.new('s','SMOOTH'); q.factor=.5; q.iterations=smooth; apply(o)
    o.vertex_groups.clear(); G={}
    for v in o.data.vertices:
        acc={}; 
        for c,i,d in kd.find_n(v.co,6):
            k=1/(d+.004)**2
            for n,x in src[i][1].items(): acc[n]=acc.get(n,0)+k*x
        t=sum(acc.values())
        for n,x in sorted(acc.items(),key=lambda e:-e[1])[:4]:
            if n not in G: G[n]=o.vertex_groups.new(name=n)
            G[n].add([v.index],x/t,'REPLACE')
if F.get('jaspeado'):      # hilos claros y oscuros, como las remeras deportivas
    n=tela.node_tree; c=n.nodes.new('ShaderNodeTexCoord'); mp=n.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(70,70,420); t=n.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=1; ra=n.nodes.new('ShaderNodeValToRGB'); ra.color_ramp.elements[0].position=.35; ra.color_ramp.elements[1].position=.65; ra.color_ramp.elements[0].color=(*(V(ORG)*.55),1); ra.color_ramp.elements[1].color=(*(V(ORG)*.8+V((.10,.10,.10))),1)
    n.links.new(c.outputs['Object'],mp.inputs[0]); n.links.new(mp.outputs[0],t.inputs[0]); n.links.new(t.outputs[0],ra.inputs[0]); n.links.new(ra.outputs[0],n.nodes['Principled BSDF'].inputs['Base Color'])
rem=part('remera',tights)
cutplane(rem,V((0,0,HEM)),V((0,0,-1)),lambda c:abs(c.x)<.26 or c.z<.8)
cutplane(rem,V((0,0,1.56)),V((0,0,1)),lambda c:abs(c.x)<.13)
for s in (1,-1):
    a,b=(V((x.x*s,x.y,x.z)) for x in B['upperarm_l']); d=(b-a).normalized()
    cutplane(rem,a+(b-a)*.88,d,lambda c,s=s:c.x*s>.235)
inflate(rem,lambda p:.011+.012*sm(1.25,1.0,p.z)*(1-sm(.2,.26,abs(p.x)))+.006*sm(.2,.3,abs(p.x)))
skirt(rem,.905,.09,5,.014); weave(rem,.0115,7)
cutplane(rem,V((0,0,.832)),V((0,0,-1)),lambda c:abs(c.x)<.26 or c.z<.8)
cutplane(rem,V((0,0,1.545)),V((0,0,1)),lambda c:abs(c.x)<.13)
for s in (1,-1):
    a,b=(V((x.x*s,x.y,x.z)) for x in B['upperarm_l']); cutplane(rem,a+(b-a)*.82,(b-a).normalized(),lambda c,s=s:c.x*s>.235)
def sim(o,pin,frames,shrink,stiff,lev=1):
    if lev:
        s=o.modifiers.new('s','SUBSURF'); s.levels=lev; apply(o)
    g=o.vertex_groups.new(name='pin')
    for v in o.data.vertices: g.add([v.index],pin(v.co),'REPLACE')
    c=o.modifiers.new('cloth','CLOTH'); q=c.settings; q.quality=7; q.mass=.25; q.tension_stiffness=q.compression_stiffness=stiff; q.shear_stiffness=stiff*.5; q.bending_stiffness=.06; q.air_damping=2
    q.vertex_group_mass='pin'; q.shrink_min=shrink; c.collision_settings.distance_min=.004; c.collision_settings.collision_quality=3; c.point_cache.frame_end=frames
    for f in range(1,frames+1): sc.frame_set(f)
    apply(o); o.vertex_groups.remove(o.vertex_groups['pin']); sc.frame_set(1)
    m=o.modifiers.new('sm','CORRECTIVE_SMOOTH'); m.factor=.4; m.iterations=2; m.use_only_smooth=True; apply(o)
def bajo(t): log(t,'centro',round(min(v.co.z for v in rem.data.vertices if abs(v.co.x)<.025),3),'costado',round(min(v.co.z for v in rem.data.vertices if .06<abs(v.co.x)<.1),3))
bajo('antes'); sim(rem,lambda p:sm(1.40,1.435,p.z)*(1 if abs(p.x)<.13 else 0),30,-.085,14,0); log('remera',len(rem.data.vertices))
m=rem.modifiers.new('sm','SMOOTH'); m.factor=.5; m.iterations=10; g=rem.vertex_groups.new(name='liso'); [g.add([v.index],1-.6*sm(1.36,1.42,v.co.z),'REPLACE') for v in rem.data.vertices]; m.vertex_group='liso'; apply(rem); rem.vertex_groups.remove(rem.vertex_groups['liso'])
a0,b0=B['upperarm_l']
# ---------- short ----------
sh=part('short',tights)
cutplane(sh,V((0,0,1.0)),V((0,0,1)),lambda c:True); cutplane(sh,V((0,0,.575)),V((0,0,-1)),lambda c:True)
inflate(sh,lambda p:.005+.036*sm(.86,.6,p.z))
sim(sh,lambda p:sm(.9,.96,p.z),26,-.03,14)
TB=BVHTree.FromPolygons([tuple(v.co) for v in h.data.vertices],[tuple(p.vertices) for p in h.data.polygons if max(p.vertices)<13380])
for v in sh.data.vertices:      # arriba queda pegado al cuerpo, debajo de la remera
    k=sm(.82,.87,v.co.z)
    if k>0: q,n,_,_=TB.find_nearest(v.co); v.co=v.co.lerp(q+n*.004,k)
sh.data.materials.clear(); sh.data.materials.append(short); sh.data.materials.append(raya)
for p in sh.data.polygons: p.material_index=0
stripe(sh,[V((0,-.012,0)),V((0,.004,0))],[V((0,1,0))]*2,lambda q:abs(q.x)>.15 and q.z<.95,lambda q:-.012<q.y<.004,1)
SB=BVHTree.FromPolygons([tuple(v.co) for v in sh.data.vertices],[tuple(p.vertices) for p in sh.data.polygons])
for _ in range(3):      # la remera siempre por fuera del short
    for v in rem.data.vertices:
        if v.co.z<.98 and abs(v.co.x)<.27:
            c=V((math.copysign(min(abs(v.co.x),.06),v.co.x),.0,v.co.z)); d=v.co-c
            if d.length>1e-4:
                d.normalize(); q=SB.ray_cast(c+d*.6,-d)[0]
                if q:
                    k=(q-c).dot(d)+.012-(v.co-c).dot(d)
                    if k>0: v.co+=d*k
    bm=bmesh.new(); bm.from_mesh(rem.data); z={v:v.co.z for v in bm.verts}; bmesh.ops.smooth_vert(bm,verts=[v for v in bm.verts if v.co.z<1.0 and abs(v.co.x)<.27],factor=.4,use_axis_x=True,use_axis_y=True,use_axis_z=False); bm.to_mesh(rem.data); bm.free()
sd=sh.modifiers.new('sol','SOLIDIFY'); sd.thickness=.005; sd.offset=1; attach(sh); finish(sh,short,1); log('short')
if F.get('palmeras'):
    from mathutils.kdtree import KDTree
    kd=KDTree(len(sh.data.vertices)); [kd.insert(v.co,v.index) for v in sh.data.vertices]; kd.balance(); vs=[];fs=[]; rp=random.Random(7); puestos=[]
    ph=[p for p in sh.data.polygons if .60<p.center.z<.84]
    for _ in range(900):
        p=rp.choice(ph); c=p.center.copy()
        if any((c-u).length<.082 for u in puestos) or len(puestos)>25: continue
        puestos.append(c); n_=p.normal.normalized(); arr=(V((0,0,1))-n_*n_.z).normalized(); lad=arr.cross(n_); gir=rp.uniform(-.5,.5)
        pt=lambda x,y:(lambda q:q[0]+(q[1] if q[1].dot(n_)>0 else -q[1])*.0068)(SB.find_nearest(c+lad*(x*math.cos(gir)-y*math.sin(gir))+arr*(x*math.sin(gir)+y*math.cos(gir))))
        def tira(P,anc):      # hoja o tronco: cinta que se afina
            b=len(vs)
            for i,(x,y) in enumerate(P):
                x0,y0=P[max(i-1,0)]; x1,y1=P[min(i+1,len(P)-1)]; L=math.hypot(x1-x0,y1-y0) or 1; w=anc[i]; vs.extend((pt(x-(y1-y0)/L*w,y+(x1-x0)/L*w),pt(x+(y1-y0)/L*w,y-(x1-x0)/L*w)))
            fs.extend((b+2*i,b+2*i+1,b+2*i+3,b+2*i+2) for i in range(len(P)-1))
        for a in (-.25,.45,1.1,1.75,2.4,3.1,3.7):
            L=rp.uniform(.026,.036); tira([(math.cos(a)*L*t,math.sin(a)*L*t-.020*t*t) for t in (0,.25,.5,.75,1)],(.0012,.0042,.0046,.0032,.0004))
        tira([(.004*math.sin(t*2),-.046*t) for t in (0,.35,.7,1)],(.0020,.0018,.0022,.0028))
    o=obj('palmas',vs,fs); gs=[g.name for g in sh.vertex_groups]
    for i,v in enumerate(vs):
        for g in sh.data.vertices[kd.find(v)[1]].groups: (o.vertex_groups.get(gs[g.group]) or o.vertex_groups.new(name=gs[g.group])).add([i],g.weight,'REPLACE')
    attach(o); finish(o,mat('palmera',rgb(F['palmeras']),.85),0)
# ---------- terminaciones de la remera: cortes limpios, cuello y puños ----------
def isocut(o,f,drop=True):   # corta la malla justo donde f vale 0; con drop borra lo que queda en f>0
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.triangulate(bm,faces=[q for q in bm.faces if len({f(v.co)>0 for v in q.verts})>1])
    F={v:f(v.co) for v in bm.verts}; new=[]
    for e in [e for e in bm.edges if (F[e.verts[0]]>0)!=(F[e.verts[1]]>0)]:
        a,b=e.verts; k=F[a]/(F[a]-F[b]); lo,hi=0.,1.
        for _ in range(18):      # busca el punto exacto sobre el borde curvo
            k=(lo+hi)/2
            if (f(a.co.lerp(b.co,k))>0)==(F[a]>0): lo=k
            else: hi=k
        new.append(bmesh.utils.edge_split(e,a,max(.001,min(.999,k)))[1])
    bmesh.ops.connect_verts(bm,verts=new); N=set(new)
    if drop: bmesh.ops.delete(bm,geom=[q for q in bm.faces if max((f(v.co) for v in q.verts if v not in N),default=-1)>0],context='FACES'); bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
    bmesh.ops.dissolve_degenerate(bm,dist=.0004,edges=bm.edges); bm.to_mesh(o.data); bm.free()
MUSC=F.get('musculosa'); AX=lambda z:F.get('ancho',1)*.126+.054*sm(1.35,1.24,z)+.040*sm(1.205,1.15,z)+.14*sm(1.10,1.04,z)     # ancho de la tela: breteles arriba, torso entero abajo
def sisa(p): return abs(p.x)-AX(p.z)
def escote(p):
    if p.z<1.28: return -.1
    q=(abs(p.x)/.086)**2; de=sm(.01,-.05,p.y); return p.z-(de*(1.352+.150*q)+(1-de)*(1.462+.040*q))
def cuello(p):    # >0: por encima del escote. Baja adelante, sube a los costados y atrás
    if abs(p.x)>.16 or p.z<1.40: return -.1
    y=p.y+.03; return p.z+F.get('escote',0)*sm(.02,-.06,p.y)-(1.500+(.46*y if y<0 else .22*y)+3.2*p.x*p.x)
def brazo(p): d=(b0-a0); return (V((abs(p.x),p.y,p.z))-a0).dot(d)/d.length_squared if abs(p.x)>.235 else 0
LARGO=.70     # largo de manga
def suavizar(o,veces):      # reparte los pesos del esqueleto entre vecinos, así la tela se dobla pareja
    names=[g.name for g in o.vertex_groups]; W=[{g.group:g.weight for g in v.groups} for v in o.data.vertices]; N=[[] for _ in W]
    for e in o.data.edges: a,b=e.vertices; N[a].append(b); N[b].append(a)
    for _ in range(veces):
        Q=[]
        for i,w in enumerate(W):
            q={k:x*.5 for k,x in w.items()}
            for j in N[i]:
                for k,x in W[j].items(): q[k]=q.get(k,0)+.5*x/len(N[i])
            Q.append(q)
        W=Q
    o.vertex_groups.clear(); G=[o.vertex_groups.new(name=n) for n in names]
    for i,w in enumerate(W):
        top=sorted(w.items(),key=lambda e:-e[1])[:4]; t=sum(x for _,x in top)
        for k,x in top: G[k].add([i],x/t,'REPLACE')
def pegar(o,z0,z1,gap):      # la tela del escote apoya pareja sobre el cuerpo
    for v in o.data.vertices:
        k=sm(z0,z1,v.co.z)*(1-sm(.13,.19,abs(v.co.x)))
        if k>0: q,n,_,_=TB.find_nearest(v.co); v.co=v.co.lerp(q+n*max(gap,min(.012,(v.co-q).dot(n))),k)
pegar(rem,1.42,1.47,.007)
g=rem.vertex_groups.new(name='liso'); [g.add([v.index],sm(1.40,1.45,v.co.z)*(1-sm(.13,.19,abs(v.co.x))),'REPLACE') for v in rem.data.vertices]
m=rem.modifiers.new('sm','SMOOTH'); m.factor=.5; m.iterations=6; m.vertex_group='liso'; apply(rem); rem.vertex_groups.remove(rem.vertex_groups['liso']); pegar(rem,1.42,1.47,.006)
suavizar(rem,10)
if MUSC:      # sin mangas, la tela no sube con el brazo: esos pesos pasan al torso
    gs={g.index:g.name for g in rem.vertex_groups}; to_=rem.vertex_groups.get('spine_03') or rem.vertex_groups.new(name='spine_03')
    for v in rem.data.vertices:
        w={gs[g.group]:g.weight for g in v.groups}; m_=0; baja=sm(1.36,1.30,v.co.z)
        for n_,x in w.items():
            q=x if 'arm' in n_ else x*baja if 'clavicle' in n_ else 0
            if q: m_+=q; rem.vertex_groups[n_].add([v.index],x-q,'REPLACE')
        if m_: to_.add([v.index],w.get('spine_03',0)+m_,'REPLACE')
isocut(rem,escote if MUSC else cuello); isocut(rem,sisa if MUSC else lambda p:brazo(p)-LARGO)
if MUSC:      # queda sólo el paño grande: se van los retazos sueltos de la manga
    bm=bmesh.new(); bm.from_mesh(rem.data); falta=set(bm.verts); grupos=[]
    while falta:
        pila=[falta.pop()]; g_=list(pila)
        while pila:
            for e in pila.pop().link_edges:
                for v in e.verts:
                    if v in falta: falta.discard(v); pila.append(v); g_.append(v)
        grupos.append(g_)
    grupos.sort(key=len); log('retazos',[len(x) for x in grupos]); bmesh.ops.delete(bm,geom=[v for x in grupos[:-1] for v in x],context='VERTS'); bm.to_mesh(rem.data); bm.free()
isocut(rem,lambda p:.812-p.z if p.z<1 else -1)
rem.data.materials.clear(); rem.data.materials.append(tela); rem.data.materials.append(tela2)
for p in rem.data.polygons: p.material_index=0
for s in () if MUSC or F.get('jaspeado') else (1,-1): stripe(rem,[V((0,-.042,0)),V((0,.03,0)),V((0,0,1.2))],[V((0,1,0)),V((0,1,0)),V((0,0,1))],lambda q,s=s:q.x*s>.11 and q.x*s<.235 and q.z<1.23,lambda q:-.042<q.y<.03 and q.z<1.2,1)
if F.get('costado'):      # franja del mismo color sobre el hombro y la manga
    nu=V((.75,0,.66))
    for s in (1,-1): stripe(rem,[V((0,-.030,0)),V((0,.000,0))],[V((0,1,0))]*2,lambda q,s=s:q.x*s>.105 and (V((q.x*s,q.y,q.z))-a0).dot(nu)>.012,lambda q:-.030<q.y<.0,1)
def banda(name,elige,hacia,alto,gros,n=110,hueso=None,m=None,afuera=False):   # ribete: tira redondeada que sigue el borde de la tela
    from mathutils.kdtree import KDTree
    P=list({v for e in EB if elige((e.verts[0].co+e.verts[1].co)/2) for v in e.verts}); c=sum((v.co for v in P),V())/len(P); ax=hacia.normalized(); e1=ax.orthogonal().normalized(); e2=ax.cross(e1)
    P=[v.co.copy() for v in sorted(P,key=lambda v:math.atan2((v.co-c).dot(e2),(v.co-c).dot(e1)))]; L=[0]
    for i in range(len(P)): L.append(L[-1]+(P[(i+1)%len(P)]-P[i]).length)
    R=[]; j=0
    for i in range(n):      # puntos a la misma distancia
        t=i*L[-1]/n
        while L[j+1]<t: j+=1
        R.append(P[j].lerp(P[(j+1)%len(P)],(t-L[j])/max(1e-9,L[j+1]-L[j])))
    pro=lambda A,v:[A] and __import__('functools').reduce(lambda A,_:[(A[i-1]+A[i]*2+A[(i+1)%n])/4 for i in range(n)],range(v),A)
    R=pro(R,8); NN=pro([BR.find_nearest(p)[1] for p in R],14); vs=[]; S=12
    kd=KDTree(len(rem.data.vertices)); [kd.insert(v.co,v.index) for v in rem.data.vertices]; kd.balance()
    for i,p in enumerate(R):
        t=(R[(i+1)%n]-R[i-1]).normalized(); N=(NN[i]-t*NN[i].dot(t)).normalized(); w=t.cross(N); w=w if w.dot(p-c if afuera else hacia)>0 else -w
        for k in range(S):
            a=k*2*math.pi/S; x,y=[math.copysign(abs(q)**.6,q) for q in (math.cos(a),math.sin(a))]; vs.append(p+w*(alto/2-.002+x*alto/2)+N*(.003+y*gros/2))
    o=obj(name,vs,[(i*S+k,i*S+(k+1)%S,(i+1)%n*S+(k+1)%S,(i+1)%n*S+k) for i in range(n) for k in range(S)])
    if hueso: attach(o,hueso); finish(o,m,1); return
    gn_=[g.name for g in rem.vertex_groups]; W=[]
    for p in R:
        acc={}
        for _,i,d in kd.find_n(p,8):
            for g in rem.data.vertices[i].groups: acc[gn_[g.group]]=acc.get(gn_[g.group],0)+g.weight/(d+.004)
        W.append(acc)
    for i,acc in enumerate(W):
        t=sum(acc.values())
        for k,x in acc.items(): (o.vertex_groups.get(k) or o.vertex_groups.new(name=k)).add(list(range(i*S,i*S+S)),x/t,'REPLACE')
    attach(o); finish(o,oscuro,1)
oscuro=mat('ribete',DARK,.85); BR=BVHTree.FromPolygons([tuple(v.co) for v in rem.data.vertices],[tuple(p.vertices) for p in rem.data.polygons])
bmr=bmesh.new(); bmr.from_mesh(rem.data); EB=[e for e in bmr.edges if e.is_boundary]
if MUSC:
    banda('cuello',lambda c:c.z>1.30 and abs(c.x)<.1 and abs(escote(c))<.006,V((0,.75,-1)),.012,.010,afuera=True)
    for s in (1,-1): banda('sisa',lambda c,s=s:c.x*s>.1 and c.z>1.0 and abs(sisa(c))<.006,V((s,0,.25)),.012,.010,afuera=True)
else:
  banda('cuello',lambda c:c.z>1.36 and abs(c.x)<.2,V((0,.42,-1)),.018,.014)
  for s in (1,-1): banda('puno',lambda c,s=s:c.x*s>.235 and c.z>1.0,V((-s*.66,0,.75)),.018,.014)
bmr.free()
sd=rem.modifiers.new('sol','SOLIDIFY'); sd.thickness=.005; sd.offset=1; attach(rem); finish(rem,tela,0); log('terminaciones')
# ---------- medias y zapatillas ----------
me_=part('medias',lambda i:i<13380 and .03<O[i].z<.235); cutplane(me_,V((0,0,.205)),V((0,0,1)),lambda c:True); inflate(me_,lambda p:.005+.002*math.sin(p.z*520)*sm(.1,.14,p.z)); s=me_.modifiers.new('sol','SOLIDIFY'); s.thickness=.004; attach(me_); finish(me_,media,1)
for s,L in ((1,'l'),(-1,'r')):
    pts=[v.co+v.normal*.011 for v in cuerpo.data.vertices if v.co.z<.105 and v.co.x*s>0]
    a,b=(V((x.x*s,x.y,0)) for x in (B['foot_l'][0],B['ball_l'][1])); f=(b-a).normalized(); lat=V((f.y,-f.x,0))
    o=obj('zapa_'+L,pts,[]); bm=bmesh.new(); bm.from_mesh(o.data); r=bmesh.ops.convex_hull(bm,input=bm.verts); bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS'); bm.to_mesh(o.data); bm.free()
    r=o.modifiers.new('r','REMESH'); r.mode='VOXEL'; r.voxel_size=.0055; q=o.modifiers.new('s','SMOOTH'); q.factor=.5; q.iterations=14; apply(o)
    for v in o.data.vertices:
        u=(v.co-a).dot(f); v.co.z=max(v.co.z,.004); v.co+=(v.co-(a+f*u)-V((0,0,v.co.z)))*.05
        if u>.02: v.co.z*=1-.12*sm(.02,.12,u)*(1-sm(.12,.2,u))   # empeine
    Z1,Z2=(V(rgb(F['zapas'][0])),rgb(F['zapas'][1])) if F.get('zapas') else (V((.86,.86,.87)),ORG)
    def zc(i,v):
        u=(v.co-a).dot(f); w=(v.co-a).dot(lat); k=u*.9+v.co.z*.8
        if abs(w)>.028 and (abs(k-.075)<.006 or abs(k-.097)<.006) and v.co.z>.022: return Z2
        if v.co.z<.03 and u>.13: return Z1*.72
        if u<-.035 and v.co.z>.03: return Z2
        return Z1
    paint(o,zc); attach(o,'foot_'+L); finish(o,zapa,1)
    # suela: contorno del pie, engordado
    base=[(( p-a).dot(f),(p-a).dot(lat)) for p in pts if p.z<.05]; from_=__import__('mathutils').geometry.convex_hull_2d([V(q) for q in base]); ring=[V(base[i]) for i in from_]
    R=[]
    for i in range(len(ring)):
        p,q=ring[i],ring[(i+1)%len(ring)]; n=max(1,int((q-p).length/.01)); R+= [p.lerp(q,k/n) for k in range(n)]
    for _ in range(6): R=[(R[i-1]+R[i]*2+R[(i+1)%len(R)])/4 for i in range(len(R))]
    cen=sum(R,V((0,0)))/len(R); vs=[]; fs=[]; N=len(R)
    prof=[(.0,.9),(.0,.98),(.004,1.03),(.018,1.045),(.027,1.03),(.030,.97)]
    for z,k in prof:
        for p in R: q=cen+(p-cen)*k; spring=.012*sm(.13,.2,q.x); vs.append(a+f*q.x+lat*q.y+V((0,0,z-.018+spring)))
    for j in range(len(prof)-1): fs+=[(j*N+i,j*N+(i+1)%N,(j+1)*N+(i+1)%N,(j+1)*N+i) for i in range(N)]
    fs+=[tuple(range(N))[::-1],tuple(range((len(prof)-1)*N,len(prof)*N))]
    o=obj('suela_'+L,vs,fs); attach(o,'foot_'+L); finish(o,suela,0)
    bv=BVHTree.FromObject(bpy.data.objects['zapa_'+L],bpy.context.evaluated_depsgraph_get())
    vs=[];fs=[]
    for k in range(5):   # cordones
        u=.045+k*.0165; pr=[]
        for j in range(9):
            w=(j/8-.5)*.05; hit=bv.ray_cast(a+f*(u+.004*math.sin(j*.8))+lat*w+V((0,0,.3)),V((0,0,-1)))[0]
            if hit: pr.append(hit+V((0,0,.002)))
        for j,p in enumerate(pr):
            for q in range(6): an=q*math.pi/3; vs.append(p+f*.0042*math.cos(an)+V((0,0,.0026*math.sin(an))))
        n0=len(vs)-6*len(pr)
        for j in range(len(pr)-1): fs+=[(n0+j*6+q,n0+j*6+(q+1)%6,n0+j*6+6+(q+1)%6,n0+j*6+6+q) for q in range(6)]
    o=obj('cordon_'+L,vs,fs); attach(o,'foot_'+L); finish(o,goma,0)
log('zapatillas')
# ---------- piel: colores ----------
def beard(p):    # 0..1 en medidas originales
    s=max(0,min(1,(p.y+.15)/.085)); top=1.556+.056*s**1.3; k=sm(top+.004,top-.004,p.z)*sm(-.03,-.045,p.y)*sm(1.485,1.497,p.z+max(0,-(p.y+.08))*.25)
    mo=sm(.04,.034,abs(p.x))*sm(1.5925,1.5885,p.z)*sm(-.135,-.142,p.y)*(1 if p.z>1.555 else 0)
    return max(k,mo)
def melena(p):    # 0..1 donde hay pelo: flequillo con entradas, patillas, arriba de la oreja y nuca
    ax=abs(p.x); li=1.692+{'parado':.020,'ondas':.016,'largo':.005}.get(F.get('peinado'),.014)*sm(.020,.05,ax)
    return max(sm(li-.005,li+.006,p.z),sm(-.101,-.088,p.y)*sm(1.640,1.652,p.z),sm(-.089,-.079,p.y)*sm(1.612,1.622,p.z)*sm(-.050,-.058,p.y),sm(-.036,-.026,p.y)*sm(1.545,1.562,p.z))
def scalp(p): return sm(1.592,1.602,p.z+.0*p.y)*sm(-.078,-.066,p.y)*sm(1.40,1.45,p.z) if p.z>1.56 else 0
back=[i for i in range(13380)]
def skin(i,v):
    p=O[back[i]]; c=SKIN.copy()
    if back[i] in ADENTRO: return V((.045,.010,.009))      # adentro de la boca
    if p.z>1.45:
        for q,r,w in ((V((.045,-.135,1.60)),.024,.35),(V((0,-.172,1.60)),.016,.45)):
            d=(V((abs(p.x),p.y,p.z))-q).length; k=w*math.exp(-(d/r)**2); c=V((c.x*(1+.08*k),c.y*(1-.35*k),c.z*(1-.38*k)))
        if LIP[back[i]]: c=c.lerp(V((c.x*.86,c.y*.55,c.z*.52)),F.get('labio',1))
        if EAR[back[i]]: c=V((c.x*1.03,c.y*.82,c.z*.78))
        else:
            b=beard(p) if not LIP[back[i]] else 0
            if F['barba']!='larga': b=max(b*0,.6*F.get('cejas',1)*sm(.007,.003,abs(p.z-1.651))*sm(.010,.016,abs(p.x))*sm(.054,.046,abs(p.x)) if p.y<-.10 else 0)
            sc_=max(F['rapado']*scalp(p),.95*sm(1.685,1.695,p.z) if F.get('atras') else 0,melena(p) if F.get('cabello') and p.z>1.53 else 0); c=c.lerp(V(rgb(F['canoso'])) if F.get('canoso') and sc_>b else HAIR,max(b,sc_)*.95)
    return c
# fila de dientes continua. k_: escala de la cabeza (1 en medidas originales, 1.25 agrandada)
def abertura(bvh,zm,k_):
    B_=[]
    for k in range(-34,35):
        x=k*.0009*k_; Z=[zm+(38-j)*.0004*k_ for j in range(120)]; Y=[]
        for z in Z: q=bvh.ray_cast(V((x,-.5,z)),V((0,1,0)))[0]; Y.append(q.y if q else 0)
        en=next((j for j in range(1,120) if Y[j]-Y[j-1]>.0022*k_),None); sa=next((j for j in range(en+1,120) if Y[j]-Y[j-1]<-.0016*k_),None) if en else None
        if sa and sa-en>=1: B_.append((x,Z[en],Z[sa],Y[en-1],Y[sa]))
    return B_
def dentadura(B_,k_):
    XB=max(abs(b[0]) for b in B_); near=lambda x:min(B_,key=lambda b:abs(b[0]-x)); med=near(0)
    lab=lambda x:max(near(x)[3],near(x)[4]); y0=lab(0)+.0022*k_; yb=lab(XB)+.0022*k_; kx=max(2.5/k_,(yb-y0)/XB**2)
    an=[.0086,.0068,.0076,.0068,.0068,.0080]; bordes=[0]
    for a in an: bordes.append(bordes[-1]+a*k_)
    tope=min(bordes[-1],XB+.004*k_); NX=150; NZ=12; vs=[];fs=[];cs=[]
    for i in range(NX+1):
        x=(i/NX*2-1)*tope; ax=abs(x); j=next((j for j in range(len(an)) if ax<=bordes[j+1]+1e-9),len(an)-1); c=(bordes[j]+bordes[j+1])/2; a=min(1,abs(ax-c)/((bordes[j+1]-bordes[j])/2)); b=near(x)
        surco=a**8; pz=b[2] if ax<XB else near(math.copysign(XB,x))[2]; largo=(0,-.0004,0,-.0005,-.0008,-.001)[j]
        for m in range(NZ+1):
            t=m/NZ; z=b[1]+.004*k_+(min(pz,med[2]+(pz-med[2])*.9)-.0012*k_-largo*k_-(b[1]+.004*k_))*t; z+=.0005*k_*a**4*(1 if t>.95 else 0)
            y=y0+kx*x*x+.00042*k_*surco+.0007*k_*(1-t)**2-.0005*k_*(1-a*a)
            vs.append(V((x,y,z))); cs.append(V((.80,.745,.655))*(1-.20*surco)*(1-.13*(ax/tope)**2)*(.90+.10*min(1,t*2.2)))
    fs=[(i*(NZ+1)+m,i*(NZ+1)+m+1,(i+1)*(NZ+1)+m+1,(i+1)*(NZ+1)+m) for i in range(NX) for m in range(NZ)]
    return vs,fs,cs
if F.get('sonrisa'):      # mide la abertura de la boca con rayos desde adelante
    BOCA=abertura(TB,sum(h.data.vertices[i].co.z for i in range(13380) if LIP[i])/sum(LIP),1.25); log('boca',len(BOCA))
    XB=max(abs(b[0]) for b in BOCA); bo=lambda x:min(BOCA,key=lambda b:abs(b[0]-x))
    def oculto(p,b):      # lo que tapan los labios, o lo que se ve por la abertura
        q=TB.ray_cast(V((p.x,b[3]-.010,p.z)),V((0,1,0)))[0]      # desde adelante del labio, para no chocar con la nariz
        return (q is not None and p.y>q.y+.0035) or (b[2]+.001<p.z<b[1]-.001 and p.y>b[3]+.005)
    ADENTRO={i for i in range(13380) for p in [h.data.vertices[i].co] if abs(p.x)<XB+.003 and p.y<-.06 and (lambda b:b[2]-.004<p.z<b[1]+.003 and p.y>b[3]+.0045 and oculto(p,b))(bo(p.x))}
else: ADENTRO=set()
if F.get('labio_fino'):      # la barba llega hasta el borde: el labio es sólo la parte de adentro
    VL=[[] for _ in range(13380)]
    for e in cuerpo.data.edges: i,j=e.vertices; VL[i].append(j); VL[j].append(i)
    BL=[LIP[i] and any(not LIP[j] for j in VL[i]) for i in range(13380)]; BORDE={i for i in range(13380) if BL[i] or (F.get('sonrisa') and LIP[i] and (lambda p,b:p.z<b[2]-.0052 or p.z>b[1]+.0050)(h.data.vertices[i].co,bo(h.data.vertices[i].co.x)))}
    for i in BORDE: LIP[i]=False
else: BORDE=set()
paint(cuerpo,skin)
ref=cuerpo.data.attributes.new('ref','FLOAT_VECTOR','POINT')      # medidas originales, para ubicar cosas después de suavizar
for i in range(len(cuerpo.data.vertices)): ref.data[i].vector=O[i]
def arruga(p):      # 0..1: surcos de la frente, patas de gallo y bolsa de los ojos
    ax=abs(p.x); k=0
    if p.y>-.07 or not 1.60<p.z<1.695: return 0
    g=lambda d,a:math.exp(-(d/a)**2)
    for i,(z0,m_) in enumerate(((1.6600,.034),(1.6672,.042),(1.6745,.040))):
        z=z0+.0028*math.cos(p.x*70+i*.4)-.0012*math.sin(p.x*150+i*2); k=max(k,g(p.z-z,.0011)*sm(m_+.006,m_-.010,ax)*(.75+.25*math.sin(p.x*90+i*1.7))*F.get('frente',1))
    e=V((.0475,-.1355,1.6355)); u=math.hypot(ax-e.x,p.y-e.y)*(1 if p.y>e.y else -1); w=p.z-e.z      # u: hacia la sien
    for an,L in ((.55,.017),(.12,.020),(-.32,.018),(-.75,.013)):
        t=u*math.cos(an)+w*math.sin(an); d=w*math.cos(an)-u*math.sin(an)-.9*t*t*(1 if an>0 else -1)*6*abs(an); k=max(k,.38*g(d,.0010)*sm(.001,.004,t)*sm(L,L-.008,t))
    d=p.z-(1.6245-.30*max(0,.030-ax)**1.0*.25+18*(ax-.032)**2); k=max(k,.35*g(d,.0012)*sm(.016,.022,ax)*sm(.047,.040,ax)*(1 if p.y<-.12 else 0))
    return k
if F['barba']=='sombra':      # barba de uno o dos días: un sombreado sobre la piel, con grano muy fino
    a=cuerpo.data.color_attributes.new('sombra','FLOAT_COLOR','POINT')
    B0=[0 if (LIP[i] or EAR[i] or i in ADENTRO) else .8 if i in BORDE else beard(O[i]) for i in range(13380)]; NB=[[] for _ in B0]
    for e in cuerpo.data.edges: i,j=e.vertices; NB[i].append(j); NB[j].append(i)
    for _ in range(2): B0=[.5*x+.5*sum(B0[j] if not (BORDE and LIP[j]) else x for j in NB[i])/max(1,len(NB[i])) for i,x in enumerate(B0)]     # bordes difusos
    if F.get('bigote'): B0=[x*(1.25 if O[i].y<-.128 and abs(O[i].x)<.040 else .72) for i,x in enumerate(B0)]     # bigote y mentón más cargados
    for i in range(13380): a.data[i].color=(min(1,B0[i]*F.get('fuerza',1))*(0 if LIP[i] else 1),max(sm(1.545,1.515,O[i].z)*sm(-.10,-.13,O[i].y),F.get('canas',0)*sm(1.578,1.560,O[i].z)),sum(F.get('grano',(.44,.80)))/2,1)
    n=piel.node_tree; N=n.nodes.new; at=N('ShaderNodeVertexColor'); at.layer_name='sombra'; sp=N('ShaderNodeSeparateColor'); n.links.new(at.outputs[0],sp.inputs[0])
    c=N('ShaderNodeTexCoord'); no_=N('ShaderNodeTexNoise'); no_.inputs['Scale'].default_value=650 if F['barba']!='sombra' or 'peinado' not in F else 1000; no_.inputs['Detail'].default_value=1; mr=N('ShaderNodeMapRange'); mr.inputs['From Min'].default_value=.35; mr.inputs['From Max'].default_value=.65; GR=F.get('grano',(.44,.80)); mr.inputs['To Min'].default_value,mr.inputs['To Max'].default_value=GR
    mu=N('ShaderNodeMath'); mu.operation='MULTIPLY'; tono=N('ShaderNodeMix'); tono.data_type='RGBA'; BC=(rgb(F.get('barba_color',0x2c2522)),rgb(F.get('barba_color',0x6a625d))); cuerpo['barba0'],cuerpo['barba1']=BC; tono.inputs[6].default_value=(*BC[0],1); tono.inputs[7].default_value=(*BC[1],1); mx=N('ShaderNodeMix'); mx.data_type='RGBA'; bs=n.nodes['Principled BSDF']; col=bs.inputs['Base Color'].links[0].from_socket
    n.links.new(c.outputs['Object'],no_.inputs[0]); n.links.new(no_.outputs[0],mr.inputs[0]); n.links.new(mr.outputs[0],mu.inputs[0]); n.links.new(sp.outputs[0],mu.inputs[1]); n.links.new(mu.outputs[0],mx.inputs[0]); n.links.new(sp.outputs[1],tono.inputs[0]); n.links.new(col,mx.inputs[6]); n.links.new(tono.outputs[2],mx.inputs[7]); n.links.new(mx.outputs[2],bs.inputs['Base Color'])
# lo que tapa la ropa se saca, para que nunca asome
bm=bmesh.new(); bm.from_mesh(cuerpo.data); bm.verts.ensure_lookup_table()
hide=[]
for v in bm.verts:
    p=v.co; ax=abs(p.x); a,b=B['upperarm_l']; t=(V((ax,p.y,p.z))-a).dot((b-a).normalized())/(b-a).length
    if MUSC: tapa=.63<p.z<.95 and ax<.26 or .9<p.z<1.44 and (ax<min(.14,AX(p.z)-.085) if p.z>1.1 else ax<.26) and escote(p)<-.06
    if p.z<.15 or (tapa if MUSC else .63<p.z<1.40 and (ax<.235 or (t<.55 and p.z>1.15))): hide.append(v)
bmesh.ops.delete(bm,geom=hide,context='VERTS'); bm.to_mesh(cuerpo.data); bm.free()
if F.get('tatuajes'):
    tinta=mat('tatuaje',rgb(0x2b2624),.7); (a1,b1),(a2,b2)=B['upperarm_l'],B['lowerarm_l']; d1=(b1-a1).normalized(); d2=(b2-a2).normalized(); dm=(d1+d2).normalized()
    s=cuerpo.modifiers.new('s','SUBSURF'); s.levels=1; apply(cuerpo)
    bm=bmesh.new(); bm.from_mesh(cuerpo.data); arm=[e for e in bm.edges if all(abs(v.co.x)>.27 and v.co.z>1.05 for v in e.verts)]; bmesh.ops.subdivide_edges(bm,edges=arm,cuts=1,use_grid_fill=True,smooth=.5); bm.to_mesh(cuerpo.data); bm.free()
    def brazo2(p):      # metros desde el codo (negativo hacia el hombro) y ángulo alrededor del brazo
        q=V((abs(p.x),p.y,p.z))-b1; g=q.dot(dm); k=sm(.0,.06,abs(g)); d=dm.lerp(d1 if g<0 else d2,k).normalized(); u=q.dot(d); w=q-d*u
        e=(V((0,1,0))-d*d.y).normalized(); return u,math.atan2(w.dot(d.cross(e)),w.dot(e))
    def zig(p): u,f=brazo2(p); t=abs(((f/math.pi+1.25)%1)*2-1); return u-.028-.05*t      # izquierdo: borde en zigzag
    def rec(p): u,f=brazo2(p); return u+.012*math.cos(f)                          # derecho: franjas derechas
    def marcas(s,f,C):   # C: bordes sucesivos, tinta / piel / tinta / ...
        ok=lambda p:p.x*s>.21 and p.z>1.05
        for c in C: isocut(cuerpo,lambda p,c=c:f(p)-c if ok(p) else -1,False)
        for q in cuerpo.data.polygons:
            m=q.center
            if ok(m) and sum(f(m)>c for c in C)%2==0: q.material_index=1
    cuerpo.data.materials.clear(); cuerpo.data.materials.append(piel); cuerpo.data.materials.append(tinta)
    for q in cuerpo.data.polygons: q.material_index=0
    marcas(1,zig,[0,.011,.040,.051,.066]); marcas(-1,rec,[.045,.053,.068,.076,.150,.156,.163,.169,.176])
    attach(cuerpo); finish(cuerpo,piel,0); log('tatuajes')
elif F.get('manga'):     # brazo derecho tatuado: rosas en negro y gris, del hombro al codo
    s=cuerpo.modifiers.new('s','SUBSURF'); s.levels=1; apply(cuerpo); (a1,b1)=B['upperarm_l']; d1=(b1-a1).normalized(); e1=(V((0,1,0))-d1*d1.y).normalized(); e2=d1.cross(e1)
    zona=lambda p:p.x<-.165 and p.z>1.12 and -.27<(V((-p.x,p.y,p.z))-b1).dot(d1)<.05
    bm=bmesh.new(); bm.from_mesh(cuerpo.data)
    for _ in range(2): bmesh.ops.subdivide_edges(bm,edges=[e for e in bm.edges if all(zona(v.co) for v in e.verts)],cuts=1,use_grid_fill=True,smooth=.4)
    bm.to_mesh(cuerpo.data); bm.free(); C=cuerpo.data.color_attributes['col']; tinta=V(rgb(0x23252a)); ROSAS=[(-.075,0,.040),(-.030,1.35,.036),(-.030,-1.5,.038),(-.085,2.6,.036),(-.012,2.9,.030),(-.085,-2.3,.03),(-.135,.75,.040),(-.140,-.95,.038),(-.150,2.2,.036),(-.145,-2.6,.036),(-.195,.0,.040),(-.205,1.5,.036),(-.200,-1.6,.036),(-.200,3.0,.034)]
    for v in cuerpo.data.vertices:
        p=v.co
        if not zona(p): continue
        q=V((-p.x,p.y,p.z))-b1; u=q.dot(d1); fi=math.atan2(q.dot(e2),q.dot(e1)); k=.30+.22*math.sin(u*210+3*math.sin(fi*4))
        for cu,cf,R in ROSAS:
            y=(math.atan2(math.sin(fi-cf),math.cos(fi-cf)))*.047; x=u-cu; dd=math.hypot(x,y)/R; an=math.atan2(y,x)
            if dd<1.05: pet=math.sin(dd*13+1.6*math.sin(an*5+dd*7)); k=.88 if (dd>.94 or pet>.15) else .28+.25*(1-dd)
        k*=sm(.016,.004,u+.010*math.sin(fi*3+1))*sm(-.262,-.245,u+.008*math.sin(fi*5))*sm(.168,.182,-p.x); c=V(C.data[v.index].color[:3]).lerp(tinta,min(1,k)*.96); C.data[v.index].color=(*c,1)
    attach(cuerpo); finish(cuerpo,piel,0); log('manga')
elif F.get('arrugas'):
    s=cuerpo.modifiers.new('s','SUBSURF'); s.levels=1; apply(cuerpo); at=cuerpo.data.attributes['ref']; R_=[at.data[i].vector.copy() for i in range(len(at.data))]
    zona=lambda p:p.y<-.085 and (1.654<p.z<1.690 and abs(p.x)<.052 or 1.615<p.z<1.650 and .014<abs(p.x)<.075)
    bm=bmesh.new(); bm.from_mesh(cuerpo.data); lay=bm.verts.layers.float_vector['ref']
    for paso in range(2): bmesh.ops.subdivide_edges(bm,edges=[e for e in bm.edges if (zona((e.verts[0][lay]+e.verts[1][lay])/2) and (arruga((e.verts[0][lay]+e.verts[1][lay])/2)>.004 or max(arruga(v[lay]) for v in e.verts)>.004 or paso==0 and 1.654<e.verts[0][lay].z<1.690))],cuts=1,use_grid_fill=True,smooth=.3)
    bm.normal_update(); K_=[(v,arruga(v[lay]),v.normal.copy()) for v in bm.verts]
    for v,k,n_ in K_: v.co-=n_*.0021*k
    bm.to_mesh(cuerpo.data); bm.free(); C=cuerpo.data.color_attributes['col']; at=cuerpo.data.attributes['ref']
    for i in range(len(at.data)):
        k=arruga(at.data[i].vector)
        if k>.02: c=C.data[i].color; C.data[i].color=(c[0]*(1-.46*k),c[1]*(1-.60*k),c[2]*(1-.63*k),1)
    attach(cuerpo); finish(cuerpo,piel,0); log('arrugas')
else: attach(cuerpo); finish(cuerpo,piel,1)
# ---------- barba por mechones ----------
HV=[v.co.copy() for v in h.data.vertices]; HN=[v.normal.copy() for v in h.data.vertices]
tri=[]
for p in h.data.polygons:
    if max(p.vertices)>=13380: continue
    c=sum((O[i] for i in p.vertices),V())/len(p.vertices)
    if c.z<1.48 or c.y>-.03 or any(LIP[i] or EAR[i] for i in p.vertices): continue
    if beard(c)>.5: tri.append(p)
ar=[p.area for p in tri]; vs=[];fs=[]; used=[]
def lock(p,d,n,L,r,curl):
    global vs,fs
    side=d.cross(n).normalized(); base=len(vs); S=6; Q=[(0,.7),(.2,1),(.45,.95),(.7,.68),(.88,.36),(1,.05)]
    for t,k in Q:
        c=p+d*L*t+n*(curl*L*math.sin(t*2.2)-.35*L*t*t*.6)+side*(.12*L*math.sin(t*3+p.x*300))
        for j in range(S): a=j*2*math.pi/S; vs.append(c+side*r*k*math.cos(a)+n*r*.62*k*math.sin(a))
    for i in range(len(Q)-1): fs+=[(base+i*S+j,base+i*S+(j+1)%S,base+i*S+S+(j+1)%S,base+i*S+S+j) for j in range(S)]
    fs.append(tuple(base+j for j in range(S))[::-1]); fs.append(tuple(base+(len(Q)-1)*S+j for j in range(S)))
tries=0 if F['barba']=='larga' else 9000
while tries<9000 and len(used)<680:
    tries+=1; p=random.choices(tri,ar)[0]; w=[random.random() for _ in p.vertices]; s=sum(w); q=sum((HV[i]*(k/s) for i,k in zip(p.vertices,w)),V()); o=sum((O[i]*(k/s) for i,k in zip(p.vertices,w)),V()); n=sum((HN[i]*(k/s) for i,k in zip(p.vertices,w)),V()).normalized()
    if any((q-u).length<.0060 for u in used): continue
    used.append(q); mo=o.z>1.568 and abs(o.x)<.04 and o.y<-.13; front=sm(-.07,-.13,o.y)*sm(1.565,1.52,o.z)
    d=V((math.copysign(.9,o.x) if mo else o.x*2.5,-.15 if mo else -.32*front,-.62 if mo else -1)); d+=V((random.gauss(0,.13),random.gauss(0,.08),0)); d=(d-n*d.dot(n)*.75).normalized()
    L=(.03 if mo else .03+.034*front)*random.uniform(.8,1.2); lock(q-n*.0015,d,n,L,(.0044 if mo else .0052+.0018*front)*random.uniform(.85,1.15),.22 if mo else .3)
if used: bb=obj('barba',vs,fs); attach(bb,'head'); finish(bb,barba,1)
log('mechones',len(used))
def caras(f): return [p for p in h.data.polygons if max(p.vertices)<13380 and f(sum((O[i] for i in p.vertices),V())/len(p.vertices)) and not any(LIP[i] or EAR[i] for i in p.vertices)]
def pelitos(name,zona,n,largo,r,dirf,m,filtro=lambda o:1):     # pelo corto: conitos de tres caras
    P=caras(zona); A=[p.area for p in P]; vs=[];fs=[]
    for p in random.choices(P,A,k=n):
        a_,b_=random.random(),random.random(); w=[(1-a_)*(1-b_),a_*(1-b_),a_*b_,(1-a_)*b_] if len(p.vertices)==4 else [1/len(p.vertices)]*len(p.vertices); mix=lambda L:sum((L[i]*k for i,k in zip(p.vertices,w)),V()); q,o,n_=mix(HV),mix(O),mix(HN).normalized()
        if random.random()>filtro(o): continue
        d=dirf(o)+V((random.gauss(0,.12),random.gauss(0,.08),random.gauss(0,.12))); d=(d-n_*d.dot(n_)).normalized()*.85+n_*.4; L=largo*random.uniform(.7,1.3); e=d.cross(n_).normalized(); b=len(vs)
        vs+=[q-n_*.0006+(e*math.cos(a)+n_*math.sin(a))*r for a in (0,2.09,4.19)]+[q+d*L]; fs+=[(b,b+1,b+3),(b+1,b+2,b+3),(b+2,b,b+3)]
    o=obj(name,vs,fs); attach(o,'head'); finish(o,m,0)
if F['anteojos']!='sol':
    ceja=lambda c:c.y<-.10 and .010<abs(c.x)<.054
    def enceja(o): ax=abs(o.x); zc=1.6500+.004*sm(.012,.036,ax)-.005*sm(.038,.054,ax); return sm(.0060,.0036,abs(o.z-zc))*sm(.010,.014,ax)*sm(.054,.048,ax)*(1 if F.get('cejas',1)>=1 else sm(.0046,.0026,abs(o.z-zc)))
    pelitos('cejas',ceja,60000,.00484,.0005,lambda o:V((math.copysign(1,o.x),.25,.25 if abs(o.x)<.034 else -.3)),barba,enceja)
    blanco=mat('ojo',(1,1,1),.22,attr=True,coat=.4); G={}
    for v in h.data.vertices:
        for g in v.groups:
            if gn[g.group] in ('helper-l-eye','helper-r-eye') and g.weight>.5: G.setdefault(gn[g.group],[]).append(v.co)
    for n_,L in G.items():       # ojos con iris y pupila
        lo=V([min(p[k] for p in L) for k in range(3)]); hi=V([max(p[k] for p in L) for k in range(3)]); c=(lo+hi)/2; R=(hi.x-lo.x)/2; rg=[0,.06,.12,.2,.215,.3,.4,.5,.52,.56,.7,.9,1.2,1.6,2.2,math.pi]; S=32; vs=[]; fs=[]
        for a in rg:
            for j in range(S): b=j*2*math.pi/S; vs.append(c+V((math.sin(a)*math.cos(b),-math.cos(a),math.sin(a)*math.sin(b)))*R)
        for i in range(len(rg)-1): fs+=[(i*S+j,i*S+(j+1)%S,i*S+S+(j+1)%S,i*S+S+j) for j in range(S)]
        def color_ojo(i,v):
            a=rg[i//S]; iris=F.get('ojos',(0x6b4524,0x2a1a10))
            base=(.004,.004,.004) if a<.21 else rgb(iris[0]) if a<.45 else rgb(iris[1]) if a<.53 else (.8,.77,.74)
            x,prof,z=(v.co-c)/R
            if prof>0: return base
            # Sombra del párpado y un reflejo chico, sin otra textura.
            luz=.58*math.exp(-((x+.16)**2+(z-.106)**2)/.0038)
            sombra=1-.45*min(1,max(0,(z+.08)*2))-.18*min(1,abs(x))
            return tuple(min(1,k*sombra+luz) for k in base)
        o=obj('ojo',vs,fs); paint(o,color_ojo); attach(o,'head'); finish(o,blanco,0)
    DN=[{gn[g.group] for g in v.groups if g.weight>.5} for v in h.data.vertices]
    if F.get('dientes',True):
      di=part('dientes',lambda i:bool(DN[i]&{'helper-upper-teeth'}))
      for v in di.data.vertices: v.co+=V((0,-.0085,-.010))      # adelante de la pared de la boca
      attach(di); dm_=mat('diente',rgb(0xe9dfcd),.45); n=dm_.node_tree; c=n.nodes.new('ShaderNodeTexCoord'); wv=n.nodes.new('ShaderNodeTexWave'); wv.inputs['Scale'].default_value=34; ra=n.nodes.new('ShaderNodeValToRGB'); ra.color_ramp.elements[0].color=(.22,.15,.10,1); ra.color_ramp.elements[1].position=.07; ra.color_ramp.elements[1].color=(*rgb(0xe9dfcd),1)
      n.links.new(c.outputs['Object'],wv.inputs[0]); n.links.new(wv.outputs[1],ra.inputs[0]); n.links.new(ra.outputs[0],n.nodes['Principled BSDF'].inputs['Base Color']); finish(di,dm_,1)
if F.get('sonrisa'):
    vs,fs,cs=dentadura(BOCA,1.25); o=obj('dentadura',vs,fs); paint(o,lambda i,v:cs[i]); attach(o,'head'); finish(o,mat('esmalte',(1,1,1),.35,.05,True),0)
plata=mat('plata',(.62,.62,.64),.22,metal=1)
def anillo(P,rr,S=8):
    n=len(P); v=[]; 
    for i,p in enumerate(P):
        d=(P[(i+1)%n]-P[i-1]).normalized(); a=d.orthogonal().normalized() if abs(d.z)>.9 else d.cross(V((0,0,1))).normalized(); b=d.cross(a); v+=[p+a*rr*math.cos(j*2*math.pi/S)+b*rr*math.sin(j*2*math.pi/S) for j in range(S)]
    return v,[(i*S+j,i*S+(j+1)%S,(i+1)%n*S+(j+1)%S,(i+1)%n*S+j) for i in range(n) for j in range(S)]
if F.get('aros'):
    for s in (1,-1):
        L=[HV[i] for i in range(13380) if EAR[i] and HV[i].x*s>0]; zb=min(p.z for p in L); lob=[p for p in L if p.z<zb+.008]; c=sum(lob,V())/len(lob)+V((s*.003,0,-.004)); R=.0095
        v,f=anillo([c+V((s*.25*R*math.cos(k*math.pi/14),R*math.cos(k*math.pi/14),R*math.sin(k*math.pi/14))) for k in range(28)],.0013); o=obj('aro',v,f); attach(o,'head'); finish(o,plata,0)
if F.get('cadena'):      # apoyada en la base del cuello, cae hacia adelante
    P=[]
    for k in range(150):
        a=k*2*math.pi/150; d=V((math.sin(a),-math.cos(a),0)); z0=1.512-.030*max(0,math.cos(a))**1.5+.006*max(0,-math.cos(a)); hit=TB.ray_cast(V((0,-.03,z0))+d*.3,-d); P.append(hit[0]+d*.0025 if hit[0] else V((0,-.03,z0))+d*.08)
    for _ in range(3): P=[(P[i-1]+P[i]*2+P[(i+1)%150])/4 for i in range(150)]
    vs=[];fs=[]
    for i in range(0,150,1):   # eslabones: bolitas achatadas, alternadas
        t=(P[(i+1)%150]-P[i-1]).normalized(); n_=(P[i]-V((0,-.03,P[i].z))).normalized(); w=t.cross(n_); A_,B_=(.0021,.0013) if i%2 else (.0013,.0021); b=len(vs)
        vs+=[P[i]+t*.0024,P[i]+w*A_,P[i]+n_*B_,P[i]-w*A_,P[i]-n_*B_,P[i]-t*.0024]; fs+=[(b,b+1,b+2),(b,b+2,b+3),(b,b+3,b+4),(b,b+4,b+1),(b+5,b+2,b+1),(b+5,b+3,b+2),(b+5,b+4,b+3),(b+5,b+1,b+4)]
    o=obj('cadena',vs,fs); attach(o,'spine_03'); finish(o,plata,0)
def tube(P,r,S=6):
    v=[];f=[]
    for i,p in enumerate(P):
        d=(P[min(i+1,len(P)-1)]-P[max(i-1,0)]).normalized(); a=d.orthogonal().normalized() if abs(d.z)>.95 else d.cross(V((0,0,1))).normalized(); b=d.cross(a)
        v+=[p+a*r*math.cos(j*2*math.pi/S)+b*r*math.sin(j*2*math.pi/S) for j in range(S)]
    for i in range(len(P)-1): f+=[(i*S+j,i*S+(j+1)%S,i*S+S+(j+1)%S,i*S+S+j) for j in range(S)]
    return v,f
if F.get('pulsera'):
    w=B['lowerarm_r'][1]; d=(w-B['lowerarm_r'][0]).normalized(); c0=w-d*.022; e1=d.orthogonal().normalized(); e2=d.cross(e1); P=[]
    for k in range(40): a=k*math.pi/20; q=e1*math.cos(a)+e2*math.sin(a); hit=TB.ray_cast(c0+q*.09,-q); P.append((hit[0] if hit[0] and (hit[0]-c0).length<.06 else c0+q*.028)+q*.002)
    for _ in range(3): P=[(P[i-1]+P[i]*2+P[(i+1)%40])/4 for i in range(40)]
    v,f=anillo(P,.0024); o=obj('pulsera',v,f); attach(o,'lowerarm_giro2_r'); finish(o,mat('hilo',rgb(F['pulsera']),.8),0)
# ---------- pelo ----------
if F.get('cabello'):
    ME=[melena(p) if p.z>1.53 else 0 for p in O[:13380]]; PC,GC=V(rgb(F['pelo'])),V(rgb(F['canoso'])); alto_=lambda p:.32*sm(1.585,1.640,p.z)+.68*sm(1.640,1.722,p.z)
    AL=[0 if EAR[i] else ME[i]*alto_(O[i]) for i in range(13380)]; VEC=set()      # arriba, un volumen; a los costados el pelo va pintado y con pelitos
    for p in h.data.polygons:
        if max(p.vertices)<13380 and any(AL[i]>.02 for i in p.vertices) and not any(EAR[i] for i in p.vertices): VEC.update(p.vertices)
    cas=part('casco',lambda i:i in VEC); ids=sorted(VEC)
    for v in cas.data.vertices: i=ids[v.index]; v.co+=HN[i]*({'parado':.013,'ondas':.010,'largo':.021}.get(F.get('peinado'),.0085)*AL[i]-.0015*(1-AL[i]))+V((math.copysign(1,O[i].x)*({'parado':.005,'ondas':.007,'largo':.012}.get(F.get('peinado'),.0088))*sm(.028,.054,abs(O[i].x))*sm(1.675,1.722,O[i].z),0,0))      # los costados suben derechos
    paint(cas,lambda i,v:(GC*.8).lerp(PC*.75,sm(1.63,1.70,O[ids[i]].z))); SBV=BVHTree.FromPolygons([tuple(v.co) for v in cas.data.vertices],[tuple(p.vertices) for p in cas.data.polygons])
    attach(cas,'head'); finish(cas,mat('cabello',(1,1,1),.75,attr=True),1)
    LG=F.get('peinado')=='largo'; ON=F.get('peinado')=='ondas'
    PP=caras(lambda c:c.z>1.676 and melena(c)>.4); A=[p.area for p in PP]; juegos=[([],[]) for _ in range(3)]
    def mechon(p,d,n,L,rr,sube,curva=1,fino=True,dobla=V((0,0,0)),onda=0):     # mechón chato y largo, que acompaña la curva de la cabeza
        vs,fs=random.choice(juegos); lado=d.cross(n).normalized(); b=len(vs); S=5 if fino else 4; Q=[(0,.55),(.18,1),(.42,.95),(.66,.7),(.86,.38),(1,.06)] if fino else [(0,.6),(.3,1),(.68,.68),(1,.06)]; tw=random.uniform(-.25,.25); fase=random.uniform(0,6)
        for t,k in Q:
            c=p+d*L*t+n*(sube*L*math.sin(t*2.4)-.55*curva*L*L*t*t/.11)+lado*(tw*L*t*t+onda*L*math.sin(t*5.5+fase))+dobla*(L*t*t)
            for a in range(S): a=a*2*math.pi/S; vs.append(c+lado*rr*1.5*k*math.cos(a)+n*rr*.55*k*math.sin(a))
        fs+=[(b+i*S+j,b+i*S+(j+1)%S,b+i*S+S+(j+1)%S,b+i*S+S+j) for i in range(len(Q)-1) for j in range(S)]
    def punto(p):
        a_,b_=random.random(),random.random(); w=[(1-a_)*(1-b_),a_*(1-b_),a_*b_,(1-a_)*b_] if len(p.vertices)==4 else [1/3]*3; mz=lambda L:sum((L[i]*k for i,k in zip(p.vertices,w)),V()); q,o_,n_=mz(HV),mz(O),mz(HN).normalized(); hit=SBV.ray_cast(q+n_*.09,-n_); return (hit[0] if hit[0] and (hit[0]-q).length<.06 else q),o_,n_
    if LG:       # nace en la frente, sube y cae para atrás y al costado, con ondas
        for p in random.choices(PP,A,k=1250):
            q,o_,n_=punto(p); fr=sm(-.085,-.130,o_.y); co=sm(.040,.062,abs(o_.x))*(1-fr); sg=math.copysign(1,o_.x)
            d=V((.45+random.gauss(0,.16),.85,.05)).lerp(V((.35+random.gauss(0,.20),-.30,1)),fr).lerp(V((.05*sg,.75,-.75)),co); d=(d-n_*d.dot(n_)*(1-.25*fr)).normalized()
            mechon(q-n_*.003,d,n_,random.uniform(.048,.075)*(1-.2*co),random.uniform(.0034,.0058),random.uniform(.04,.14)+.10*fr,.55*(1-fr),True,V((.25,.75,-.25))*fr*.75,random.uniform(.02,.06))
        for k in range(130):      # línea de la frente
            x=random.uniform(-.056,.056); hit=SBV.ray_cast(big(V((x,-.4,random.uniform(1.695,1.708)+.016*sm(.020,.05,abs(x))))),V((0,1,0)))
            if not hit[0]: continue
            q,n_,_,_=TB.find_nearest(hit[0]); n_=n_ if n_.y<0 else -n_; d=V((.35+random.gauss(0,.22),-.25,1)); d=(d-n_*d.dot(n_)*.9).normalized(); mechon(hit[0]-V((0,0,.004)),d,n_,random.uniform(.045,.066),random.uniform(.0028,.0046),random.uniform(.10,.2),0,True,V((.30,.65,-.15))*.7,random.uniform(.02,.05))
        SI=caras(lambda c:1.640<c.z<1.722 and -.132<c.y<-.074 and abs(c.x)>.040 and melena(c)>.3)
        for p in random.choices(SI,[p.area for p in SI],k=330):      # sienes: arrancan en el borde de la cara y van para atrás
            q,o_,n_=punto(p); t=sm(1.650,1.705,o_.z); d=V((math.copysign(.12,o_.x),.85,-.55+.75*t+random.gauss(0,.12))); d=(d-n_*d.dot(n_)*.92).normalized(); mechon(q-d*.008-n_*.001,d,n_,random.uniform(.034,.052),random.uniform(.0028,.0044),random.uniform(.06,.15),.3,False,V((0,.2,-.25)),random.uniform(.02,.05))
        ZL=caras(lambda c:1.548<c.z<1.705 and c.y>-.115 and melena(c)>.45 and abs(c.x)>.036*sm(-.02,-.06,c.y))
        for p in random.choices(ZL,[p.area for p in ZL],k=1500):      # costados: tapan la punta de la oreja; atrás llegan a la nuca
            q,o_,n_=punto(p); t=sm(1.555,1.680,o_.z); d=V((0,.75+random.gauss(0,.15),-.8)); d=(d-n_*d.dot(n_)).normalized(); mechon(q-n_*.002,d,n_,(.016+.026*t)*random.uniform(.85,1.2),.0022+.0020*t,random.uniform(.05,.16),.5,False,V((0,0,0)),random.uniform(.02,.06))
    if ON:       # sienes, con mechones cortos
        SI=caras(lambda c:1.655<c.z<1.722 and -.132<c.y<-.074 and abs(c.x)>.036 and melena(c)>.3)
        for p in random.choices(SI,[p.area for p in SI],k=300):
            q,o_,n_=punto(p); t=sm(1.660,1.705,o_.z); d=V((math.copysign(.10,o_.x),.55-.35*t,-.7+1.2*t+random.gauss(0,.15))); d=(d-n_*d.dot(n_)*.95).normalized(); mechon(q-d*.005-n_*.0012,d,n_,random.uniform(.015,.023),random.uniform(.0019,.0029),random.uniform(.04,.12),.4,False)
    for p in random.choices(PP,A,k=0 if LG else 1350 if F.get('peinado') not in ('parado','ondas') else 1700):
        a_,b_=random.random(),random.random(); w=[(1-a_)*(1-b_),a_*(1-b_),a_*b_,(1-a_)*b_] if len(p.vertices)==4 else [1/3]*3; mz=lambda L:sum((L[i]*k for i,k in zip(p.vertices,w)),V()); q,o_,n_=mz(HV),mz(O),mz(HN).normalized(); hit=SBV.ray_cast(q+n_*.06,-n_); q=hit[0] or q
        fr=sm(-.100,-.135,o_.y); cost=sm(.050,.066,abs(o_.x))*(1-fr)
        PA=F.get('peinado') in ('parado','ondas')
        if PA: d=V((.45+random.gauss(0,.28),-.6,.0)).lerp(V((.65+random.gauss(0,.32),-.35,1)),fr).lerp(V((0,.35,-1)),cost*.8)
        else: d=V((.18+o_.x*2+random.gauss(0,.22),-1,.0)).lerp(V((.15+o_.x*3+random.gauss(0,.30),-.3,-1)),fr).lerp(V((0,.35,-1)),cost*.8); d=(d-n_*d.dot(n_)).normalized()
        mechon(q-n_*(.002+.0012*cost),d,n_,random.uniform(.020,.032)*((.95-.15*fr if ON else 1.45-.35*fr) if PA else 1)*(1-(.55 if PA else .42)*cost),random.uniform(.0020,.0032)*(1-.2*cost),(random.uniform(.05,.16) if PA else random.uniform(.03,.13))*(1-.8*cost),(.55 if PA else 1)*(1-.8*fr),True,V((0,0,0)),random.uniform(.05,.12) if ON else 0)
    for k in range(0 if LG else 210):      # flequillo: cae para adelante sobre la frente, más largo en el medio
        x=random.gauss(0,.026); x=max(-.054,min(.054,x)); hit=SBV.ray_cast(big(V((x,-.4,random.uniform(1.695,1.716)+.012*sm(.020,.05,abs(x))))),V((0,1,0)))
        if not hit[0]: continue
        q,n_,_,_=TB.find_nearest(hit[0]); n_=n_ if n_.y<0 else -n_; PA=F.get('peinado') in ('parado','ondas'); d=V((.65+random.gauss(0,.35),-.2,1)) if PA else V((.12+x*4+random.gauss(0,.33),-.2,-1)); d=(d-n_*d.dot(n_)).normalized(); mechon(hit[0]+n_*random.uniform(-.001,.002)-V((0,0,.004 if PA else 0)),d,n_,random.uniform(.013,.023)*((.85 if ON else 1.35) if PA else 1)*(1-.35*sm(.02,.05,abs(x))),random.uniform(.0018,.0030),random.uniform(.10,.22),.35)
    ZL=caras(lambda c:1.545<c.z<(1.716 if F.get('peinado') in ('parado','ondas') else 1.700)+.018*sm(-.085,-.10,c.y) and c.y>-.122 and melena(c)>.45 and abs(c.x)>.040*sm(-.02,-.06,c.y)); A=[p.area for p in ZL]; canas=([],[])
    for p in random.choices(ZL,A,k=0 if LG else 2300):      # costados y nuca: el largo baja de a poco, sin escalón
        a_,b_=random.random(),random.random(); w=[(1-a_)*(1-b_),a_*(1-b_),a_*b_,(1-a_)*b_] if len(p.vertices)==4 else [1/3]*3; mz=lambda L:sum((L[i]*k for i,k in zip(p.vertices,w)),V()); q,o_,n_=mz(HV),mz(O),mz(HN).normalized(); hit=SBV.ray_cast(q+n_*.05,-n_); q=hit[0] if hit[0] and (hit[0]-q).length<.03 else q
        t=sm(1.560,1.695,o_.z); d=V((random.gauss(0,.18),.45*sm(.02,-.06,o_.y)+random.gauss(0,.15),-1)); d=(d-n_*d.dot(n_)).normalized(); prev=juegos
        if random.random()>.25+.75*t: juegos=[canas]
        mechon(q-n_*.0012,d,n_,(.0085+.0135*t)*random.uniform(.85,1.2),.0014+.0012*t,random.uniform(.03,.10),.6,False); juegos=prev
    if canas[0]: o=obj('mechones',*canas); attach(o,'head'); finish(o,mat('pelo',GC.lerp(V(rgb(0x7c6c5b)),.5) if F['canoso']!=F['pelo'] else PC*.9,.8),0)
    for k,(vs,fs) in enumerate(juegos): o=obj('mechones',vs,fs); attach(o,'head'); finish(o,mat('pelo',V(rgb(F['mezcla'][k])) if F.get('mezcla') else PC.lerp(GC,.15*k)*(.72+.22*k),.75),0)
    pelitos('costados',lambda c:1.53<c.z<1.70 and melena(c)>.35,5000,.0070,.0008,lambda o:V((0,.6,-.8)),mat('canoso',rgb(0x6b5843) if F['canoso']!=F['pelo'] else PC*.8,.9),lambda o:melena(o))
# ---------- gorra ----------
if F.get('gorra'):
    pl=(V((0,-.15,1.678)),V((0,.04,1.640))); no=V((0,-(pl[1].z-pl[0].z),pl[1].y-pl[0].y)).normalized(); no=no if no.z>0 else -no
    P0=big(pl[0]); P1=big(pl[1]); no2=V((0,-(P1.z-P0.z),P1.y-P0.y)).normalized(); no2=no2 if no2.z>0 else -no2
    cap=part('gorra',lambda i:i<13380 and (O[i]-pl[0]).dot(no)>-.02 and O[i].z>1.62 and not EAR[i])
    inflate(cap,lambda p:.011); q=cap.modifiers.new('s','SMOOTH'); q.factor=.6; q.iterations=12; apply(cap)
    for v in cap.data.vertices:
        k=(v.co-P0).dot(no2); v.co+=V((0,0,1))*(.014*sm(0,.1,k)); v.co+=V((v.co.x,v.co.y+.05,0))*.035*sm(.13,.03,k)
        fr=sm(-.06,-.13,v.co.y); v.co.y-=.007*fr*sm(.0,.05,k)*sm(.12,.07,k)
    if F.get('alta'):
        for v in cap.data.vertices:
            k=(v.co-P0).dot(no2); d=sm(.07,-.07,v.co.y); v.co+=V((0,-.45*F['alta']*d*sm(.02,.07,k),F['alta']*(.35+.65*d)*sm(0,.09,k)))
        q=cap.modifiers.new('s','SMOOTH'); q.factor=.5; q.iterations=5; apply(cap)
    cutplane(cap,P0,-no2,lambda c:True)
    bva=BVHTree.FromPolygons([tuple(v.co) for v in cap.data.vertices],[tuple(p.vertices) for p in cap.data.polygons])
    if F.get('atras'):
        def arco(p): k=(p-P0).dot(no2); return (1-(p.x/.052)**2-((k-.019)/.040)**2 if k>.019 else min(1-(p.x/.052)**2,k-.019)) if p.y<-.05 else -1
        isocut(cap,arco)
    capv=[v.co.copy() for v in cap.data.vertices]; ctr=V((0,sum(v.y for v in capv)/len(capv),P0.z+.02)); top=max(capv,key=lambda v:v.z)
    bv=BVHTree.FromPolygons([tuple(v) for v in capv],[tuple(p.vertices) for p in cap.data.polygons])
    sd=cap.modifiers.new('sol','SOLIDIFY'); sd.thickness=.004; sd.offset=1; attach(cap,'head')
    if F.get('red'):     # camionera: la parte de atrás es de red
        red=mat('red',rgb(0x34343a),.95,bump=(420,420,420,1,.003)); n=red.node_tree; c=n.nodes.new('ShaderNodeTexCoord'); vo=n.nodes.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value=260; vo.inputs['Randomness'].default_value=0; ra=n.nodes.new('ShaderNodeValToRGB'); ra.color_ramp.elements[0].position=.36; ra.color_ramp.elements[0].color=(*(SKIN*.35),1); ra.color_ramp.elements[1].position=.44; ra.color_ramp.elements[1].color=(.012,.012,.014,1)
        n.links.new(c.outputs['Object'],vo.inputs['Vector']); n.links.new(vo.outputs['Distance'],ra.inputs[0]); n.links.new(ra.outputs[0],n.nodes['Principled BSDF'].inputs['Base Color'])
        cap.data.materials.clear(); cap.data.materials.append(gorra); cap.data.materials.append(red)
        for p in cap.data.polygons: p.material_index=0
        yc=ctr.y-.02; stripe(cap,[V((0,yc,0)),P0+no2*.022],[V((0,1,0)),no2],lambda q:True,lambda q:q.y>yc and (q-P0).dot(no2)>.022,1)
    finish(cap,gorra,1)
    BR=bv; bmr=bmesh.new(); bmr.from_mesh(cap.data); EB=[e for e in bmr.edges if e.is_boundary]; banda('ruedo',lambda c:abs((c-P0).dot(no2))<.004,no2,.015,.007,hueso='head',m=gorra); bmr.free()
    def oncap(ang,el,off=.004):
        d=V((math.sin(ang)*math.cos(el),-math.cos(ang)*math.cos(el),math.sin(el))); hit=bv.ray_cast(ctr+d*.4,-d)
        return (hit[0]+(hit[1] if hit[1].dot(d)>0 else -hit[1])*off,hit[1] if hit[1].dot(d)>0 else -hit[1]) if hit[0] else (None,None)
    vs=[];fs=[]
    for k in range(6):   # costuras
        P=[p for p in (oncap(k*math.pi/3,(.75 if k==0 and F.get('atras') else .12)+e*(.77 if k==0 and F.get('atras') else 1.4)/16,.0003)[0] for e in range(17)) if p]
        v,f=tube(P,.0013,5); fs+=[tuple(i+len(vs) for i in q) for q in f]; vs+=v
    o=obj('costuras',vs,fs); attach(o,'head'); finish(o,gorra,0)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.009,location=top,segments=16,ring_count=8); o=bpy.context.object; o.scale.z=.5; bpy.ops.object.transform_apply(location=True,scale=True); attach(o,'head'); finish(o,gorra,0)
    # visera
    NU,NV=28,8; vs=[];fs=[]; COST=[[],[],[]]
    for i in range(NU+1):
        u=i/NU*2-1; an=u*1.2; at=-1 if F.get('atras') else 1; d=V((math.sin(an),-math.cos(an)*at,0)); q=None
        for z in (.006,.012,.02):
            c0=V((0,ctr.y,P0.z+z-((.105*d.y+ctr.y-P0.y)*no2.y/no2.z if at<0 else 0))); hit=bv.ray_cast(c0+d*.4,-d)
            if hit[0]: q=hit[0]; break
        q=q or c0+d*.11
        kv=math.sqrt(max(0,1-abs(u)**2.6)); L=F.get('visera',.082)*kv; out=V((d.x*.45,-at,0)).normalized()
        pv=lambda t:q-d*.004+out*L*t+V((0,0,(-.012*t-F.get('curva',.026)*u*u*t-.01*t*t)*kv+.004))
        for j in range(NV+1): vs.append(pv(j/NV))
        if 1<i<NU-1: [COST[k].append(pv(t)+V((0,0,.0026))) for k,t in enumerate((.5,.7,.9))]
    for i in range(NU): fs+=[(i*(NV+1)+j,i*(NV+1)+j+1,(i+1)*(NV+1)+j+1,(i+1)*(NV+1)+j) for j in range(NV)]
    o=obj('visera',vs,fs); s=o.modifiers.new('sol','SOLIDIFY'); s.thickness=.005; s.offset=0; attach(o,'head'); finish(o,gorra,1)
    for P in COST: v,f=tube(P,.0009,5); o=obj('costura_visera',v,f); attach(o,'head'); finish(o,gorra,0)
    if F.get('parche'):
      AN,E0,EH=(.78,.17,.56) if F.get('lobo') else (.6,.2,.3)      # parche del frente: ancho, desde dónde y alto
      enp=lambda x,y,z:oncap((x-.5)*AN,E0+y*EH,z)[0] or V((0,0,1.7))
      def parchar(name,z,m,x0=0,x1=1):
          A,E_=14,10; o=obj(name,[enp(x0+(x1-x0)*i/A,x0+(x1-x0)*j/E_,z) for i in range(A+1) for j in range(E_+1)],[(i*(E_+1)+j,i*(E_+1)+j+1,(i+1)*(E_+1)+j+1,(i+1)*(E_+1)+j) for i in range(A) for j in range(E_)]); s=o.modifiers.new('sol','SOLIDIFY'); s.thickness=.003; attach(o,'head'); finish(o,m,0)
      if F.get('lobo'): parchar('borde_parche',.0055,mat('costura',rgb(0x6a6a70),.8),-.03,1.03)
      parchar('parche',.0068,parche)
      if F.get('lobo'):       # lobo aullando, dibujo propio
          W=[(.10,.05),(.13,.30),(.21,.54),(.12,.80),(.33,.73),(.45,.77),(.54,.85),(.80,.97),(.88,.95),(.88,.88),(.66,.69),(.85,.74),(.83,.67),(.62,.52),(.57,.40),(.68,.28),(.59,.27),(.67,.12),(.55,.17),(.52,.04),(.41,.13),(.31,.03),(.22,.12)]
          OJ=[(.42,.66),(.47,.715),(.545,.725),(.49,.675)]
          def dibujo(name,pts,z,m):
              bm=bmesh.new(); bm.faces.new([bm.verts.new((.5+(x-.49)*.78,y,0)) for x,y in pts]); bmesh.ops.triangulate(bm,faces=bm.faces[:]); bmesh.ops.subdivide_edges(bm,edges=bm.edges[:],cuts=3,use_grid_fill=True)
              for v in bm.verts: v.co=enp(v.co.x,v.co.y,z)
              me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new(name,me); sc.collection.objects.link(o); s=o.modifiers.new('sol','SOLIDIFY'); s.thickness=.002; attach(o,'head'); finish(o,m,0)
          dibujo('lobo',W,.0085,mat('lobo',rgb(0xdedbd6),.8)); dibujo('lobo_ojo',OJ,.0103,parche)
    if F.get('atras'):       # tira con sus broches, y mechones por la abertura
        vs=[];fs=[]
        for k in range(9):
            for z in (.0055,.0125):
                x=(k-4)*.0115; o_=P0+V((x,-.2,0))+no2*z; hit=bv.ray_cast(o_,V((0,1,0)))[0]
                if hit:
                    b=len(vs); vs+=[hit+V((math.cos(a)*.0023,-.0078,math.sin(a)*.0023)) for a in [j*math.pi/3 for j in range(6)]]+[hit+V((0,-.0095,0))]; fs+=[(b+j,b+(j+1)%6,b+6) for j in range(6)]
        o=obj('broches',vs,fs); attach(o,'head'); finish(o,goma,0)
        P=[p for p in h.data.polygons if max(p.vertices)<13380 and (lambda c,k:c.y<-.05 and abs(c.x)<.056 and .012<k<.085)(*(lambda c:(c,(c-P0).dot(no2)))(sum((HV[i] for i in p.vertices),V())/len(p.vertices)))]
        vs=[];fs=[]
        for p in random.choices(P,[p.area for p in P],k=230):
            a_,b_=random.random(),random.random(); w=[(1-a_)*(1-b_),a_*(1-b_),a_*b_,(1-a_)*b_] if len(p.vertices)==4 else [1/3]*3; q=sum((HV[i]*k for i,k in zip(p.vertices,w)),V()); n_=sum((HN[i]*k for i,k in zip(p.vertices,w)),V()).normalized()
            d=V((random.gauss(.25,.25),.25,.9)); d=(d-n_*d.dot(n_)*.8).normalized(); lock(q-n_*.001,d,n_,random.uniform(.016,.026),random.uniform(.0022,.0034),.32)
        o=obj('mechones',vs,fs); attach(o,'head'); finish(o,mat('pelo',rgb(0x3a3431),.6),0)
# ---------- anteojos ----------
eye=big(V((.030,-.146,1.6365))); Y0=eye.y-.020
def lens(s,k,dy=0):
    MA=F['anteojos']=='marco'; P=[]; n=40; W,Hh=(.0318*(1+(k-1)*.75),.0172*(1+(k-1)*1.35)) if MA else (.0325*k,.0235*k); pw=.34 if MA else .62
    for i in range(n):
        a=i*2*math.pi/n; x=math.copysign(abs(math.cos(a))**pw,math.cos(a))*W; z=math.copysign(abs(math.sin(a))**pw,math.sin(a))*Hh; x*=1+.14*z/Hh; z+=.003*(x/W)*(1 if z>0 else .2)
        X=.0385+x; P.append(V((X*s,Y0+3.0*X*X+dy,eye.z-.001+z)))
    return P
def slab(name,vs,fs,th,m,bev=.0012):
    o=obj(name,vs,fs); s=o.modifiers.new('sol','SOLIDIFY'); s.thickness=th; s.offset=0; b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=2; attach(o,'head'); finish(o,m,0); return o
if F['anteojos']:
    for s in (1,-1):
        a,b=(lens(s,1.09),lens(s,.90)) if F['anteojos']=='marco' else (lens(s,1.12),lens(s,.86)); n=len(a); slab('marco',a+b,[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],.007,negro)
        c=lens(s,.9,.0005); F['anteojos']=='sol' and slab('lente',c,[tuple(range(n))],.002,lente,.0002)
        e=V((s*.0745,Y0+3.0*.0745**2,eye.z+.012)); er=big(V((.083,-.055,1.632))); er.x*=s; er.x+=s*.004
        m=[e,e+V((s*.012,.012,0)),V((er.x,er.y-.05,eye.z+.009)),V((er.x,er.y,er.z+.004)),V((er.x*.97,er.y+.03,er.z-.014))]; q=[]
        for i in range(len(m)-1): q+=[m[i].lerp(m[i+1],k/5) for k in range(5)]
        q.append(m[-1])
        for _ in range(2): q=[q[0]]+[(q[i-1]+q[i]*2+q[i+1])/4 for i in range(1,len(q)-1)]+[q[-1]]
        vs=[x+V((0,0,y)) for x in q for y in (.0055,-.0055)]; slab('patilla',vs,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(q)-1)],.004,negro)
    v,f=tube([V((x,Y0-.001+3*x*x,eye.z+.008+.003*math.cos(x*150))) for x in (-.011,-.006,0,.006,.011)],.0034,8); o=obj('puente',v,f); attach(o,'head'); finish(o,negro,0)
# ---------- pala ----------
def pala(m1,m2):
    c=bpy.data.curves.new('pala','CURVE'); c.dimensions='2D'; c.fill_mode='BOTH'; c.extrude=.014; c.bevel_depth=.004; c.bevel_resolution=2
    def ringc(x,y,rx,ry,n):
        s=c.splines.new('POLY'); s.points.add(n-1); s.use_cyclic_u=True
        for i in range(n): a=i*2*math.pi/n; s.points[i].co=(x+rx*math.cos(a),y+ry*math.sin(a),0,1)
    ringc(0,.355,.126,.136,48)
    for j in range(-4,5):
        for i in range(-4,5):
            x=i*.025+(.0125 if j%2 else 0); y=j*.0235
            if math.hypot(x,y)<.094: ringc(x,.355+y,.0085,.0085,10)
    o=bpy.data.objects.new('pala',c); sc.collection.objects.link(o); dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); o=bpy.data.objects.new('pala',me); sc.collection.objects.link(o); me.materials.clear(); me.materials.append(m1); me.materials.append(m2)
    for p in me.polygons: p.material_index=0 if abs(p.normal.z)>.9 else 1
    parts=[o]
    for s in (1,-1): v,f=tube([V((s*.052,.235,0)),V((s*.034,.19,0)),V((s*.012,.13,0)),V((0,.1,0))],.0125,10); q=obj('horq',v,f); finish(q,m2,0); parts.append(q)
    v,f=tube([V((0,y,0)) for y in (-.065,-.06,.0,.06,.115)],.0165,14); f+=[tuple(range(14))[::-1]]; q=obj('mango',v,f); finish(q,goma,0); parts.append(q); return parts
PALA=pala(mat('cara_pala',rgb(F['pala']),.8),mat('borde_pala',(.012,.013,.016),.4))
log('todo'); h.hide_render=h.hide_viewport=True; bpy.data.objects.remove(colision)
# ---------- pose y foto ----------
HOMBRO,MANO=60,45
bpy.context.view_layer.objects.active=rig
def rot(b,axis,deg):
    pb=rig.pose.bones[b]; bpy.context.view_layer.update(); hd=pb.head.copy(); pb.matrix=Matrix.Translation(hd)@Matrix.Rotation(math.radians(deg),4,V(axis))@Matrix.Translation(-hd)@pb.matrix; bpy.context.view_layer.update()
for p in rig.pose.bones: p.rotation_mode='QUATERNION'
S_=F['alto']/max(v.co.z for v in h.data.vertices[:13380]); rig.scale=(S_,)*3; bpy.context.view_layer.update()      # estatura real, con la cabeza ya agrandada
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/{ID}.blend')
rot('upperarm_l',(0,1,0),26); rot('upperarm_r',(0,1,0),-22); rot('upperarm_r',(1,0,0),10); rot('lowerarm_r',(1,0,0),12); rot('lowerarm_r',(0,1,0),16); rot('lowerarm_l',(1,0,0),-12)
rot('thigh_l',(1,0,0),-9); rot('calf_l',(1,0,0),14); rot('foot_l',(1,0,0),-5); rot('spine_02',(0,0,1),5); rot('head',(0,0,1),-10)
for f in ('index','middle','ring','pinky'):
    for k in ('01','02','03'):
        for s,q in (('r',58),('l',14)):
            pb=rig.pose.bones[f'{f}_{k}_{s}']; pal=(rig.pose.bones[f'pinky_01_{s}'].head-rig.pose.bones[f'index_01_{s}'].head).normalized(); rot(pb.name,pal*(1 if s=='l' else -1),q)
bpy.context.view_layer.update()
def torcer(s,hombro,mano):    # giro sobre el eje: el hombro tuerce el brazo, la muñeca el antebrazo
    eje=lambda n:(rig.pose.bones[n].tail-rig.pose.bones[n].head).normalized()
    e=eje('upperarm_'+s); rot('upperarm_'+s,e,hombro); rot('upperarm_giro1_'+s,e,-hombro*.8); rot('upperarm_giro2_'+s,e,-hombro*.4)
    e=eje('lowerarm_'+s); rot('lowerarm_giro1_'+s,e,mano*.4); rot('lowerarm_giro2_'+s,e,mano*.8); rot('hand_'+s,e,mano)
def agarre():
    hb=rig.pose.bones['hand_r']; kn=(rig.pose.bones['middle_01_r'].head+rig.pose.bones['ring_01_r'].head)/2; ix=rig.pose.bones['index_01_r'].head; pk=rig.pose.bones['pinky_01_r'].head
    yy=(ix-pk).normalized(); xx=(kn-hb.head).normalized(); xx=(xx-yy*xx.dot(yy)).normalized(); zz=xx.cross(yy)
    tip=rig.pose.bones['middle_03_r'].tail; org=(kn+rig.pose.bones['middle_02_r'].tail)/2*.5+tip*.5
    MW=Matrix((( xx.x,yy.x,zz.x,org.x),(xx.y,yy.y,zz.y,org.y),(xx.z,yy.z,zz.z,org.z),(0,0,0,1)))
    MW=Matrix.Translation(rig.matrix_world@org)@MW.to_3x3().to_4x4()
    for o in PALA: o.matrix_world=MW
agarre()
def light(loc,e,size,c):
    l=bpy.data.lights.new('l','AREA'); l.energy=e; l.size=size; l.color=c; o=bpy.data.objects.new('l',l); o.location=loc; o.rotation_euler=(V((0,0,1.2))-V(loc)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o)
light((-2.2,-3,3.2),210,1.4,(1,.93,.84)); light((3,-2.4,1.6),60,2.5,(.7,.82,1)); light((1.5,2.6,2.8),260,1,(1,.97,.92)); light((-2,2.4,2),120,1,(.6,.8,1))
w=bpy.data.worlds.new('w'); w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.03,.13,.42,1); w.node_tree.nodes['Background'].inputs[1].default_value=.8; sc.world=w
vs=[];pr=[(-8,0),(4,0)]+[(4+3*math.sin(a*math.pi/20),3-3*math.cos(a*math.pi/20)) for a in range(1,11)]+[(7,14)]
for y,z in pr: vs+=[V((-15,y,z-.019)),V((15,y,z-.019))]
FONDO=obj('Plane',vs,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(pr)-1)]); finish(FONDO,mat('piso',(.02,.10,.40),.9),0)
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera=cam
sc.render.engine='BLENDER_EEVEE_NEXT'; sc.eevee.taa_render_samples=32; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'
def shot(name,loc,tgt,lens,x,y):
    sc.render.resolution_x=x; sc.render.resolution_y=y; loc,tgt=V(loc)*S_,V(tgt)*S_; cam.data.lens=lens; cam.location=loc; cam.rotation_euler=(V(tgt)-V(loc)).to_track_quat('-Z','Y').to_euler(); sc.render.filepath=f'{OUT}/{ID}-{name}.png'; bpy.ops.render.render(write_still=True)
shot('f1',(-1.1,-4.9,1.25),(0,0,.92),75,560,900); FONDO.rotation_euler.z=math.pi; shot('f2',(1.6,4.6,1.5),(0,0,.92),75,560,900); FONDO.rotation_euler.z=0; shot('f6',(1.0,3.0,1.0),(0,0,.86),110,760,600); shot('f5',(1.0,1.7,1.75),(0,0,1.45),75,760,900); shot('f3',(-.55,-1.9,1.68),(0,-.03,1.56),75,760,900)
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/{ID}-pose.blend')
rot('clavicle_r',(0,1,0),20); rot('upperarm_r',(0,1,0),112); p_=rig.pose.bones; u_,l_=[p_[n].tail-p_[n].head for n in ('upperarm_r','lowerarm_r')]; rot('lowerarm_r',u_.cross(l_).normalized(),-20); rot('upperarm_l',(1,0,0),-50); rot('spine_02',(0,1,0),-6); rot('head',(1,0,0),-10); torcer('r',HOMBRO,MANO); rot('hand_r',(0,1,0),-30); agarre()
shot('f7',(1.7,-1.5,1.5),(0,-.03,1.45),62,760,900); shot('f8',(-1.5,-1.6,1.75),(-.32,0,1.62),62,760,900); shot('f4',(-1.0,-4.4,1.35),(0,0,1.45),75,640,900)
dg=bpy.context.evaluated_depsgraph_get(); tot=0
for o in sc.objects:
    if o.type=='MESH' and not o.hide_render and o.name[:5]!='Plane': e=o.evaluated_get(dg).to_mesh(); e.calc_loop_triangles(); tot+=len(e.loop_triangles)
log('triangulos',tot)
