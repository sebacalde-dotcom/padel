# Pasa un personaje de Blender al juego: una sola malla con colores por vértice y pesos, más las medidas del esqueleto.
# Uso: blender -b <carpeta>/<id>.blend --python tools/blender/exportar.py -- <salida.bin> [liviano]
# Con «liviano» saca la versión para celular, con unas siete veces menos detalle. Después hay que pasarlo por empaquetar.mjs.
# El .blend sale de personaje.py. La salida es un archivo de paso.
# Si además pasó por festejo.py (hoy sólo Fer), manda las diferencias de la cara y el puño del festejo ("morphs").
import bpy,bmesh,json,math,sys,struct,array
from mathutils import Vector as V,Matrix,Quaternion
from mathutils.kdtree import KDTree
A=sys.argv[sys.argv.index('--')+1:]; OUT=A[0]; LIV=len(A)>1 and A[1]=='liviano'
rig=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]; rig.scale=(1,1,1); bpy.context.view_layer.update(); pb=rig.pose.bones
SUELO=.018                                   # la suela baja esto en Blender; en el juego apoya en 0
G=lambda p:(p.x,p.z+SUELO,-p.y)              # de Blender (frente -y, arriba z) al juego (frente +z, arriba y)
def rot(b,axis,deg):
    hd=pb[b].head.copy(); pb[b].matrix=Matrix.Translation(hd)@Matrix.Rotation(math.radians(deg),4,axis)@Matrix.Translation(-hd)@pb[b].matrix; bpy.context.view_layer.update()

# ---------- manos: la derecha empuña la pala, la izquierda queda relajada ----------
for s,q in (('r',58),('l',20)):
    for f in ('index','middle','ring','pinky'):
        for k in ('01','02','03'): rot(f'{f}_{k}_{s}',(pb[f'pinky_01_{s}'].head-pb[f'index_01_{s}'].head).normalized()*(1 if s=='l' else -1),q)
def mano(s):       # ejes de la mano: a lo ancho (del meñique al índice), hacia los nudillos y palma
    w=pb['hand_'+s].head; kn=(pb['middle_01_'+s].head+pb['ring_01_'+s].head)/2; y=(pb['index_01_'+s].head-pb['pinky_01_'+s].head).normalized()
    x=(kn-w).normalized(); x=(x-y*x.dot(y)).normalized(); return x,y,kn
f=(pb['lowerarm_r'].tail-pb['lowerarm_r'].head).normalized()
x,y,_=mano('r'); eje=y*math.cos(math.radians(42))+x*math.sin(math.radians(42))      # el mango cruza la palma en diagonal
q=eje.rotation_difference(f); rot('hand_r',q.axis,math.degrees(q.angle))             # la muñeca acompaña: la pala sigue al antebrazo
PALMA={}
for s in 'rl':
    x,y,kn=mano(s); n=x.cross(y); d=(pb['middle_02_'+s].tail+pb['ring_02_'+s].tail)/2-kn; PALMA[s]=n if n.dot(d)>0 else -n   # hacia donde cierran los dedos
x,y,kn=mano('r'); tip=pb['middle_03_r'].tail; AGARRE=(kn+pb['middle_02_r'].tail)/2*.5+tip*.5

# ---------- huesos del juego ----------
H=['cadera','cintura','torso','cuello','cabeza']+[n+l for l in 'RL' for n in ('clavicula','hombro1','hombro2','brazo','antebrazo','giro1','giro2','mano','muslo','pierna','pie')]
def hueso(n):
    l=n[-1].upper() if n[-2:] in('_l','_r') else ''; b=n[:-2] if l else n
    D=dict(clavicle='clavicula',upperarm_giro1='hombro1',upperarm_giro2='hombro2',upperarm='brazo',lowerarm='antebrazo',lowerarm_giro1='giro1',lowerarm_giro2='giro2',thigh='muslo',calf='pierna',foot='pie',ball='pie')
    if l: return D.get(b,'mano')+l
    return dict(Root='cadera',pelvis='cadera',spine_01='cintura',spine_02='torso',spine_03='torso',neck_01='cuello',head='cabeza')[n]

# ---------- materiales: color, qué es y cuánto brilla ----------
TIPO=dict(remera=1,remera2=2,ribete=2,short=3,red=4)     # 1 a 3 cambian de color con el equipo; 4 es la red de la gorra
def lin(m):
    b=m.node_tree.nodes['Principled BSDF']; return b.inputs['Base Color'],b.inputs['Roughness'].default_value
SOMBRA=[V(c) for c in ((.0252,.0185,.0160),(.1441,.1221,.1095))]    # barba de un día: oscura, y con canas en el mentón
sr=lambda c:max(0,min(1,c))
pos=[];nor=[];col=[];inf=[];idx=[]; hid=[];hwt=[]
SIN_ESPESOR={'remera','short','medias','gorra'}; SIN_SUAVIZAR={'cuello','puno','puno.001','sisa','sisa.001','ruedo','zapa_l','zapa_r'}
PALA={'pala','horq','horq.001','mango'}; tot={}
EXTRA_PUNO=int(__import__('os').environ.get('EXTRA_PUNO','4000'))      # triángulos de más, en la liviana, para la mano que se cierra
# Versión liviana: cuántos triángulos le tocan a cada parte (600 a las que no están)
META=dict(brazos=60000,cejas=4000,cuerpo=17000,remera=3600,short=1900,zapa=1300,medias=700,gorra=1300,visera=600,casco=1500,mechones=13000,barba=9000,dentadura=500)
MECH=sum(len(o.data.polygons)*2 for o in bpy.data.objects if o.type=='MESH' and o.name.split('.')[0]=='mechones') or 1
cu=bpy.data.objects['cuerpo']; FER=len(cu.data.materials)==1 and not cu.modifiers.get('sub') and 'cadena' in bpy.data.objects
if LIV and len(cu.data.materials)==2:      # tatuajes de bordes netos: los brazos van aparte, cortados debajo de la manga
    br=cu.copy(); br.data=cu.data.copy(); br.name='brazos'; bpy.context.scene.collection.objects.link(br)
    for o,q in ((cu,lambda c:abs(c.x)>.27 and c.z>1.0),(br,lambda c:not (abs(c.x)>.262 and c.z>1.0))):
        bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[p for p in bm.faces if q(p.calc_center_median())],context='FACES'); bm.to_mesh(o.data); bm.free()
# ---------- formas del festejo ----------
# Para cada objeto que las tiene: dónde está cada vértice tal como sale al juego y cuánto se corre con cada forma
FORMAS=('cara','puno'); MORFOS=[n for n in FORMAS if any(o.type=='MESH' and o.data.shape_keys and n in o.data.shape_keys.key_blocks for o in bpy.data.objects)]
FUENTE={}
for o in bpy.data.objects:
    if o.type!='MESH' or not o.data.shape_keys: continue
    K=o.data.shape_keys.key_blocks; base=[k.co.copy() for k in K['Basis'].data]; sale=base
    if o.name=='cuerpo':      # con los dedos ya doblados como los deja este script
        e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); sale=[v.co.copy() for v in e.to_mesh().vertices]; e.to_mesh_clear(); assert len(sale)==len(base)
    D={n:[K[n].data[i].co-sale[i] if (K[n].data[i].co-b).length>1e-6 else V() for i,b in enumerate(base)] for n in MORFOS if n in K}
    kd=KDTree(len(sale)); [kd.insert(c,i) for i,c in enumerate(sale)]; kd.balance(); FUENTE[o.name]=(kd,D,len(sale))
def formas(o,me):      # para la malla que se exporta: por forma, cuánto se corre cada vértice y su normal nueva
    if o.name not in FUENTE: return None
    kd,D,n=FUENTE[o.name]; iguales=len(me.vertices)==n      # si se achicó, se toma de los vértices más cercanos
    cerca=None
    if not iguales:
        cerca=[]
        for v in me.vertices:
            q=kd.find_n(v.co,4)
            if q[0][2]<1e-6: q=q[:1]
            w=[1/(d+.0005)**2 for _,_,d in q]; t=sum(w); cerca.append([(i,x/t) for (_,i,_),x in zip(q,w)])
    R={}
    for nombre,d in D.items():
        dp=d if iguales else [sum((d[i]*x for i,x in c),V()) for c in cerca]
        m2=me.copy()
        for v,x in zip(m2.vertices,dp): v.co+=x
        m2.update(); R[nombre]=(dp,[v.normal.copy() for v in m2.vertices]); bpy.data.meshes.remove(m2)
    return R
MORF=[]      # (vértice, por forma: (corrimiento, normal nueva))
for o in list(bpy.data.objects):
    if o.type!='MESH' or o.hide_render or o.name in PALA: continue
    for m in list(o.modifiers):
        if (m.type=='SOLIDIFY' and o.name in SIN_ESPESOR) or (m.type=='SUBSURF' and o.name in SIN_SUAVIZAR): o.modifiers.remove(m)
    if 'barba0' in o: SOMBRA=[V(o['barba0']),V(o['barba1'])]
    if LIV:
        base_=o.name.split('.')[0]
        if base_ in ('costados','pelo_corto'):      # pelitos: queda uno de cada tres, más grueso
            vs_=o.data.vertices
            for i in range(0,len(vs_),4):
                c=sum((vs_[i+k].co for k in range(3)),V())/3
                for k in range(3): vs_[i+k].co=c+(vs_[i+k].co-c)*1.8
            bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[v for v in bm.verts if (v.index//4)%3],context='VERTS'); bm.to_mesh(o.data); bm.free()
        else:
            dg=bpy.context.evaluated_depsgraph_get(); t_=o.evaluated_get(dg).to_mesh(); t_.calc_loop_triangles(); hay=len(t_.loop_triangles)
            # Quitar caras de los pelitos borra las cejas y deformar los
            # anillos del ojo mezcla la pupila con el iris.
            meta=hay if base_ in ('ojo','cejas') else META.get(base_,600)
            if base_=='mechones': meta=int(META['mechones']*hay/MECH)
            if o.name=='brazos':      # se funden las caras lisas, pero el borde del tatuaje queda intacto
                d=o.modifiers.new('d','DECIMATE'); d.decimate_type='DISSOLVE'; d.angle_limit=math.radians(9); d.delimit={'MATERIAL'}
            elif hay>meta:
                puno=o.data.shape_keys and 'puno' in o.data.shape_keys.key_blocks
                if puno: meta+=EXTRA_PUNO
                d=o.modifiers.new('d','DECIMATE'); d.ratio=meta/hay
                if o.name=='cuerpo' and FER:      # el dibujo del brazo está en los colores: ahí se conserva mucho más detalle
                    d.ratio=(36000+(EXTRA_PUNO if puno else 0))/hay; g=o.vertex_groups.new(name='detalle'); d.vertex_group='detalle'; d.vertex_group_factor=1
                    mano={x.index for x in o.vertex_groups if x.name.startswith(('hand','index','middle','ring','pinky','thumb')) and x.name.endswith('_l')} if puno else set()      # para que se pueda cerrar
                    ante={x.index for x in o.vertex_groups if x.name in ('lowerarm_l','lowerarm_giro1_l','lowerarm_giro2_l')} if puno else set()      # el antebrazo, a medias: sin corte brusco
                    for v in o.data.vertices: g.add([v.index],.16 if v.co.x<-.17 and 1.17<v.co.z<1.47 else .12 if v.co.z>1.52 or any(q.group in mano and q.weight>.3 for q in v.groups) else .4 if any(q.group in ante and q.weight>.3 for q in v.groups) else 1,'REPLACE')
    dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg); me=bpy.data.meshes.new_from_object(e,preserve_all_data_layers=True,depsgraph=dg); me.calc_loop_triangles()
    F_=formas(o,me)
    MW=o.matrix_world; N3=MW.to_3x3().inverted().transposed(); names=[hueso(g.name) if g.name in pb else None for g in o.vertex_groups]
    C=me.color_attributes.get('col'); S=me.color_attributes.get('sombra'); base=len(pos)//3; vis={}
    for t in me.loop_triangles:
        for v in t.vertices:
            k=(v,t.material_index)
            if k not in vis:
                vis[k]=len(pos)//3; vv=me.vertices[v]; mt=me.materials[t.material_index] if me.materials else None; nm=mt.name.split('.')[0]; soc,rough=lin(mt)
                n=(N3@vv.normal).normalized()
                if F_:
                    sin_ancho=o.name.split('.')[0] in ('pestana','pliegue','linea_boca')      # en reposo no tienen superficie: su normal es la del festejo
                    if sin_ancho: n=(N3@F_['cara'][1][v]).normalized()
                    m_=[]; cambia=sin_ancho
                    for nombre in MORFOS:
                        dp,nn=F_[nombre] if nombre in F_ else (None,None)
                        d=MW.to_3x3()@dp[v] if dp else V(); n1=(N3@nn[v]).normalized() if nn else n
                        if sin_ancho and not d.length: n1=n
                        cambia=cambia or d.length>2e-4 or (n1-n).length>.08; m_.append((d,n1))
                    if cambia: MORF.append((vis[k],m_))
                pos+=G(MW@vv.co-(n*.0045 if o.name=='palmas' else V((0,0,0)))); nor+=(n.x,n.z,-n.y)
                if soc.is_linked and C and nm!='red' and nm!='diente': c=V(C.data[v].color[:3])
                elif nm=='red': c=V((.05,.03,.02))
                elif nm=='diente': c=V((.80,.73,.60))
                else: c=V(soc.default_value[:3])
                if S and nm=='piel': a=S.data[v].color; c=c.lerp(SOMBRA[0].lerp(SOMBRA[1],a[1]),a[0]*(a[2] or .62))
                col+=[sr(x) for x in c]; inf+=(TIPO.get(nm,0),int(255*rough))
                w={}
                for g in vv.groups:
                    if names[g.group] and g.weight>0: w[names[g.group]]=w.get(names[g.group],0)+g.weight
                if o.name in ('remera','short','palmas'):      # remera y short se mueven igual donde se tocan, así no se atraviesan
                    q=max(0,min(1,(vv.co.z-.70)/.22)); q=q*q*(3-2*q)
                    for l in 'RL': x=w.get('muslo'+l,0)*q; w['cadera']=w.get('cadera',0)+x; w['muslo'+l]=w.get('muslo'+l,0)-x
                    w={k_:x for k_,x in w.items() if x>1e-4}
                w=sorted(w.items(),key=lambda x:-x[1])[:4]; s_=sum(x for _,x in w); q=[round(255*x/s_) for _,x in w]; q[0]+=255-sum(q)
                hid+=[H.index(n_) for n_,_ in w]+[0]*(4-len(w)); hwt+=q+[0]*(4-len(q))
            idx.append(vis[k])
    tot[o.name]=len(me.loop_triangles)
P=lambda b,k='head':[round(x,4) for x in G(getattr(rig.pose.bones[b],k))]; D=lambda v:[round(x,4) for x in (v.x,v.z,-v.y)]
nv=len(pos)//3; alto=max(G(v.co)[1] for v in [o for o in bpy.data.objects if o.type=='MESH' and len(o.data.vertices)==19158][0].data.vertices[:13380])
lados={l:dict(clavicula=P('clavicle_'+s),hombro=P('upperarm_'+s),codo=P('lowerarm_'+s),muneca=P('hand_'+s),palma=D(PALMA[s]),cadera=P('thigh_'+s),rodilla=P('calf_'+s),tobillo=P('foot_'+s)) for l,s in (('R','r'),('L','l'))}
cab=dict(version=1,vertices=nv,indices=len(idx),huesos=H,alto=round(alto,4),cuello=P('head'),agarre=[round(x,4) for x in G(AGARRE)],lados=lados)
if MORF: cab.update(morfos=MORFOS,morfados=len(MORF))
j=json.dumps(cab,separators=(',',':')).encode(); j+=b' '*(-len(j)%4)
with open(OUT,'wb') as f:      # orden: pos f32x3 · color u16x3+tipo/brillo u16 · normal i8x4 · huesos u8x4 · pesos u8x4 · índices u32
    f.write(b'PPM1'+struct.pack('<I',len(j))+j); array.array('f',pos).tofile(f)
    q=array.array('H')
    for i in range(nv): q.extend([round(65535*x) for x in col[i*3:i*3+3]]+[inf[i*2]*256+inf[i*2+1]])
    q.tofile(f); q=array.array('b')
    for i in range(nv): q.extend([round(127*x) for x in nor[i*3:i*3+3]]+[0])
    q.tofile(f); array.array('B',hid).tofile(f); array.array('B',hwt).tofile(f); array.array('I',idx).tofile(f)
    if MORF:      # qué vértices cambian y, por forma: corrimiento f32x3 y normal nueva i8x4
        array.array('I',[i for i,_ in MORF]).tofile(f)
        for k in range(len(MORFOS)):
            q=array.array('f'); r=array.array('b')
            for _,m_ in MORF: d,n1=m_[k]; q.extend((d.x,d.z,-d.y)); r.extend([round(127*n1.x),round(127*n1.z),round(-127*n1.y),0])
            q.tofile(f); r.tofile(f)
        print('>> vertices del festejo',len(MORF))
print('>> vertices',nv,'triangulos',len(idx)//3,sorted(tot.items(),key=lambda e:-e[1])[:8]); print('>>',json.dumps(cab)[:1600])
