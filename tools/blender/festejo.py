# Festejo del puño apretado: agrega al personaje dos "formas" (shape keys) que el juego prende durante el festejo.
#   cara: ojos cerrados, boca cerrada con sonrisa de triunfo y ceño apretado
#   puno: la mano izquierda cerrada, con el bíceps en tensión
# Las medidas de ojos y boca son las de Fer. Para otro personaje hay que volver a medirlas.
# Uso (después de personaje.py y antes de exportar.py):
#   blender -b <carpeta>/fer.blend --python tools/blender/festejo.py
# Guarda el mismo .blend. exportar.py detecta las formas y las manda al juego. Sin este paso el personaje sale como siempre.
import bpy,math,random
from mathutils import Vector as V,Matrix,Quaternion
from mathutils.bvhtree import BVHTree
rig=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]
def obj(name,vs,fs):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in vs],[],fs); me.update(); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); return o
def mat(name,col,rough=.9):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; return m
# ====================================================== cara ======================================================
K=dict(comisura=1.0,mejilla=1.1,ceno=1.35)      # cuánto de cada gesto
def sm(a,b,v): t=max(0,min(1,(v-a)/(b-a))); return t*t*(3-2*t)
def bvh(me,co=None): return BVHTree.FromPolygons(co or [tuple(v.co) for v in me.vertices],[tuple(p.vertices) for p in me.polygons])
def lerp_t(T,x):      # tabla [(x,v)...]
    if x<=T[0][0]: return T[0][1]
    for (a,va),(b,vb) in zip(T,T[1:]):
        if x<=b: return va+(vb-va)*(x-a)/(b-a)
    return T[-1][1]
def g(d,r): return math.exp(-(d/r)**2)
# ---- medidas del modelo ----
EC=V((.03785,-.15125,1.66965)); R=.019
ZU=[(.026,1.6655),(.030,1.6675),(.034,1.6685),(.038,1.6690),(.042,1.6692),(.046,1.6690),(.050,1.6684),(.054,1.6672),(.058,1.6660)]    # borde del párpado de arriba
ZL=[(.026,1.6650),(.030,1.6634),(.034,1.6633),(.050,1.6633),(.054,1.6643),(.058,1.6652)]                                                 # borde del de abajo
BOCA=[(0,1.5815),(.008,1.5817),(.016,1.5834),(.024,1.5866),(.030,1.5901),(.034,1.5928),(.038,1.5945),(.042,1.5950)]   # donde se juntan los labios, con la boca cerrada de siempre
META=[(0,1.5796),(.008,1.5798),(.016,1.5812),(.024,1.5834),(.030,1.5864),(.036,1.5886),(.042,1.5898)]                    # adónde van en el festejo, antes de la sonrisa
def costura_ojo(x):   # donde se juntan los párpados (x medido desde la nariz): arco hacia arriba, de ojo que se ríe
    u=(abs(x)-.0415)/.0135; return 1.6642+.0020*max(-.6,1-u*u)
def costura_boca(x): return lerp_t(META,abs(x))

def parpados(p):
    s=1 if p.x>0 else -1; ax=abs(p.x); c=V((EC.x*s,EC.y,EC.z))
    d=p-c
    if d.length>R*2.3 or p.y>EC.y+.006: return p
    phi=math.atan2(d.z,-d.y); r=math.hypot(d.y,d.z)
    ang=lambda z:math.asin(max(-1,min(1,(z-EC.z)/.0200)))
    pu,pl,ps=ang(lerp_t(ZU,ax)),ang(lerp_t(ZL,ax)),ang(costura_ojo(ax))
    wx=1-sm(.0130,.0215,abs(ax-.0405))
    if phi>(pu+pl)/2: k=(ps-pu-.022)*(1-sm(0,.80,phi-pu)); r+=.00045*(1-sm(0,.30,phi-pu))
    else: k=(ps-pl+.022)*(1-sm(0,.55,pl-phi))
    phi+=k*wx
    r2=r
    if d.length>R*.93: r2=max(r,math.sqrt(max(0,(R+.0011)**2-d.x**2)))*wx+r*(1-wx)
    return V((p.x,c.y-math.cos(phi)*r2,c.z+math.sin(phi)*r2))

def boca(p,esLabio):
    ax=abs(p.x)
    if ax>.062 or p.y>-.040 or not 1.53<p.z<1.612: return p
    q=p.copy(); z0,zs=lerp_t(BOCA,ax),costura_boca(ax)
    wx=1-sm(.038,.058,ax)
    wy=1-sm(-.075,-.045,p.y)       # el fondo de la boca casi no se mueve
    if p.z>z0: q.z+=(zs-z0-.0001)*(1-sm(0,.016,p.z-z0))*wx*wy
    else: q.z+=(zs-z0+.0001)*(1-sm(.002,.036,z0-p.z))*wx*wy
    if esLabio:      # labios apretados
        q.y+=.0008*wx; q.z=zs+(q.z-zs)*.9
    return q

def gestos(p0,q):      # sonrisa, mejillas y ceño, según dónde estaba el vértice (p0)
    d=V((0,0,0)); s=1 if p0.x>0 else -1; ax=abs(p0.x); P=V((ax,p0.y,p0.z))
    if p0.y>-.07: return q
    # comisuras: arriba, afuera y un poco adentro
    w=g((P-V((.040,-.166,1.590))).length,.0135); d+=V((.0022*s,.0018,.0064))*w*K['comisura']
    # el medio del labio de abajo sube apenas menos: curva de sonrisa
    d.z-=.0010*g((P-V((0,-.183,1.581))).length,.014)*K['comisura']
    # mejillas levantadas y llenas
    w=g((P-V((.047,-.155,1.632))).length,.021); d+=V((.0014*s,-.0036,.0042))*w*K['mejilla']
    # surco de la sonrisa (de la aleta de la nariz a la comisura)
    A,B=V((.026,0,1.624)),V((.0515,0,1.592)); Q=V((ax,0,p0.z)); t=max(0,min(1,(Q-A).dot(B-A)/(B-A).length_squared)); dist=(Q-A-(B-A)*t).length
    d.y+=(.0017*g(dist,.0030)-.0007*g(dist-.006,.004)*(1 if ax>.035 else 0))*sm(0,.15,t)*(1-sm(.85,1,t))*K['mejilla']
    # ceño: la punta de adentro de las cejas baja y se junta, con dos pliegues cortos
    if 1.672<p0.z<1.715:
        w=g(ax-.014,.014)*g(p0.z-1.690,.012); d+=V((-.0019*s,0,-.0030))*w*K['ceno']
        d.y+=(.0019*g(ax-.0065,.0026)-.0012*g(ax,.0030))*g(p0.z-1.689,.0085)*K['ceno']
        d.z+=.0010*g(ax-.040,.014)*g(p0.z-1.692,.010)*K['ceno']
    return q+d

def deformar(p,esLabio=False):
    return gestos(p,boca(parpados(p),esLabio))

def forma(o,nombre,co):
    if not o.data.shape_keys: o.shape_key_add(name='Basis',from_mix=False)
    k=o.shape_key_add(name=nombre,from_mix=False)
    for i,c in enumerate(co): k.data[i].co=c
    return k

def nacer(vs): return [(vs[i//2*2]+vs[i//2*2+1])/2+V((0,.004,0)) for i in range(len(vs))]

def cara():
    c=bpy.data.objects['cuerpo']; gl=c.vertex_groups['lips'].index
    lab=[any(q.group==gl and q.weight>.5 for q in v.groups) for v in c.data.vertices]
    co=[deformar(v.co.copy(),lab[i]) if v.co.z>1.52 else v.co.copy() for i,v in enumerate(c.data.vertices)]
    # un suavizado corto en lo que se movió, para que no queden escalones
    mov=[i for i,v in enumerate(c.data.vertices) if (co[i]-v.co).length>.0006]
    N={i:[] for i in mov}
    for e in c.data.edges:
        a,b=e.vertices
        if a in N: N[a].append(b)
        if b in N: N[b].append(a)
    for _ in range(2):
        d={i:co[i]-c.data.vertices[i].co for i in N}
        for i in mov:
            if lab[i] or not N[i] or (c.data.vertices[i].co-V((math.copysign(EC.x,co[i].x),EC.y,EC.z))).length<R*1.25: continue
            media=sum(((co[j]-c.data.vertices[j].co) for j in N[i]),V())/len(N[i]); co[i]=c.data.vertices[i].co+d[i].lerp(media,.45)
    forma(c,'cara',co)
    o=bpy.data.objects['cejas']
    cj=[]
    for i in range(0,len(o.data.vertices),4):      # cada pelito se mueve entero
        vs=o.data.vertices[i:i+4]; m=sum((v.co for v in vs),V())/len(vs); d=gestos(m,m)-m
        cj+=[v.co+d for v in vs]
    forma(o,'cara',cj)
    for n in ('ojo','ojo.001'):      # los ojos se van para atrás: así nunca asoman por las puntas
        o=bpy.data.objects[n]; forma(o,'cara',[v.co+V((0,.007,0)) for v in o.data.vertices])
    # pestañas y línea de la boca: tiras finas que en reposo quedan escondidas dentro de la cabeza
    B=bvh(c.data,[tuple(x) for x in co])
    def frente(x,z):
        h=B.ray_cast(V((x,-.5,z)),V((0,1,0)))[0]; return h.y if h else None
    def tira(nombre,m,xs,zc,alto,sale,caida=lambda u:0):
        vs=[];n=len(xs)
        for i,x in enumerate(xs):
            u=i/(n-1); z=zc(x); h=alto(u)
            for dz in (h*.45,-h*.55):
                zz=z+dz+caida(u)
                ys=[y for y in (frente(x,zz),frente(x,zz+.0006),frente(x,zz-.0006)) if y is not None and y<-.11]
                vs.append(V((x,(min(ys) if ys else -.16)-sale,zz)))
        o=obj(nombre,vs,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(n-1)])
        esc=nacer(vs)
        for i,v in enumerate(o.data.vertices): v.co=esc[i]
        o.parent=rig; g_=o.vertex_groups.new(name='head'); g_.add(range(len(vs)),1,'REPLACE'); a=o.modifiers.new('arm','ARMATURE'); a.object=rig
        forma(o,'cara',vs); o.data.materials.append(m); return o
    pest=mat('pestana',(.018,.008,.005),.8); plie=mat('pliegue',(.27,.12,.075),.8); lin=mat('linea_boca',(.075,.018,.014),.8)
    for s in (1,-1):
        xs=[s*(.0276+i*(.0292/24)) for i in range(25)]
        zs=lambda x:costura_ojo(x)+gestos(V((x,-.17,costura_ojo(x))),V((x,-.17,costura_ojo(x)))).z-costura_ojo(x)
        tira('pestana',pest,xs,zs,lambda u:.0004+.0020*math.sin(math.pi*min(1,u*.85+.05))**.8,.0006)
        tira('pliegue',plie,xs[2:-1],lambda x:zs(x)+.0056+.0006*(1-((abs(x)-.0415)/.0135)**2),lambda u:.0001+.0007*math.sin(math.pi*u),.0002)
    orig=bvh(c.data)
    def borde(x):      # dónde queda, ya deformado, el borde del labio de abajo a la altura x
        ax=abs(x); z=costura_boca(ax); h=orig.ray_cast(V((x,-.5,lerp_t(BOCA,ax)-.0004)),V((0,1,0)))[0]
        return deformar(V((x,h.y if h else -.17,lerp_t(BOCA,ax))),True)
    pts=[borde(-.0405+i*(.081/54)) for i in range(55)]
    xs=[p.x for p in pts]; zz=[p.z for p in pts]
    for _ in range(3): zz=[zz[0]]+[(zz[i-1]+2*zz[i]+zz[i+1])/4 for i in range(1,len(zz)-1)]+[zz[-1]]
    zb=dict(zip(xs,zz))
    tira('linea_boca',lin,xs,lambda x:zb[x],lambda u:.00015+.00125*math.sin(math.pi*u),.0004)
    # pliegues sueltos: dos en el entrecejo y patitas al costado de cada ojo
    B2=frente
    def linea(P,ancho,m):
        vs=[];n=len(P)
        for i,(x,z) in enumerate(P):
            a,b=P[max(i-1,0)],P[min(i+1,n-1)]; t=V((b[0]-a[0],b[1]-a[1])).normalized(); w=ancho*(.15+.85*math.sin(math.pi*(i+.3)/(n-.4)))
            for k in (.5,-.5):
                xx,zz=x-t.y*w*k,z+t.x*w*k; y=B2(xx,zz); vs.append(V((xx,(y if y is not None else -.15)-.00025,zz)))
        o=obj('pliegue',vs,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(n-1)])
        esc=nacer(vs)
        for i,v in enumerate(o.data.vertices): v.co=esc[i]
        o.parent=rig; o.vertex_groups.new(name='head').add(range(len(vs)),1,'REPLACE'); a=o.modifiers.new('arm','ARMATURE'); a.object=rig
        forma(o,'cara',vs); o.data.materials.append(m)
    ceno=mat('ceno',(.34,.16,.10),.8)
    for s in (1,-1):
        linea([(s*(.0058+.0016*t),1.6845+.0075*t) for t in (0,.2,.4,.6,.8,1)],.00045,ceno)
        for dz,pend in ((.0012,.30),(-.0032,-.22)):
            linea([(s*(.0592+.0062*t),1.6655+dz+pend*.0062*t) for t in (0,.25,.5,.75,1)],.0004,ceno)

# ====================================================== puño ======================================================
DEDOS=('index','middle','ring','pinky')
ANG=dict(index=(60,96,58),middle=(62,98,60),ring=(63,98,60),pinky=(63,96,58))
def rot(pb,eje,ang):
    bpy.context.view_layer.update(); hd=pb.head.copy(); pb.matrix=Matrix.Translation(hd)@Matrix.Rotation(ang,4,eje)@Matrix.Translation(-hd)@pb.matrix; bpy.context.view_layer.update()
def marco(s):      # ejes de la mano: a lo ancho (hacia el índice), hacia los nudillos, y el lado de la palma
    b=rig.data.bones; w=b['hand_'+s].head_local; kn=(b['middle_01_'+s].head_local+b['ring_01_'+s].head_local)/2
    y=(b['index_01_'+s].head_local-b['pinky_01_'+s].head_local).normalized(); x=(kn-w).normalized(); x=(x-y*x.dot(y)).normalized(); n=x.cross(y)
    d=(b['middle_02_'+s].tail_local+b['ring_02_'+s].tail_local)/2-kn
    return y,x,(n if n.dot(d)>0 else -n)
def pose(s,log=False):
    P=rig.pose.bones
    for p in P: p.matrix_basis.identity()
    y,x,n=marco(s); bpy.context.view_layer.update()
    for f in DEDOS:
        # juntar los dedos: cada uno se endereza hacia los nudillos, sin abrirse en abanico
        d=(P[f'{f}_01_{s}'].tail-P[f'{f}_01_{s}'].head).normalized(); plano=(d-n*d.dot(n)).normalized(); quiero=(x+y*dict(index=-.09,middle=-.03,ring=.04,pinky=.11)[f]).normalized()
        a=math.atan2(plano.cross(quiero).dot(n),plano.dot(quiero)); rot(P[f'{f}_01_{s}'],n,a)
        for k,a in zip(('01','02','03'),ANG[f]):
            pb=P[f'{f}_{k}_{s}']; d=(pb.tail-pb.head).normalized()
            if k=='01': eje=x.cross(n).normalized()
            rot(pb,eje,math.radians(a))
    # pulgar: por fuera, apoyado sobre el índice y el medio. Se busca la posición al azar (siempre la misma).
    mid=lambda b:(P[b].head+P[b].tail)/2
    obj_ip=mid(f'index_02_{s}')+n*.0128+y*.005; obj_tip=mid(f'index_02_{s}').lerp(mid(f'middle_02_{s}'),.95)+n*.0122
    h=[P[f'thumb_0{k}_{s}'].head.copy() for k in (1,2,3)]+[P[f'thumb_03_{s}'].tail.copy()]; D=[h[i+1]-h[i] for i in range(3)]
    q=lambda v:Quaternion(v.normalized(),v.length) if v.length>1e-6 else Quaternion()
    def error(v):
        a=q(V(v[0:3])); b=q(V(v[3:6]))@a; c=q(V(v[6:9]))@b
        p2=h[0]+a@D[0]; p3=p2+b@D[1]; t=p3+c@D[2]
        e=((p3-obj_ip).length*100)**2+((t-obj_tip).length*100)**2*1.3+((((p2+p3)/2-(mid(f'index_01_{s}')+y*.022+n*.006)).length)*100)**2*.25
        return e+.45*V(v[0:3]).length_squared+.5*V(v[3:6]).length_squared+.8*V(v[6:9]).length_squared
    rnd=random.Random(3); best=[0]*9; eb=error(best)
    for paso in (.5,.25,.12,.06,.03,.015):
        for _ in range(2500):
            c=[b+rnd.gauss(0,paso*.5) for b in best]; e=error(c)
            if e<eb: best,eb=c,e
    for k in (1,2,3):
        v=V(best[(k-1)*3:k*3])
        if v.length>1e-6: rot(P[f'thumb_0{k}_{s}'],v.normalized(),v.length)
    if log: print('## pulgar error',round(eb,2),[round(math.degrees(V(best[i:i+3]).length)) for i in (0,3,6)],'punta a',round((P[f'thumb_03_{s}'].tail-obj_tip).length*1000,1),'mm')
def puno(s='l',nombre='puno'):
    o=bpy.data.objects['cuerpo']; me=o.data
    g=o.vertex_groups; ids={g[f'{f}_{k}_{s}'].index for f in DEDOS+('thumb',) for k in ('01','02','03')}; hand=g['hand_'+s].index
    peso=[min(1,sum(q.weight for q in v.groups if q.group in ids)+.6*sum(q.weight for q in v.groups if q.group==hand)) for v in me.vertices]
    pose(s,True)
    sg=o.vertex_groups.new(name='suave'); [sg.add([i],w,'REPLACE') for i,w in enumerate(peso) if w>0]
    c=o.modifiers.new('cs','CORRECTIVE_SMOOTH'); c.factor=.6; c.iterations=14; c.smooth_type='LENGTH_WEIGHTED'; c.vertex_group='suave'; c.use_pin_boundary=True
    dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg).to_mesh(); co=[v.co.copy() for v in e.vertices]; o.evaluated_get(dg).to_mesh_clear()
    o.modifiers.remove(c); o.vertex_groups.remove(sg)
    for p in rig.pose.bones: p.matrix_basis.identity()
    bpy.context.view_layer.update()
    for i,v in enumerate(me.vertices):
        if peso[i]<=0: co[i]=v.co.copy()
    forma(o,nombre,co)

def biceps():      # bíceps en tensión: se suma a la forma del puño
    o=bpy.data.objects['cuerpo']; k=o.data.shape_keys.key_blocks['puno']; b=rig.data.bones['upperarm_l']; a,c=b.head_local,b.tail_local; d=c-a
    ids={o.vertex_groups[n].index for n in ('upperarm_l','upperarm_giro1_l','upperarm_giro2_l')}
    for i,v in enumerate(o.data.vertices):
        w=sum(q.weight for q in v.groups if q.group in ids)
        if w<=0: continue
        t=(v.co-a).dot(d)/d.length_squared; rad=v.co-(a+d*t)
        if rad.length<1e-5: continue
        frente=max(0,-rad.normalized().y)**1.5
        k.data[i].co+=rad.normalized()*.015*w*frente*math.exp(-((t-.58)/.2)**2)

if __name__=='__main__':
    c=bpy.data.objects['cuerpo']
    if c.data.shape_keys: raise SystemExit('Este .blend ya tiene las formas del festejo: hay que partir del que arma personaje.py')
    cara(); puno('l'); biceps()
    bpy.ops.wm.save_mainfile()
    print('>> festejo agregado')
