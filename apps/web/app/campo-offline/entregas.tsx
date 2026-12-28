'use client';
// Modo «Entregas» de la PWA de campo: el técnico declara sin señal las entregas de sus productores asignados y las envía al volver la conexión.
import { useEffect, useState } from 'react';
import { API_URL } from '../../lib/api';
import { fieldShellReady, prepareShell } from '../../lib/field-shell';
import { fieldStorageStatus } from '../../lib/field-offline/store';
import { DeliveryOfflineStore, fetchDeliveryReference, type DeliveryDraft } from '../../lib/field-offline/deliveries';

const errorText=(error:unknown)=>error instanceof TypeError?'No hay conexión con el servidor. Las entregas guardadas en este teléfono se conservan; vuelve a intentarlo cuando tengas señal.':error instanceof Error?error.message:'No se pudo completar la acción. Lo guardado se conserva.';
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
const STATUS:Record<DeliveryDraft['status'],string>={PENDING:'Pendiente de enviar',SYNCED:'Declarada en el servidor',REJECTED:'Rechazada: revisa el motivo'};

export function DeliveriesField({org:initialOrg}:{org:string}) {
  const [org,setOrg]=useState(initialOrg);const [pin,setPin]=useState('');const [accounts,setAccounts]=useState<string[]>([]);const [account,setAccount]=useState('');
  const [store,setStore]=useState<DeliveryOfflineStore|null>(null);const [drafts,setDrafts]=useState<DeliveryDraft[]>([]);const [notice,setNotice]=useState('');const [busy,setBusy]=useState(false);
  const [shell,setShell]=useState(false);const [persistent,setPersistent]=useState(false);
  const [producerId,setProducerId]=useState('');const [productId,setProductId]=useState('');const [locationId,setLocationId]=useState('');
  const [date,setDate]=useState(today());const [quantity,setQuantity]=useState('');const [plots,setPlots]=useState<string[]>([]);const [notes,setNotes]=useState('');
  useEffect(()=>{void DeliveryOfflineStore.accounts().then(ids=>{setAccounts(ids);setAccount(ids[0]??'');}).catch(e=>setNotice(errorText(e)));void fieldShellReady().then(setShell);void navigator.storage?.persisted?.().then(setPersistent);},[]);
  const run=async(action:()=>Promise<void>)=>{setBusy(true);setNotice('');try{await action();}catch(e){setNotice(errorText(e));}finally{setBusy(false);}};
  const opened=(current:DeliveryOfflineStore)=>{setStore(current);setOrg(current.organizationId);setDrafts(current.drafts());setPin('');const r=current.reference;setProductId(p=>p||r.products[0]?.id||'');setLocationId(l=>l||r.locations[0]?.id||'');};
  const prepare=()=>run(async()=>{
    const token=sessionStorage.getItem('tl_token');if(!token)throw new Error('Primero inicia sesión online en Terra Link y vuelve a Campo sin conexión.');
    if(!/^[0-9a-f-]{36}$/i.test(org))throw new Error('Abre esta pantalla desde el menú de Terra Link de tu organización.');
    const current=await DeliveryOfflineStore.prepare(org,await fetchDeliveryReference(API_URL,token,org),pin);
    opened(current);setAccounts(await DeliveryOfflineStore.accounts());setAccount(current.account);
    const status=await fieldStorageStatus();setPersistent(status.persistent);setShell(await prepareShell());
    setNotice(`Listo: ${current.reference.producers.length} productores asignados, ${current.reference.products.length} productos y ${current.reference.locations.length} centros guardados en este teléfono.${status.persistent?'':' El navegador no concedió almacenamiento persistente: instala la PWA para protegerlo.'}`);
  });
  const unlock=()=>run(async()=>{const current=await DeliveryOfflineStore.unlock(account,pin);opened(current);setNotice('Entregas recuperadas desde este teléfono.');});
  const save=()=>run(async()=>{
    if(!store)throw new Error('Prepara o desbloquea tus entregas.');
    await store.saveDelivery({producer_id:producerId,product_id:productId,location_id:locationId,delivery_date:date,quantity_kg:quantity,origins:plots.map(plot_id=>({plot_id})),notes});
    setDrafts(store.drafts());setQuantity('');setPlots([]);setNotes('');setNotice('Entrega guardada en este teléfono y pendiente de enviar. Puedes cerrar y volver a abrir la PWA.');
  });
  const synchronize=()=>run(async()=>{if(!store)return;try{const r=await store.sync(API_URL,sessionStorage.getItem('tl_token')??'');setNotice(`Sincronización terminada: ${r.accepted} declaradas, ${r.rejected} rechazadas, ${r.pending} pendientes.`);}finally{setDrafts(store.drafts());}});
  const ref=store?.reference;const pending=drafts.filter(d=>d.status==='PENDING').length;
  const producerPlots=ref?.plots.filter(p=>p.producer_id===producerId)??[];
  return <main style={{maxWidth:1000,margin:'0 auto',padding:16}}>
    <header><a href="/organizaciones">Volver a Terra Link (requiere conexión)</a><h1>Entregas sin conexión</h1>
      <p>Declara en campo las entregas de tus productores asignados. Se envían al recuperar la señal. Una entrega declarada no es recepción, pesaje ni inventario: el centro de acopio la confirma al recibirla.</p></header>
    <p role="status">{store?`Datos de referencia del ${store.referenceAt.slice(0,16).replace('T',' ')} · Aplicación: ${shell?'descargada':'pendiente'} · Almacenamiento persistente: ${persistent?'sí':'no concedido'}`:'Prepara tus entregas con conexión o desbloquea lo ya guardado.'}</p>
    {notice&&<p role="alert">{notice}</p>}
    <section aria-labelledby="dl-prepare"><h2 id="dl-prepare">1. Preparar con conexión</h2>
      {!store&&<><label>PIN local de 8 a 12 cifras<input type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={e=>setPin(e.target.value)}/></label>
        <p>El PIN cifra las entregas guardadas en este teléfono. Sin él no se pueden recuperar.</p>
        <button disabled={busy} onClick={prepare}>Preparar entregas con conexión</button>
        {accounts.length>0&&<><h3>Recuperar entregas guardadas</h3><label>Perfil<select value={account} onChange={e=>setAccount(e.target.value)}>{accounts.map((id,i)=><option key={id} value={id}>Perfil de entregas {i+1}</option>)}</select></label>
          <button disabled={busy||!pin} onClick={unlock}>Desbloquear sin conexión</button></>}</>}
      {store&&<><label>PIN para actualizar<input type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={e=>setPin(e.target.value)}/></label>
        <button disabled={busy||!pin} onClick={()=>run(async()=>{const token=sessionStorage.getItem('tl_token');if(!token)throw new Error('Inicia sesión online para actualizar.');const c=await DeliveryOfflineStore.prepare(store.organizationId,await fetchDeliveryReference(API_URL,token,store.organizationId),pin);opened(c);setNotice('Productores y catálogos actualizados. Las entregas guardadas se conservan.');})}>Actualizar productores y catálogos (requiere el PIN)</button>
        <button disabled={busy} onClick={()=>{setStore(null);setDrafts([]);setPin('');setNotice('Entregas bloqueadas. Lo guardado permanece cifrado.');}}>Bloquear</button></>}
    </section>
    {store&&ref&&<><section aria-labelledby="dl-capture"><h2 id="dl-capture">2. Registrar entrega en campo</h2>
      <label>Productor<select value={producerId} onChange={e=>{setProducerId(e.target.value);setPlots([]);}}><option value="">Selecciona un productor asignado</option>{ref.producers.map(p=><option key={p.id} value={p.id}>{p.producer_code} · {p.display_name??'Sin nombre visible'}</option>)}</select></label>
      <label>Producto<select value={productId} onChange={e=>setProductId(e.target.value)}>{ref.products.map(p=><option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}</select></label>
      <label>Centro de acopio de destino<select value={locationId} onChange={e=>setLocationId(e.target.value)}>{ref.locations.map(l=><option key={l.id} value={l.id}>{l.name} ({l.code})</option>)}</select></label>
      <label>Fecha de entrega<input type="date" value={date} max={today()} onChange={e=>setDate(e.target.value)}/></label>
      <label>Cantidad declarada (kg)<input inputMode="decimal" value={quantity} placeholder="Ej. 125,5" onChange={e=>setQuantity(e.target.value)}/></label>
      <fieldset><legend>Parcelas de origen (opcional)</legend>
        {!producerId?<p>Elige primero el productor.</p>:!producerPlots.length?<p>Este productor no tiene parcelas activas en tus datos descargados. Puedes declarar la entrega; el origen se completa después.</p>:
          producerPlots.map(p=><label key={p.id} style={{display:'block'}}><input type="checkbox" checked={plots.includes(p.id)} onChange={e=>setPlots(s=>e.target.checked?[...s,p.id]:s.filter(x=>x!==p.id))}/> {p.plot_code}{p.name?` · ${p.name}`:''}</label>)}
      </fieldset>
      <label>Notas (opcional)<input value={notes} maxLength={500} onChange={e=>setNotes(e.target.value)}/></label>
      <button disabled={busy||!producerId||!quantity} onClick={save}>Guardar entrega en este teléfono</button>
    </section>
    <section aria-labelledby="dl-sync"><h2 id="dl-sync">3. Entregas y sincronización</h2>
      <p>{drafts.length} entregas locales · {pending} pendientes. No borres los datos del sitio: perderías lo que no se haya enviado.</p>
      <p>Para enviar, inicia sesión online con la misma cuenta. El servidor vuelve a comprobar tus permisos y la asignación de cada productor.</p><a href="/">Iniciar sesión online</a>
      <button disabled={busy||!pending} onClick={synchronize}>Sincronizar entregas</button>
      {drafts.map(d=><article key={d.operation.operation_id} style={{borderBottom:'1px solid #ccd8d0',padding:8}}>
        <h3>{d.summary.producer} · {d.summary.quantity_kg} kg</h3>
        <p>{d.summary.product} → {d.summary.location} · {d.summary.date}</p>
        <p>{STATUS[d.status]}{d.delivery_code?` · ${d.delivery_code}`:''}{d.message?` · ${d.message}`:''}</p>
        {d.delivery_id&&<a href={`/organizaciones/${store.organizationId}/entregas/${d.delivery_id}`}>Abrir entrega en el servidor</a>}
      </article>)}
    </section></>}
  </main>;
}
