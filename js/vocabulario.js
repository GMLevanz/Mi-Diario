(() => {
  const frases = [
    "Esta vez no.|Una oportunidad para aprender.|Observa la diferencia.|Volveremos a encontrarnos con esta palabra.|Detente un momento en la explicación.|Equivocarse también enseña.|Una palabra por descubrir.|Hay un matiz que se te escapó.|La próxima vez será más familiar.|Todavía queda por aprender.|Presta atención al ejemplo.|Compara las dos palabras.|Dale otra oportunidad más adelante.|El aprendizaje requiere paciencia.|Recuerda esta diferencia.|No era esa.|Una pequeña pausa para entender.|Esta merece un repaso.|Intenta identificar qué te confundió.|Ahora conoces la respuesta.|Queda pendiente.|Familiarízate con esta palabra.|Un tropiezo en el camino.|Sigue explorando.|Aprender también es corregirse.",
    "¡Exacto!|Bien razonado.|Una palabra más en tu repertorio.|Elección acertada.|Tu vocabulario sigue creciendo.|¡Eso es!|Cada palabra cuenta.|Precisión lingüística.|Vas por buen camino.|Un pequeño avance más.|Bien identificado.|¡Impecable!|Tu intuición acertó.|Una duda menos.|Así se construye el conocimiento.|Excelente elección.|Sigue afinando tu criterio.|Otra pieza en su lugar.|¡En el blanco!|Poco a poco, palabra a palabra.|Tu esfuerzo suma.|Una nueva conquista lingüística.|¡Muy bien!|Lo tienes.|El lenguaje se expande."
  ].map(s => s.split("|"));

  function mezclar(lista) {
    const a = lista.slice();
    for (let i=a.length-1; i>0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [a[i],a[j]] = [a[j],a[i]];
    }
    return a;
  }
  function mensaje(bolsa, bien) {
    if (!bolsa.cola?.length) {
      const a = mezclar(frases[+bien]);
      if (a[0] === bolsa.ultimo) [a[0],a[1]] = [a[1],a[0]];
      bolsa.cola = a;
    }
    return bolsa.ultimo = bolsa.cola.shift();
  }
  let ctx;
function sound(ok){
 ctx ||= new AudioContext();ctx.resume().catch(()=>{});
 const start=ctx.currentTime;
 function ping(t,f,len,g,type,end=f){
  let a=ctx.createOscillator(),v=ctx.createGain();
  a.type=type;a.frequency.setValueAtTime(f,t);a.frequency.exponentialRampToValueAtTime(end,t+len*.65);
  v.gain.setValueAtTime(0,t);v.gain.linearRampToValueAtTime(g,t+.006);v.gain.exponentialRampToValueAtTime(.0001,t+len);
  a.connect(v).connect(ctx.destination);a.start(t);a.stop(t+len+.01)
 }
 if(ok){
  [523,784,1047,1319].forEach((f,i)=>{
   let t=start+[0,.077,.145,.255][i];
   ping(t,f,.37+i*.09,.095,'sine');ping(t,f*2.01,.14,.024,'sine');ping(t,f/2,.105,.04,'triangle')
  })
 }else{
  ping(start,415,.185,.115,'triangle',315);ping(start,831,.11,.036,'sine',665);
  ping(start+.14,266,.33,.13,'sine',185);ping(start+.155,383,.19,.043,'triangle',300);
  ping(start+.29,293,.26,.065,'sine',294)
 }
 const buf=ctx.createBuffer(1,Math.round(ctx.sampleRate*.16),ctx.sampleRate),data=buf.getChannelData(0);
 for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/data.length)**2;
 const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),v=ctx.createGain();
 src.buffer=buf;filter.type='bandpass';filter.frequency.value=ok?4600:1250;v.gain.value=ok?.023:.08;
 src.connect(filter).connect(v).connect(ctx.destination);src.start(start+.04)
}
  window.abrirVocabulario = async uid => {
    if (document.querySelector(".voc[open]")) return;
    const d=document.createElement("dialog");
    d.className="voc";
    d.setAttribute("aria-label","Vocabulario");
    d.innerHTML=`<header><h1>Palabras</h1><small>ES</small>
      <i class="vcount"></i><button data-settings aria-expanded="false" aria-label="Ajustes y progreso" title="Ajustes y progreso">⋯</button>
      <button data-back aria-label="Cerrar">×</button></header>
      <section class="vsettings" hidden>
      <label>Dificultad <select disabled><option value="0">Mixta</option>
      <option value="1">1 · Inicial</option><option value="2">2 · Fácil</option>
      <option value="3">3 · Media</option><option value="4">4 · Avanzada</option>
      <option value="5">5 · Experta</option></select></label>
      <button data-sound></button><button data-focus aria-pressed="false">Concentración</button>
      <aside><small>Puntuación personal</small><div class="vscore"></div>
      <svg viewBox="0 0 250 65" role="img" aria-label="Evolución de puntuación"></svg>
      <div class="vstats"></div><small>Últimas respuestas</small><div class="vrecent"></div>
      <footer>Progreso local en este navegador</footer></aside>
      <button data-return>Volver a las palabras</button></section>
      <main><div class="vcard">
      <div class="vfront"><small></small><h2 tabindex="-1">Preparando las tarjetas…</h2><div class="voptions"></div></div>
      <div class="vback" inert><em></em><h2></h2><p></p>
      <div class="vchoice">Tu elección · <b></b></div><div class="vmeaning"></div>
      <div class="vexplain"></div><blockquote></blockquote></div></div>
      <footer class="vaction"><i aria-live="polite"></i>
      <button data-level disabled>Dificultad</button><button data-next hidden>Siguiente palabra</button></footer>
      </main><section class="vsummary" hidden>
      <div><em>Fin de la ronda</em><h2 tabindex="-1"></h2><p></p><div class="vlist"></div></div>
      <footer class="vaction"><button data-review>Ver progreso</button><button data-restart>Otra ronda</button></footer></section>
      <p role="alert"></p>`;
    const $=s=>d.querySelector(s);
    const key="pd_vocab_1:"+uid;
    let s={nivel:0,sonido:true,bolsas:[{},{}],puntos:1200,record:1200,n:0,ok:0,racha:0,
      palabras:{},recientes:[],serie:[1200]};
    const aviso=()=> $('[role=alert]').textContent="No se pudo guardar el progreso en este navegador.";
    try { Object.assign(s,JSON.parse(localStorage.getItem(key))); } catch { aviso(); }
    function guardar(){
      try {localStorage.setItem(key,JSON.stringify(s));} catch {aviso();}
    }
    const sonido=()=>{
      $('[data-sound]').textContent="Sonido "+(s.sonido?"activado":"desactivado");
      $('[data-sound]').setAttribute("aria-pressed",s.sonido);
    };
    sonido();
    $('[data-sound]').onclick=()=>{s.sonido=!s.sonido; sonido(); guardar();};
    let resumen=false;
    const ajustes=visible=>{
      $(".vsettings").hidden=!visible;
      $("main").hidden=visible||resumen;
      $(".vsummary").hidden=visible||!resumen;
      $("[data-settings]").setAttribute("aria-expanded",visible);
      d.scrollTop=0;
      if(visible) $("select").focus();
      else $("[data-settings]").focus();
    };
    $("[data-settings]").onclick=()=>ajustes($(".vsettings").hidden);
    $("[data-return]").onclick=()=>ajustes(false);
    $("[data-level]").onclick=$("[data-review]").onclick=()=>ajustes(true);
    function concentracion(){
      d.classList.toggle("vsolo",!!s.foco);
      $("[data-focus]").setAttribute("aria-pressed",!!s.foco);
      $("[data-focus]").textContent="Concentración "+(s.foco?"activada":"desactivada");
    }
    concentracion();
    $("[data-focus]").onclick=()=>{s.foco=!s.foco;concentracion();guardar()};
    $('[data-back]').onclick=()=>d.close();
    d.onclose=()=>{observer.disconnect(); d.remove();};
    const observer=new MutationObserver(()=>{if(!document.querySelector("#root .lib")) d.close();});
    observer.observe(document.getElementById("root"),{childList:true});
    document.body.append(d);
    d.showModal();
    let banco;
    try {
      const res=await fetch("assets/trivia_palabras.json");
      if(!res.ok) throw Error();
      banco=(await res.json()).trivia;
      if(!banco?.length) throw Error();
    } catch {
      $("h2").textContent="No se cargaron las palabras. Comprueba la conexión y vuelve a abrir Vocabulario desde la web.";
      return;
    }
    if(!d.open) return;
    const diccionario=new Map(banco.map(w=>[w.respuesta_correcta.toLocaleLowerCase("es"),w.descripcion]));
    const sesion=Date.now();
    let ronda=[],inicio=s.puntos;
    $("[data-level]").disabled=false;
    let q,respondida=false;
    const nivel=$("select"), card=$(".vcard");
    nivel.value=s.nivel;
    nivel.disabled=false;
    nivel.onchange=()=>{s.nivel=+nivel.value; guardar(); if(!respondida && !resumen) siguiente(); ajustes(false);};

    function panel(){
      const estados=Object.values(s.palabras);
      $(".vscore").textContent=s.puntos;
      const min=Math.min(...s.serie), rango=Math.max(1,Math.max(...s.serie)-min);
      const puntos=s.serie.map((x,i)=>[i*248/Math.max(1,s.serie.length-1)+1,60-54*(x-min)/rango]).join(" ");
      $("svg").innerHTML=`<polyline points="${puntos}" stroke="currentColor" stroke-width="2" fill="none"/>`;
      const datos=[
        ["Récord",s.record],["Racha",s.racha],["Aciertos",s.n?Math.round(100*s.ok/s.n)+" %":"—"],
        ["Vistas",estados.length+" / "+banco.length],["En repaso",estados.filter(x=>x.fallo).length],
        ["Dominadas",estados.filter(x=>x.aciertos>=5).length]];
      $(".vstats").innerHTML=datos.map(([k,v])=>`<div>${k}<b>${v}</b></div>`).join("");
      $(".vrecent").replaceChildren(...s.recientes.map(r=>{
        const b=document.createElement("span");
        b.className=r.bien?"vok":"verr";
        b.textContent=r.bien?"✓":"×";
        b.title=r.palabra;
        return b;
      }));
    }
    function siguiente(){
      const grupo=banco.filter(x=>(!s.nivel||s.nivel===x.dificultad)&&x.id!==q?.id);
      const estado=x=>s.palabras[x.id];
      const vencidas=grupo.filter(x=>estado(x)?.vence<=s.n);
      const nuevas=grupo.filter(x=>!estado(x));
      const prioridad=x=>estado(x).vence-(estado(x).fallo?1000:0);
      q=vencidas.sort((a,b)=>prioridad(a)-prioridad(b))[0] ||
        nuevas[Math.floor(Math.random()*nuevas.length)] ||
        grupo.sort((a,b)=>estado(a).vence-estado(b).vence)[0];
      respondida=false;
      d.scrollTop=0;
      $(".vcount").textContent=(ronda.length+1)+" / 5";
      $(".vaction i").textContent="Elige una palabra";
      $("[data-level]").hidden=false;
      $("[data-level]").textContent="Dificultad · "+nivel.selectedOptions[0].textContent;
      $("[data-next]").hidden=true;
      card.className="vcard";
      $(".vfront").inert=false;
      $(".vback").inert=true;
      $(".vfront small").textContent=(estado(q)?"Repaso":"Nueva palabra")+" · Nivel "+q.dificultad;
      $(".vfront h2").textContent=q.descripcion;
      $(".voptions").replaceChildren(...mezclar(q.opciones).map((texto,i)=>{
        const b=document.createElement("button"), num=document.createElement("span");
        num.textContent=i+1;
        b.append(num,texto);
        b.onclick=()=>responder(texto);
        return b;
      }));
      $(".vfront h2").focus({preventScroll:true});
      panel();
    }
    function responder(texto){
      if(respondida) return;
      respondida=true;
      const bien=texto===q.respuesta_correcta;
      if(s.sonido) { try {sound(bien);} catch {} }
      ronda.push({palabra:q.respuesta_correcta,bien});
      const x=s.palabras[q.id] ||= {aciertos:0};
      s.n++;
      s.ok+=+bien;
      s.racha=bien?s.racha+1:0;
      x.fallo=!bien;
      if(!bien){ x.aciertos=0; x.sesion=null; }
      else if(x.sesion!==sesion){ x.aciertos++; x.sesion=sesion; }
      x.vence=s.n+(bien?[0,20,60,120,180,400][Math.min(5,x.aciertos)]:5);
      const estimacion=1/(1+10**((1200+(q.dificultad-3)*160-s.puntos)/400));
      const cambio=Math.round(24*(+bien-estimacion));
      s.puntos+=cambio;
      s.record=Math.max(s.record,s.puntos);
      s.serie=[...s.serie.slice(-39),s.puntos];
      s.recientes=[...s.recientes.slice(-9),{bien,palabra:q.respuesta_correcta}];
      const frase=mensaje(s.bolsas[+bien],bien);
      guardar();
      $(".vfront").inert=true;
      $(".vback").inert=false;
      $(".vback em").textContent=frase;
      $(".vback em").className=bien?"vok":"verr";
      $(".vback h2").textContent=q.respuesta_correcta.toLocaleLowerCase("es");
      $(".vback p").textContent=q.descripcion;
      $(".vchoice").hidden=bien;
      $(".vchoice b").textContent=texto.toLocaleLowerCase("es");
      const significado=!bien&&diccionario.get(texto.toLocaleLowerCase("es"));
      $(".vmeaning").textContent=significado||"";
      $(".vexplain").textContent=q.explicacion;
      $("blockquote").textContent=q.ejemplo;
      card.classList.add("vgiro");
      $(".vaction i").textContent=bien?"Correcto · +"+cambio+" pts":"Volveremos a practicarla";
      $("[data-level]").hidden=true;
      const next=$("[data-next]");
      next.hidden=false;
      next.textContent=ronda.length===5?"Ver resultados":"Siguiente palabra";
      next.focus({preventScroll:true});
      d.scrollTop=0;
      panel();
    }

    function avanzar(){
      if(!respondida||resumen)return;
      if(ronda.length<5)return siguiente();
      resumen=true;
      $("main").hidden=true;
      $(".vsummary").hidden=false;
      const buenos=ronda.filter(r=>r.bien).length;
      $(".vsummary h2").textContent=buenos+" de 5 aciertos";
      $(".vsummary p").textContent=s.puntos+" puntos · "+(s.puntos>=inicio?"+":"")+(s.puntos-inicio)+" en esta ronda";
      $(".vlist").replaceChildren(...ronda.map(r=>{
        const fila=document.createElement("div");
        fila.className=r.bien?"vok":"verr";
        fila.textContent=(r.bien?"✓ ":"× ")+r.palabra;
        return fila;
      }));
      d.scrollTop=0;
      $("[data-restart]").focus({preventScroll:true});
    }
    $("[data-next]").onclick=avanzar;
    $("[data-restart]").onclick=()=>{
      resumen=false;
      ronda=[];
      inicio=s.puntos;
      $(".vsummary").hidden=true;
      $("main").hidden=false;
      siguiente();
    };
    d.onkeydown=e=>{
      if(e.ctrlKey||e.metaKey||e.altKey||!$(".vsettings").hidden||resumen)return;
      if(/^[1-4]$/.test(e.key)&&!respondida){
        e.preventDefault();
        if(!e.repeat) $(".voptions").children[+e.key-1].click();
      }else if(e.key==="Enter"&&respondida&&!e.target.closest("header")){
        e.preventDefault();
        if(!e.repeat) avanzar();
      }
    };
    siguiente();
  };
})();
