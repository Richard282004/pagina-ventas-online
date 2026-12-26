# Requiere base local nueva con ejemplo.sql, `npm run dev` activo y OWNER_EMAIL=duena@ejemplo.cl en .dev.vars
import json,uuid,urllib.request as U,http.cookiejar as C,threading
B='http://localhost:8787'
class S:
    def __init__(s,mail=None):
        s.o=U.build_opener(U.ProxyHandler({}),U.HTTPCookieProcessor(C.CookieJar()))
        if mail:s.o.open(B+'/auth/dev?email='+mail)
    def __call__(s,m,p,b=None,origin=B,raw=False):
        r=U.Request(B+'/api/'+p,method=m,data=b if raw else (json.dumps(b).encode() if b is not None else None),headers={'origin':origin,'content-type':'application/json'})
        try:x=s.o.open(r);c=x.status;d=x.read()
        except U.HTTPError as e:c=e.code;d=e.read()
        try:return c,json.loads(d)
        except: return c,d
fallas=[]
def ok(n,c,x=''):
    print('OK   ' if c else 'FALLA',n,'' if c else x)
    if not c:fallas.append(n)
an,due,cli,cli2,adm,ope=S(),S('duena@ejemplo.cl'),S('camila@ejemplo.cl'),S('pedro@ejemplo.cl'),S('adm@ejemplo.cl'),S('ope@ejemplo.cl')
def ped(**k):return {**dict(codigo=str(uuid.uuid4()),items=[{'id':1,'qty':1}],nombre='Camila Soto',fono='+56 9 1234 5678',region='Metropolitana',comuna='Ñuñoa',direccion='Irarrázaval 1234',pago='Contra entrega',acepta=True),**k}
st=lambda i:[p for p in due('GET','admin/productos')[1]['productos'] if p['id']==i][0]['stock']
ok('anonimo no compra',an('POST','pedidos',ped())[0]==401)
ok('cliente no entra a panel',cli('GET','admin/resumen')[0]==403)
ok('origen ajeno bloqueado',cli('POST','pedidos',ped(),origin='https://malo.cl')[0]==403)
r=due('POST','admin/equipo',{'email':'Adm@ejemplo.cl','role':'admin'});ok('dar admin',r[0]==200,r)
due('POST','admin/equipo',{'email':'ope@ejemplo.cl','role':'operador'})
ok('admin ve resumen',adm('GET','admin/resumen')[0]==200)
ok('admin no toca equipo',adm('POST','admin/equipo',{'email':'z@z.cl','role':'admin'})[0]==403)
ok('operador sin resumen',ope('GET','admin/resumen')[0]==403)
ok('operador no exporta',ope('GET','admin/exportar')[0]==403)
s0=st(1);p=ped();r=cli('POST','pedidos',p);ok('compra',r[0]==200 and r[1]['pedido']['total']==19990+3990,r);oid=r[1]['pedido']['id']
r2=cli('POST','pedidos',p);ok('doble clic no duplica',r2[1]['pedido']['id']==oid and st(1)==s0-1)
ok('otro no ve pedido',cli2('GET','pedidos')[1]['pedidos']==[] and cli2('POST','pedidos',p)[0]!=200, cli2('POST','pedidos',p))
x=ope('GET','admin/pedidos')[1]['pedidos'][0];ok('operador sin costos','cost' not in x and 'cost' not in x['items'][0])
ok('total adulterado',cli('POST','pedidos',ped(total=1))[0]==409)
ok('cantidad negativa',cli('POST','pedidos',ped(items=[{'id':1,'qty':-1}]))[0]==400)
r=due('POST','admin/cupones',dict(code='verano10',type='porcentaje',value=10,min=0,max_uses=1,expires=''));ok('cupon',r[0]==200,r)
r=cli('POST','pedidos',ped(cupon='VERANO10',items=[{'id':3,'qty':1}]));ok('usa cupon',r[0]==200 and r[1]['pedido']['discount']==899,r);co=r[1]['pedido']['id']
ok('cupon agotado',cli2('POST','pedidos',ped(cupon='VERANO10'))[0]==400)
base=dict(status='cancelado',paid=False,ship_cost=0)
s3=st(3);ope('PUT',f'admin/pedidos/{co}',base);ope('PUT',f'admin/pedidos/{co}',base);ok('cancelar devuelve stock una vez',st(3)==s3+1,(s3,st(3)))
ok('no reabre',ope('PUT',f'admin/pedidos/{co}',{**base,'status':'nuevo'})[0]==409)
ok('cupon liberado',due('GET','admin/cupones')[1]['cupones'][0]['uses']==0)
# carrera por stock: mochila 4 unidades, 8 compradores
rs=[];us=[S(f'c{i}@ejemplo.cl') for i in range(8)]
th=[threading.Thread(target=lambda u=u:rs.append(u('POST','pedidos',ped(items=[{'id':8,'qty':1}]))[0])) for u in us];[t.start() for t in th];[t.join() for t in th]
ok('sin sobreventa',rs.count(200)==4 and st(8)==0 and set(rs)<={200,409},rs)
sh=due('GET','admin/envios')[1]['regiones']
for z in sh:
    if z['region']=='Magallanes':z['cod']=0
r=adm('PUT','admin/envios',{'regiones':sh});ok('editar envios',r[0]==200,r)
ok('sin contra entrega',cli('POST','pedidos',ped(region='Magallanes'))[0]==400)
cfg=due('GET','admin/config')[1]['config'];cfg.update(datosTransferencia='Banco Ejemplo\nCuenta 000',whatsapp='56900000000',anuncio='Envío gratis sobre $45.000')
r=due('PUT','admin/config',cfg);ok('config',r[0]==200,r)
ok('datos banco no publicos','datosTransferencia' not in an('GET','tienda')[1]['config'])
ok('banco al comprador',cli('POST','pedidos',ped(pago='Transferencia',items=[{'id':2,'qty':3}]))[1].get('datosTransferencia','').startswith('Banco'))
png=bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cf500f0003860180a5e3c5b40000000049454e44ae426082')
r=due('POST','admin/img',png,raw=True);ok('imagen',r[0]==200 and an('GET',r[1]['url'][5:])[1]==png,r)
ok('rechaza svg',due('POST','admin/img',b'<svg onload=1>',raw=True)[0]==400)
due('DELETE','admin/equipo/ope%40ejemplo.cl');ok('quitar acceso inmediato',ope('GET','admin/pedidos')[0]==403)
x=ped(nombre='=HYPERLINK(1)');cli('POST','pedidos',x);c=due('GET','admin/exportar');ok('csv seguro',c[0]==200 and b"\"'=HYPER" in c[1])
for s in('clientes','registro','resumen','equipo'):ok(s,due('GET','admin/'+s)[0]==200)
ok('opinar sin recibir',cli('POST','resenas',dict(producto=1,estrellas=5,texto='Muy buena'))[0]==403)
due('PUT',f'admin/pedidos/{oid}',dict(status='entregado',paid=True,ship_cost=0,courier='Starken',tracking='ABC'))
r=cli('POST','resenas',dict(producto=1,estrellas=4,texto='Llego bien <b>x</b>'));ok('opinar',r[0]==200,r)
ok('una sola opinion',cli('POST','resenas',dict(producto=1,estrellas=1,texto='Otra vez'))[0]==409)
z=an('GET','tienda')[1];ok('opinion publica sin apellido',z['resenas'][0]['name']=='Camila S.' and 'user_id' not in z['resenas'][0])
r=an('POST','seguimiento',dict(numero=f'#{oid+1000}',fono='912345678'));ok('rastreo',r[0]==200 and set(r[1])=={'status','courier','tracking','created_at'},r)
ok('rastreo celular ajeno',an('POST','seguimiento',dict(numero=oid+1000,fono='911111111'))[0]==404)
pr=[q for q in due('GET','admin/productos')[1]['productos'] if q['id']==4][0]
ok('descuento invalido',due('PUT','admin/productos/4',{**pr,'compare_price':100})[0]==400)
r=due('PUT','admin/productos/4',{**pr,'compare_price':15990});ok('descuento',r[0]==200,r)
rv=due('GET','admin/resenas')[1]['resenas'][0]['id'];due('PUT',f'admin/resenas/{rv}',dict(visible=False));ok('ocultar opinion',an('GET','tienda')[1]['resenas']==[]);due('PUT',f'admin/resenas/{rv}',dict(visible=True))
ok('sin aceptar no compra',cli('POST','pedidos',ped(acepta=False))[0]==400)
z=an('GET','legales')[1]['documentos'];ok('legales sin variables sueltas',len(z)==5 and not any('{{' in d['texto'] for d in z) and 'RUT:' not in z[2]['texto'])
ok('operador no edita legales',cli('PUT','admin/legales/cookies',dict(titulo='x',texto='y'*60))[0]==403)
ok('variable inexistente',due('PUT','admin/legales/cookies',dict(titulo='Cookies',texto='{{nada}} '+'y'*60))[0]==400)
r=due('PUT','admin/legales/cookies',dict(titulo='Cookies',texto='Vendedor {{tienda}} '+'y'*60));z=an('GET','legales')[1]['documentos'][4];ok('nueva version',r[0]==200 and z['version']>=1 and 'Lúcuma' in z['texto'],r)
b=S('borra@ejemplo.cl');r=b('POST','pedidos',ped(items=[{'id':5,'qty':1}],nombre='Ana Rojas',fono='977777777'));k=r[1]['pedido']['id']
ok('no elimina con pedido en curso',b('POST','eliminar-cuenta',dict(confirmo='ELIMINAR'))[0]==409)
due('PUT',f'admin/pedidos/{k}',dict(status='entregado',paid=True,ship_cost=0));ok('descarga mis datos','Ana Rojas' in json.dumps(b('GET','mis-datos')[1]))
ok('pide confirmar',b('POST','eliminar-cuenta',{})[0]==400)
ok('elimina cuenta',b('POST','eliminar-cuenta',dict(confirmo='ELIMINAR'))[0]==200 and b('GET','yo')[1]['usuario'] is None)
q=[o for o in due('GET','admin/pedidos')[1]['pedidos'] if o['id']==k][0];ok('venta sin datos personales','977777777' not in json.dumps(q) and 'Ana' not in json.dumps(q) and 'borra@' not in json.dumps(q) and q['total']>0,q);ok('guarda version aceptada','terminos:0' in q['terms'],q['terms'])
cli('POST','salir',{});ok('salir',cli('GET','yo')[1]['usuario'] is None)
r=U.Request(B+'/auth/google');
class N(U.HTTPRedirectHandler):
    def redirect_request(s,*a):return None
try:U.build_opener(U.ProxyHandler({}),N).open(r)
except U.HTTPError as e:ok('redirige a Google',e.code==302 and 'accounts.google.com' in e.headers['location'] and 'HttpOnly' in e.headers['set-cookie'])
raise SystemExit(bool(fallas))
