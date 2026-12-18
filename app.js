/* ===== Utilidades ===== */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const HORAS = ['10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00','19:00']; // horas de INICIO posibles (la última clase termina a las 20:00)
const rango = (h,d) => h+' - '+String(parseInt(h)+d).padStart(2,'0')+':00'; // 10:00 + 2 → 10:00 - 12:00
const PRECIOS = {1:50, 2:80}; // precio por duración de la clase (horas → pesos)
const money = n => new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(n||0);
const iso = d => d.toISOString().slice(0,10);
const fmtDate = s => new Date(s+'T12:00:00').toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long'});
let CFG = {}, S = {};

function view(name){
  ['home','asesoria','cursos','consulta','admin'].forEach(v => $('#v-'+v).hidden = v !== name);
  window.scrollTo(0,0);
}
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if(!g) return;
  const v = g.dataset.go; v==='asesoria' ? startAsesoria() : v==='cursos' ? loadCursos() : v==='consulta' ? startConsulta() : view(v);
});
$('#home').onclick = e => { e.preventDefault(); location.hash=''; view('home'); };
$('#modal').onclick = () => $('#modal').hidden = true;

/* Código corto único: ASE-492 / CUR-108 (reintenta si ya existe) */
async function crearTicket(data, prefijo){
  for(let i=0;i<5;i++){
    const codigo = prefijo+'-'+Math.floor(100+Math.random()*900*(i+1));
    const { error } = await sb.from('tickets').insert({...data, codigo});
    if(!error) return codigo;
    if(error.code !== '23505') throw error;
  }
  throw new Error('No se pudo generar el ticket, intenta de nuevo.');
}
function ticketHTML(t, msg){
  const rows = t.rows.map(([k,v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('');
  const txt = `Hola, soy ${t.alumno}. Mi ticket ${t.codigo}:\n` + t.rows.map(([k,v])=>`${k}: ${v}`).join('\n') + `\n${msg}`;
  const url = `https://wa.me/525540576196?text=${encodeURIComponent(txt)}`;
  return `<div class="printable"><div class="ticket"><div class="code">${t.codigo}</div><dl>${rows}<dt>Estado</dt><dd>Pendiente de confirmación y pago</dd></dl><p class="fine">Al generar este ticket aceptaste los términos y condiciones.</p></div>
   <div class="card">
     <h3>Datos para transferencia</h3>
     <p><b>Monto a transferir:</b> ${money(t.monto)}</p>
     <p><b>Banco:</b> BBVA</p>
     <p><b>Titular:</b> Martin Edgar Ruiz Miguel</p>
     <p><b>Cuenta / CLABE:</b> 012 180 01534195771 5</p>
     <p><b>Concepto:</b> ${t.codigo} (importante poner tu ID)</p>
   </div></div>
   <a class="wa" href="${url}" target="_blank" rel="noopener">Enviar ticket por WhatsApp</a>
   <p>Transfiere <b>${money(t.monto)}</b> colocando <b>${t.codigo}</b> en el concepto y envía tu comprobante por WhatsApp para confirmar.</p>
   <div class="row"><button class="ghost" onclick="window.print()">Descargar / imprimir</button><button class="ghost" data-go="home">Volver al inicio</button></div>`;
}

/* ===== Portada: precios y preguntas frecuentes ===== */
const LUGAR_SESIONES = 'Las sesiones se realizan en línea por Google Meet. Cuando tu clase esté confirmada, el enlace de la reunión aparece en «Consultar mi ticket».';
function renderInfo(){
  const faq = [
   ['¿Cómo agendo una clase?', `<ol><li>Pulsa «Agendar asesoría».</li><li>Elige tu nivel y la materia.</li><li>Elige la duración: 1 o 2 horas.</li><li>Selecciona fecha y un horario disponible.</li><li>Llena tus datos y acepta los términos y condiciones.</li><li>Se genera tu ticket: transfiere el monto con tu código en el concepto y envía el comprobante por WhatsApp. Tu clase queda confirmada cuando se verifique tu pago, y tu enlace de Google Meet aparece en «Consultar mi ticket».</li></ol>`],
   ['¿Cuánto cuestan las asesorías?', `<p>1 hora: <b>${money(PRECIOS[1])}</b>. 2 horas: <b>${money(PRECIOS[2])}</b>. El pago se hace por transferencia.</p>`],
   ['¿Dónde se realizan las sesiones?', `<p>${esc(LUGAR_SESIONES)}</p>`],
   ['¿Qué pasa si hay una desconexión durante la clase?', `<p>Si el alumno o el profesor se desconectan y el tiempo restante de la clase es de más de 25 minutos, la clase se puede reagendar sin costo adicional. Si el tiempo restante es de 25 minutos o menos, no aplica el reagendado sin costo.</p>`],
   ['¿Cómo sé si mi ticket fue confirmado?', `<p>Pulsa «Consultar mi ticket» y escribe tu código y tu teléfono. Si ya está confirmado, ahí mismo aparece tu enlace de Google Meet.</p>`]
  ];
  $('#info').innerHTML = `<h2>Precios</h2><div class="prices">${[1,2].map(n=>`<div class="card"><p>${n} hora${n>1?'s':''}</p><div class="price">${money(PRECIOS[n])}</div></div>`).join('')}</div>
   <h2>Preguntas frecuentes</h2>${faq.map(([q,a])=>`<details class="faq"><summary>${q}</summary>${a}</details>`).join('')}`;
}

/* ===== Términos y condiciones (se aceptan al generar el ticket) ===== */
const terminos = () => [
  'Este ticket es una solicitud: tu horario o lugar queda reservado cuando se verifique tu pago y se confirme el ticket.',
  `Asesorías: ${money(PRECIOS[1])} por 1 hora y ${money(PRECIOS[2])} por 2 horas. Cursos: el precio indicado en cada curso.`,
  'El pago se hace por transferencia, colocando el código del ticket en el concepto, y el comprobante se envía por WhatsApp.',
  'Si hay una desconexión del alumno o del profesor durante la clase y el tiempo restante de la sesión es de más de 25 minutos, la clase se reagenda sin costo adicional. Si el tiempo restante es de 25 minutos o menos, no aplica el reagendado sin costo.',
  `Lugar de las sesiones: ${LUGAR_SESIONES}`
];
const terminosHTML = () => `<details class="terms"><summary>Ver términos y condiciones</summary><ol>${terminos().map(t=>`<li>${esc(t)}</li>`).join('')}</ol></details>
  <label class="chk"><input type="checkbox" id="f-terms"> He leído y acepto los términos y condiciones</label>`;

/* ===== Consultar ticket (código + teléfono) ===== */
function startConsulta(){
  view('consulta');
  $('#cons').innerHTML = `<h2>Consultar mi ticket</h2><p>Escribe el código de tu ticket y el teléfono con el que lo registraste.</p>
   <label>Código del ticket</label><input id="q-cod" placeholder="ASE-492" autocapitalize="characters">
   <label>Teléfono</label><input id="q-tel" type="tel" inputmode="tel">
   <p class="err" id="err"></p><button id="q-go">Consultar</button><div id="q-res"></div>`;
  $('#q-go').onclick = async () => {
    const cod = $('#q-cod').value.trim(), tel = $('#q-tel').value.trim();
    if(!cod || tel.replace(/\D/g,'').length<10){ $('#err').textContent='Escribe el código y un teléfono de 10 dígitos.'; return; }
    $('#err').textContent=''; $('#q-go').disabled = true;
    const { data, error } = await sb.rpc('consultar_ticket',{p_codigo:cod,p_telefono:tel});
    $('#q-go').disabled = false;
    if(error){ $('#err').textContent='No se pudo consultar, intenta de nuevo.'; return; }
    const t = data && data[0];
    if(!t){ $('#q-res').innerHTML = '<div class="card"><p>No encontramos un ticket con esos datos. Revisa el código y el teléfono.</p></div>'; return; }
    const precio = t.precio ?? PRECIOS[t.duracion];
    const rows = t.tipo==='curso' ? [['Curso',t.curso_titulo]]
      : [['Nivel',t.nivel],['Materia',t.materia],['Fecha',fmtDate(t.fecha)],['Hora',rango(t.hora,t.duracion)],['Duración',t.duracion+(t.duracion>1?' horas':' hora')]];
    rows.push(['Precio',money(precio)],['Alumno',t.alumno],['Estado',t.estado]);
    const msg = {Pendiente:'Tu ticket está pendiente. Se confirmará cuando se verifique tu pago: transfiere el monto con tu código en el concepto y envía el comprobante por WhatsApp.',
                 Confirmado:'¡Tu lugar está confirmado! Entra a la reunión a la hora de tu clase.', Cancelado:'Este ticket fue cancelado.'}[t.estado] || '';
    $('#q-res').innerHTML = `<div class="ticket"><div class="code">${esc(t.codigo)}</div><dl>${rows.map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div><p>${msg}</p>${t.estado==='Confirmado' ? (/^https?:\/\//i.test(t.enlace_meet||'') ? `<a class="meet" href="${esc(t.enlace_meet)}" target="_blank" rel="noopener">Entrar a la reunión (Google Meet)</a>` : '<p>Tu enlace de Google Meet aparecerá aquí en cuanto esté listo.</p>') : ''}`;
  };
}

/* ===== Landing ===== */
async function loadConfig(){
  const { data } = await sb.from('configuracion').select('*').eq('id',1).single();
  CFG = data || {};
  $('#hero').innerHTML = `${CFG.foto_url?`<img src="${esc(CFG.foto_url)}" alt="Foto de ${esc(CFG.nombre)}">`:''}
   <div><h1>${esc(CFG.nombre)}</h1><p><b>${esc(CFG.titulo)}</b></p><p>${esc(CFG.bio)}</p>
   <p>${esc(CFG.especialidades)}</p><p>${esc(CFG.contacto)}</p></div>`;
}

/* ===== Asesoría: nivel → materia → fecha/hora → datos → ticket ===== */
function startAsesoria(){ S = {}; view('asesoria'); stepNivel(); }
function stepNivel(){
  $('#flow').innerHTML = `<h2>¿Qué nivel cursas?</h2><div class="grid">${['Secundaria','Bachillerato'].map(n=>`<button class="opt" data-n="${n}">${n}</button>`).join('')}</div>`;
  document.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { S.nivel = b.dataset.n; stepMateria(); });
}
async function stepMateria(){
  const { data = [] } = await sb.from('materias').select('*').eq('nivel',S.nivel).order('nombre');
  $('#flow').innerHTML = `<h2>Materia de ${S.nivel}</h2><div class="grid">${data.map(m=>`<button class="opt" data-m="${esc(m.nombre)}">${esc(m.nombre)}</button>`).join('')||'<p>No hay materias aún.</p>'}</div><button class="back" id="b">← Cambiar nivel</button>`;
  $('#b').onclick = stepNivel;
  document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { S.materia = b.dataset.m; stepDuracion(); });
}
function stepDuracion(){
  $('#flow').innerHTML = `<h2>¿Cuánto durará la clase?</h2><div class="grid"><button class="opt" data-dur="1">1 hora<br><b>${money(PRECIOS[1])}</b></button><button class="opt" data-dur="2">2 horas<br><b>${money(PRECIOS[2])}</b></button></div><button class="back" id="b">← Cambiar materia</button>`;
  $('#b').onclick = stepMateria;
  document.querySelectorAll('[data-dur]').forEach(b => b.onclick = () => { S.dur = +b.dataset.dur; stepFecha(); });
}
function stepFecha(){
  const days = []; for(let i=0,d=new Date();days.length<21;i++,d=new Date(Date.now()+86400000*i)) if(d.getDay()!==0 && i>0) days.push(new Date(d));
  $('#flow').innerHTML = `<h2>Elige fecha y hora</h2><p>Clase de ${S.dur} hora${S.dur>1?'s':''} · ${money(PRECIOS[S.dur])}</p><div class="days">${days.map(d=>`<button class="day" data-d="${iso(d)}">${d.toLocaleDateString('es-MX',{weekday:'short'})}<br><b>${d.getDate()}</b><br>${d.toLocaleDateString('es-MX',{month:'short'})}</button>`).join('')}</div><div id="slots"><p>Selecciona un día.</p></div><button class="back" id="b">← Cambiar duración</button>`;
  $('#b').onclick = stepDuracion;
  document.querySelectorAll('.day').forEach(b => b.onclick = async () => {
    document.querySelectorAll('.day').forEach(x=>x.classList.toggle('sel',x===b));
    S.fecha = b.dataset.d; S.hora = null;
    const { data = [] } = await sb.rpc('horarios_ocupados',{p_fecha:S.fecha});
    const ocu = data.map(r=>r.hora), todo = ocu.includes('ALL');
    // 1 h: solo esa hora. 2 h: esa hora y la siguiente (debe existir y estar libre)
    const sig = h => String(parseInt(h)+1).padStart(2,'0')+':00';
    const bad = h => ocu.includes(h) || (S.dur===2 && (!HORAS.includes(sig(h)) || ocu.includes(sig(h))));
    $('#slots').innerHTML = `<p><span class="tag">Tachado = ocupado</span></p><div class="slots">${HORAS.map(h=>`<button class="slot" data-h="${h}" ${todo||bad(h)?'disabled':''}>${rango(h,S.dur)}</button>`).join('')}</div>`;
    document.querySelectorAll('.slot').forEach(s => s.onclick = () => { S.hora = s.dataset.h; stepDatos(); });
  });
}
function formAlumno(extra=''){
  return `<label>Nombre del alumno</label><input id="f-nom" required>
  <label>WhatsApp / teléfono</label><input id="f-tel" type="tel" inputmode="tel" required>
  <label>Correo (opcional)</label><input id="f-cor" type="email">${extra}${terminosHTML()}
  <p class="err" id="err"></p>`;
}
function leerAlumno(){
  const a = {alumno:$('#f-nom').value.trim(), telefono:$('#f-tel').value.trim(), correo:$('#f-cor').value.trim()||null};
  if(!a.alumno || a.telefono.replace(/\D/g,'').length<10){ $('#err').textContent='Escribe el nombre y un teléfono de 10 dígitos.'; return null; }
  if(!$('#f-terms').checked){ $('#err').textContent='Debes aceptar los términos y condiciones.'; return null; }
  return a;
}
function stepDatos(){
  $('#flow').innerHTML = `<h2>Tus datos</h2><p>${S.nivel} · ${esc(S.materia)} · ${fmtDate(S.fecha)} ${rango(S.hora,S.dur)} · ${S.dur} h · <b>${money(PRECIOS[S.dur])}</b></p>
   ${formAlumno('<label>¿Qué tema necesitas ver?</label><textarea id="f-nota" rows="3"></textarea>')}
   <button id="ok" class="ok">Confirmar solicitud</button> <button class="back" id="b">← Cambiar horario</button>`;
  $('#b').onclick = stepFecha;
  $('#ok').onclick = async () => {
    const a = leerAlumno(); if(!a) return;
    $('#ok').disabled = true;
    try{
      const nota = $('#f-nota').value.trim()||null;
      const codigo = await crearTicket({tipo:'asesoria',nivel:S.nivel,materia:S.materia,fecha:S.fecha,hora:S.hora,duracion:S.dur,precio:PRECIOS[S.dur],nota,...a},'ASE');
      $('#flow').innerHTML = `<h2>¡Solicitud enviada!</h2>` + ticketHTML({codigo,monto:PRECIOS[S.dur],alumno:a.alumno,rows:[['Nivel',S.nivel],['Materia',S.materia],['Fecha',fmtDate(S.fecha)],['Hora',rango(S.hora,S.dur)],['Duración',S.dur+(S.dur>1?' horas':' hora')],['Precio',money(PRECIOS[S.dur])],['Alumno',a.alumno]]},'Adjunto mi comprobante de transferencia para confirmar mi sesión.');
    }catch(e){ $('#err').textContent = e.message; $('#ok').disabled = false; }
  };
}

/* ===== Cursos ===== */
async function loadCursos(){
  view('cursos'); $('#cflow').innerHTML='';
  const { data = [] } = await sb.from('cursos').select('*').eq('activo',true).order('creado_en',{ascending:false});
  $('#cursos').innerHTML = data.map(c=>`<div class="card">
    ${c.imagen_url?`<img class="cimg" src="${esc(c.imagen_url)}" alt="Flyer de ${esc(c.titulo)}" data-img="${esc(c.imagen_url)}">`:''}
    <h3>${esc(c.titulo)}</h3><p>${esc(c.descripcion)}</p><div class="price">${money(c.precio)}</div>
    <p>${c.cupo_disponible} de ${c.cupo_max} lugares disponibles</p>
    <button class="ok" data-c="${c.id}" ${c.cupo_disponible<1?'disabled':''}>${c.cupo_disponible<1?'Cupo lleno':'Inscribirme'}</button></div>`).join('') || '<p>No hay cursos activos por ahora.</p>';
  document.querySelectorAll('[data-img]').forEach(i => i.onclick = () => { $('#modal-img').src = i.dataset.img; $('#modal').hidden = false; });
  document.querySelectorAll('[data-c]').forEach(b => b.onclick = () => stepCurso(data.find(c=>c.id===b.dataset.c)));
}
function stepCurso(c){
  $('#cursos').hidden = true;
  $('#cflow').innerHTML = `<h2>Inscripción: ${esc(c.titulo)}</h2><p>${money(c.precio)}</p>${formAlumno()}<button id="ok" class="ok">Generar ticket</button> <button class="back" id="b">← Cursos</button>`;
  $('#b').onclick = () => { $('#cursos').hidden = false; $('#cflow').innerHTML=''; };
  $('#ok').onclick = async () => {
    const a = leerAlumno(); if(!a) return; $('#ok').disabled = true;
    try{
      const codigo = await crearTicket({tipo:'curso',curso_id:c.id,curso_titulo:c.titulo,...a},'CUR');
      $('#cflow').innerHTML = `<h2>¡Inscripción registrada!</h2>` + ticketHTML({codigo,monto:c.precio,alumno:a.alumno,rows:[['Curso',c.titulo],['Precio',money(c.precio)],['Alumno',a.alumno]]},'Adjunto mi comprobante de transferencia para confirmar mi lugar.');
    }catch(e){ $('#err').textContent = e.message; $('#ok').disabled = false; }
  };
}

/* ===== Admin ===== */
async function loadAdmin(){
  view('admin');
  const { data:{ session } } = await sb.auth.getSession();
  if(!session){
    $('#admin').innerHTML = `<h2>Acceso administrador</h2><label>Correo</label><input id="a-mail" type="email"><label>Contraseña</label><input id="a-pass" type="password"><p class="err" id="err"></p><button id="a-in">Entrar</button>`;
    $('#a-in').onclick = async () => {
      const { error } = await sb.auth.signInWithPassword({email:$('#a-mail').value,password:$('#a-pass').value});
      error ? $('#err').textContent = 'Correo o contraseña incorrectos.' : loadAdmin();
    }; return;
  }
  const tabs = {tickets:tabTickets,bloqueos:tabBloqueos,materias:tabMaterias,cursos:tabCursos,presentacion:tabPres};
  $('#admin').innerHTML = `<div class="tabs">${Object.keys(tabs).map(t=>`<button class="ghost" data-t="${t}">${t[0].toUpperCase()+t.slice(1)}</button>`).join('')}<button class="danger" id="out">Salir</button></div><div id="tab"></div>`;
  $('#out').onclick = async () => { await sb.auth.signOut(); loadAdmin(); };
  document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => {
    document.querySelectorAll('[data-t]').forEach(x=>x.classList.toggle('on',x===b)); tabs[b.dataset.t]();
  });
  tabTickets();
}
const alertErr = e => e && alert('Error: '+e.message);

const pedirLink = (actual='') => { const v = prompt('Pega el enlace de Google Meet de esta sesión:', actual); return v === null ? null : v.trim(); };
const linkOk = v => /^https?:\/\//i.test(v);
async function tabTickets(filtro='Pendiente'){
  let q = sb.from('tickets').select('*').order('creado_en',{ascending:false}); if(filtro) q = q.eq('estado',filtro);
  const { data = [] } = await q;
  $('#tab').innerHTML = `<select id="flt">${['Pendiente','Confirmado','Cancelado',''].map(s=>`<option value="${s}" ${s===filtro?'selected':''}>${s||'Todos'}</option>`).join('')}</select>
  <div class="table-wrap"><table><tr><th>Código</th><th>Detalle</th><th>Alumno</th><th>Estado</th><th></th></tr>${data.map(t=>`<tr><td>${t.codigo}</td>
   <td>${t.tipo==='curso'?esc(t.curso_titulo):`${t.nivel} · ${esc(t.materia)}<br>${t.fecha} ${rango(t.hora,t.duracion)} (${t.duracion} h · ${money(t.precio)})`}</td>
   <td>${esc(t.alumno)}<br><a href="https://wa.me/${t.telefono.replace(/\D/g,'')}" target="_blank">${esc(t.telefono)}</a></td>
   <td>${t.estado}</td><td>${t.estado==='Pendiente'?`<button class="ok" data-ok="${t.id}">Confirmar ticket</button> `:''}${t.estado==='Confirmado'?`<button class="ghost" data-link="${t.id}">${t.enlace_meet?'Editar enlace':'Agregar enlace'}</button> `:''}${t.estado!=='Cancelado'?`<button class="danger" data-no="${t.id}">Cancelar</button>`:''}</td></tr>`).join('')}</table></div>`;
  $('#flt').onchange = e => tabTickets(e.target.value);
  document.querySelectorAll('[data-ok]').forEach(b => b.onclick = async () => {
    const t = data.find(x=>x.id===b.dataset.ok);
    const link = pedirLink(); if(link===null) return;
    if(link ? !linkOk(link) : t.tipo==='asesoria'){ alert('Pega un enlace válido que empiece con https://'); return; }
    if(link){ const {error:e1}=await sb.from('tickets').update({enlace_meet:link}).eq('id',t.id); if(e1){ alertErr(e1); return; } }
    const {error}=await sb.rpc('confirmar_ticket',{p_id:t.id}); alertErr(error); tabTickets(filtro); });
  document.querySelectorAll('[data-link]').forEach(b => b.onclick = async () => {
    const t = data.find(x=>x.id===b.dataset.link);
    const link = pedirLink(t.enlace_meet||''); if(!link) return;
    if(!linkOk(link)){ alert('Pega un enlace válido que empiece con https://'); return; }
    alertErr((await sb.from('tickets').update({enlace_meet:link}).eq('id',t.id)).error); tabTickets(filtro); });
  document.querySelectorAll('[data-no]').forEach(b => b.onclick = async () => { const {error}=await sb.from('tickets').update({estado:'Cancelado'}).eq('id',b.dataset.no); alertErr(error); tabTickets(filtro); });
}
async function tabBloqueos(){
  const { data = [] } = await sb.from('bloqueos_horarios').select('*').gte('fecha',iso(new Date())).order('fecha');
  $('#tab').innerHTML = `<div class="card"><label>Fecha</label><input type="date" id="b-f"><label>Hora</label><select id="b-h"><option value="">Todo el día</option>${HORAS.map(h=>`<option>${h}</option>`).join('')}</select><label>Motivo</label><input id="b-m"><button id="b-add">Bloquear</button></div>
  <table>${data.map(b=>`<tr><td>${b.fecha}</td><td>${b.hora||'Todo el día'}</td><td>${esc(b.motivo)}</td><td><button class="danger" data-d="${b.id}">Quitar</button></td></tr>`).join('')}</table>`;
  $('#b-add').onclick = async () => { if(!$('#b-f').value) return;
    alertErr((await sb.from('bloqueos_horarios').insert({fecha:$('#b-f').value,hora:$('#b-h').value||null,motivo:$('#b-m').value})).error); tabBloqueos(); };
  document.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { await sb.from('bloqueos_horarios').delete().eq('id',b.dataset.d); tabBloqueos(); });
}
async function tabMaterias(){
  const { data = [] } = await sb.from('materias').select('*').order('nivel').order('nombre');
  $('#tab').innerHTML = `<div class="card row"><select id="m-n"><option>Secundaria</option><option>Bachillerato</option></select><input id="m-nom" placeholder="Nombre de la materia"><button id="m-add">Agregar</button></div>
  <table>${data.map(m=>`<tr><td>${m.nivel}</td><td><input value="${esc(m.nombre)}" data-e="${m.id}"></td><td><button class="danger" data-x="${m.id}">Eliminar</button></td></tr>`).join('')}</table>`;
  $('#m-add').onclick = async () => { if(!$('#m-nom').value.trim()) return; alertErr((await sb.from('materias').insert({nivel:$('#m-n').value,nombre:$('#m-nom').value.trim()})).error); tabMaterias(); };
  document.querySelectorAll('[data-e]').forEach(i => i.onchange = async () => alertErr((await sb.from('materias').update({nombre:i.value}).eq('id',i.dataset.e)).error));
  document.querySelectorAll('[data-x]').forEach(b => b.onclick = async () => { if(confirm('¿Eliminar materia?')){ await sb.from('materias').delete().eq('id',b.dataset.x); tabMaterias(); } });
}
async function subir(file, carpeta){
  const path = `${carpeta}/${Date.now()}-${file.name.replace(/[^\w.]/g,'_')}`;
  const { error } = await sb.storage.from('flyers').upload(path,file); if(error) throw error;
  return sb.storage.from('flyers').getPublicUrl(path).data.publicUrl;
}
async function tabCursos(id){
  const { data = [] } = await sb.from('cursos').select('*').order('creado_en',{ascending:false});
  const c = data.find(x=>x.id===id) || {activo:true,cupo_max:10,precio:0};
  $('#tab').innerHTML = `<div class="card"><h3>${c.id?'Editar':'Nuevo'} curso</h3>
   <label>Título</label><input id="c-t" value="${esc(c.titulo)}"><label>Descripción</label><textarea id="c-d">${esc(c.descripcion)}</textarea>
   <div class="row"><div><label>Precio</label><input id="c-p" type="number" value="${c.precio}"></div><div><label>Cupo máximo</label><input id="c-m" type="number" value="${c.cupo_max}"></div></div>
   <label>Flyer (PNG)</label><input id="c-i" type="file" accept="image/png"><label><input type="checkbox" id="c-a" ${c.activo?'checked':''} style="width:auto"> Activo</label>
   <button id="c-s" class="ok">Guardar curso</button> ${c.id?'<button class="ghost" id="c-n">Cancelar edición</button>':''}</div>
  <table>${data.map(x=>`<tr><td>${esc(x.titulo)}</td><td>${x.cupo_disponible}/${x.cupo_max}</td><td>${x.activo?'Activo':'Inactivo'}</td><td><button data-ed="${x.id}">Editar</button> <button class="danger" data-x="${x.id}">Borrar</button></td></tr>`).join('')}</table>`;
  $('#c-s').onclick = async () => { try{
    const f = $('#c-i').files[0], max = +$('#c-m').value;
    const row = {titulo:$('#c-t').value,descripcion:$('#c-d').value,precio:+$('#c-p').value,cupo_max:max,activo:$('#c-a').checked};
    if(f) row.imagen_url = await subir(f,'cursos');
    if(c.id){ row.cupo_disponible = Math.max(0, c.cupo_disponible + (max - c.cupo_max)); alertErr((await sb.from('cursos').update(row).eq('id',c.id)).error); }
    else { row.cupo_disponible = max; alertErr((await sb.from('cursos').insert(row)).error); }
    tabCursos(); }catch(e){ alertErr(e); } };
  if(c.id) $('#c-n').onclick = () => tabCursos();
  document.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => tabCursos(b.dataset.ed));
  document.querySelectorAll('[data-x]').forEach(b => b.onclick = async () => { if(confirm('¿Borrar curso?')){ await sb.from('cursos').delete().eq('id',b.dataset.x); tabCursos(); } });
}
function tabPres(){
  const f = (id,l,v,ta) => `<label>${l}</label>${ta?`<textarea id="${id}" rows="4">${esc(v)}</textarea>`:`<input id="${id}" value="${esc(v)}">`}`;
  $('#tab').innerHTML = `<div class="card">${f('p-n','Nombre',CFG.nombre)}${f('p-t','Título',CFG.titulo)}${f('p-b','Biografía / experiencia',CFG.bio,1)}${f('p-e','Especialidades',CFG.especialidades)}${f('p-c','Contacto',CFG.contacto)}${f('p-w','WhatsApp (con lada, ej. 5215512345678)',CFG.whatsapp)}
  <label>Foto</label><input type="file" id="p-f" accept="image/*"><button id="p-s" class="ok">Guardar presentación</button></div>`;
  $('#p-s').onclick = async () => { try{
    const row = {nombre:$('#p-n').value,titulo:$('#p-t').value,bio:$('#p-b').value,especialidades:$('#p-e').value,contacto:$('#p-c').value,whatsapp:$('#p-w').value};
    const f = $('#p-f').files[0]; if(f) row.foto_url = await subir(f,'perfil');
    alertErr((await sb.from('configuracion').update(row).eq('id',1)).error); await loadConfig(); alert('Guardado'); }catch(e){ alertErr(e); } };
}

/* ===== Inicio ===== */
window.addEventListener('hashchange', () => location.hash==='#admin' ? loadAdmin() : view('home'));
renderInfo();
loadConfig().then(() => location.hash==='#admin' ? loadAdmin() : view('home'));
