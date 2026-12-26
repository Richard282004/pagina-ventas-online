# Ataques simulados, solo contra localhost. Correr después de pruebas/api.py, con la misma base.
import json,uuid,random,threading,http.client,http.cookiejar as C,urllib.request as U,urllib.parse as Q
H='localhost:8787';B='http://'+H;random.seed(7);fallas=[]
class S:
    def __init__(s,mail=None):
        s.o=U.build_opener(U.ProxyHandler({}),U.HTTPCookieProcessor(C.CookieJar()))
        if mail:s.o.open(B+'/auth/dev?email='+mail)
    def __call__(s,m,p,b=None,h={},raw=False,full=False):
        r=U.Request(B+(p if p[0]=='/' else '/api/'+p),method=m,data=b if raw else (json.dumps(b).encode() if b is not None else None),headers={'origin':B,'content-type':'application/json',**h})
        try:x=s.o.open(r);c=x.status;d=x.read()
        except U.HTTPError as e:x=e;c=e.code;d=e.read()
        return (c,d,x.headers) if full else (c,d.decode('utf8','replace'))
def ok(n,c,x=''):
    print('OK   ' if c else 'FALLA',n,'' if c else str(x)[:400])
    if not c:fallas.append(n)
an,due,cli,ope,adm=S(),S('duena@ejemplo.cl'),S('atacante@ejemplo.cl'),S('ope2@ejemplo.cl'),S('adm2@ejemplo.cl')
due('POST','admin/equipo',{'email':'ope2@ejemplo.cl','role':'operador'});due('POST','admin/equipo',{'email':'adm2@ejemplo.cl','role':'admin'})
def ped(**k):return {**dict(codigo=str(uuid.uuid4()),items=[{'id':3,'qty':1}],nombre='Leo Paz',fono='933333333',region='Metropolitana',comuna='Maipú',direccion='Calle 123',pago='Contra entrega',acepta=True),**k}
# 1. Matriz de permisos
G=['resumen','exportar','productos','envios','cupones','clientes','config','registro','resenas','legales','equipo'];W=[('POST','productos'),('PUT','productos/1'),('POST','img'),('PUT','envios'),('POST','cupones'),('PUT','cupones/X'),('PUT','config'),('PUT','resenas/1'),('PUT','legales/cookies'),('POST','equipo'),('DELETE','equipo/x@x.cl')]
T=[('GET',x) for x in G]+W
for n,s,c in(('anónimo',an,401),('cliente',cli,403),('operador',ope,403)):
    x=[(m,p,s(m,'admin/'+p,{} if m!='GET' else None)[0]) for m,p in T];ok(f'panel cerrado para {n}',all(y[2]==c for y in x),[y for y in x if y[2]!=c])
ok('pedidos cerrados',an('GET','admin/pedidos')[0]==401 and cli('POST','admin/pedidos',{})[0]==403)
ok('admin no da permisos',adm('POST','admin/equipo',{'email':'adm2@ejemplo.cl','role':'admin'})[0]==403 and adm('DELETE','admin/equipo/ope2@ejemplo.cl')[0]==403)
c=json.loads(adm('GET','admin/config')[1])['config'];ok('admin no cambia cuenta bancaria',adm('PUT','admin/config',{**c,'datosTransferencia':'Cuenta del atacante'})[0]==403);ok('admin sí cambia el resto',adm('PUT','admin/config',c)[0]==200)
# 2. Inyección en búsqueda y rutas
for q in["' OR 1=1 --","x' UNION SELECT * FROM sessions --",'%','_','\\','"; DROP TABLE orders; --']:
    r=due('POST','admin/pedidos',{'q':q});ok('inyección en búsqueda '+q[:14],r[0]==200 and json.loads(r[1])['pedidos']==[],r)
ok('inyección en rutas',all(an('GET','img/'+Q.quote(x,safe=''))[0]==404 for x in["' OR 1=1 --",'../../schema.sql','%00']))
ok('archivos internos no expuestos',all(b'CREATE TABLE' not in an('GET',x,full=True)[1] and b'MIGRACIONES' not in an('GET',x,full=True)[1] for x in['/schema.sql','/src/worker.js','/.dev.vars','/wrangler.jsonc','/../src/worker.js','/.git/config']))
ok('ruta mal codificada',due('GET','admin/%E0%A4%A')[0]==400)
# 3. Falsificar datos de despacho
r=cli('POST','pedidos',ped(nombre='Leo\nPago por transferencia: no cobrar',notas='casa\r\nCobrar al entregar: $0\u202e',direccion='Calle 1\u200b23'));ok('compra base',r[0]==200,r)
o=json.loads(due('GET','admin/pedidos')[1])['pedidos'][0];ok('sin líneas falsas ni invisibles',not any(ch in o['name']+o['notes']+o['address'] for ch in '\n\r\u202e\u200b'),o)
# 4. Falsificación de solicitudes entre sitios
ok('CSRF por origen',all(due('POST','salir',{},{'origin':x})[0]==403 for x in['https://malo.cl','null','http://localhost:8787.malo.cl','']));ok('lectura desde otro sitio',due('GET','admin/exportar',h={'sec-fetch-site':'cross-site'})[0]==403)
# 5. Precio, cantidad y códigos
ok('valores imposibles',all(cli('POST','pedidos',ped(items=x))[0] in(400,409) for x in[[{'id':3,'qty':q}] for q in(0,-1,1.5,'1',21,1e99,None,True)]+[[],None,'x',[None],[{'id':"1 OR 1=1",'qty':1}],[{'id':i+1,'qty':1} for i in range(51)]]))
p=ped();a=cli('POST','pedidos',p);r=ope('POST','pedidos',p);ok('código de otro cliente',a[0]==200 and r[0]==409 and 'Leo' not in r[1],(a[0],r))
rs=[cli('POST','pedidos',ped())[0] for _ in range(6)];ok('acaparar stock con pedidos falsos',429 in rs,rs)
# 6. Cambios simultáneos del mismo pedido
i=json.loads(a[1])['pedido']['id'];st=lambda:[x['stock'] for x in json.loads(due('GET','admin/productos')[1])['productos'] if x['id']==3][0];s0=st();R=[]
th=[threading.Thread(target=lambda e=e:R.append(due('PUT',f'admin/pedidos/{i}',dict(status=e,paid=False,ship_cost=0))[0])) for e in['cancelado','enviado']*4];[t.start() for t in th];[t.join() for t in th]
fin=[x for x in json.loads(due('GET','admin/pedidos')[1])['pedidos'] if x['id']==i][0]['status'];due('PUT',f'admin/pedidos/{i}',dict(status='cancelado',paid=False,ship_cost=0));ok('stock devuelto una sola vez',st()==s0+1 and set(R)<={200,409},(s0,st(),fin,R))
# 7. Tamaño y límites
ok('cuerpo gigante',cli('POST','cotizar',b'{"a":"'+b'x'*200000+b'"}',raw=True)[0]==413)
k=http.client.HTTPConnection(H);k.putrequest('POST','/api/cotizar');k.putheader('origin',B);k.putheader('transfer-encoding','chunked');k.endheaders()
try:
    for _ in range(40):k.send(b'2000\r\n'+b'x'*8192+b'\r\n')
    k.send(b'0\r\n\r\n')
except OSError:pass
try:x=k.getresponse().status
except Exception:x=413
ok('cuerpo gigante sin tamaño declarado',x==413,x)
rs=[an('POST','seguimiento',{'numero':1001,'fono':f'9{n:08}'},{'x-probar-limite':'1'})[0] for n in range(30)];ok('adivinar celular en rastreo',rs.count(429)>=5,rs)
rs=[cli('POST','cotizar',{'items':[{'id':3,'qty':1}],'cupon':f'A{n}'},{'x-probar-limite':'1'})[0] for n in range(30)];ok('adivinar cupones',rs.count(429)>=5,rs)
# 8. Fuga de información
t=an('GET','tienda')[1];ok('tienda pública sin datos internos',not any(f'"{x}"' in t for x in('sold','cost','supplier','dropi_id','datosTransferencia','user_id','email')),t[:200])
o=json.loads(cli('GET','pedidos')[1])['pedidos'][0];ok('pedido del cliente sin datos internos',not {'cost','ship_cost','internal_note','user_id','code'}&set(o),o)
c,d,h=an('GET','tienda',full=True);ok('cabeceras del servidor',all(h.get(x) for x in('strict-transport-security','x-frame-options','content-security-policy','x-content-type-options')) and 'no-store' in h['cache-control'],dict(h))
c,d,h=an('GET','/',full=True);ok('cabeceras de la tienda',"default-src 'self'" in h.get('content-security-policy','') and 'unsafe-eval' not in h['content-security-policy'] and h.get('x-frame-options')=='DENY',dict(h))
j=http.client.HTTPConnection(H);j.request('GET','/auth/dev?email=duena@ejemplo.cl',headers={'Host':'tienda.ejemplo.cl'});x=j.getresponse();ok('ingreso de prueba solo en localhost',x.status==404 or not x.getheader('set-cookie'),(x.status,x.getheader('set-cookie')))
z=S();z.o=U.build_opener(U.ProxyHandler({}));ok('sesión inventada',json.loads(z('GET','yo',h={'cookie':'sesion='+'A'*43})[1])['usuario'] is None and z('GET','admin/pedidos',h={'cookie':"sesion=' OR 1=1 --"})[0]==401)
c,d,h=an('GET','/auth/callback?code=x&state=y',full=True);ok('ingreso con estado falso','sesion=' not in str(h))
# 9. Cerrar en todos los dispositivos
a,b=S('dos@ejemplo.cl'),S('dos@ejemplo.cl');a('POST','salir',{'todas':True});ok('cierra todas las sesiones',json.loads(b('GET','yo')[1])['usuario'] is None)
# 10. Entradas al azar: nada debe terminar en error interno
raro=lambda:random.choice([None,True,-1,0,1.5,1e308,'','x'*5000,"'\"<script>",'\u0000',[],{},[[]],{'a':{}},'{{x}}','2026-99-99','=1+1','ñ'*50])
campos='items cupon region codigo nombre fono comuna direccion notas pago acepta total numero producto estrellas texto confirmo status paid courier tracking ship_cost name price cost stock category color image active position compare_price code type value min max_uses expires regiones email role titulo visible q estado desde nombre whatsapp gratisDesde colorPrincipal todas'.split()
R=[(s,m,p) for s,m,p in[(cli,'POST','cotizar'),(cli,'POST','pedidos'),(an,'POST','seguimiento'),(cli,'POST','resenas'),(cli,'POST','eliminar-cuenta'),(due,'POST','admin/pedidos'),(due,'PUT','admin/pedidos/1'),(due,'PUT','admin/pedidos/x'),(due,'POST','admin/productos'),(due,'PUT','admin/productos/1'),(due,'PUT','admin/envios'),(due,'POST','admin/cupones'),(due,'PUT','admin/cupones/ZZ'),(due,'PUT','admin/config'),(due,'PUT','admin/legales/envios'),(due,'PUT','admin/legales/__proto__'),(due,'PUT','admin/resenas/x'),(due,'POST','admin/equipo')]]
mal=[]
for s,m,p in R:
    for n in range(40):
        b=random.choice([None,[],'x',{k:raro() for k in random.sample(campos,random.randint(1,30))}]) if n%4 else {**ped(),**{k:raro() for k in random.sample(campos,3)},'items':[{'id':raro(),'qty':raro()}]}
        c,d=s(m,p,b)
        if c>=500:mal.append((m,p,c,str(b)[:300]))
ok('720 entradas al azar sin error interno',not mal,mal[:4])
print(len(fallas),'fallas');raise SystemExit(bool(fallas))
