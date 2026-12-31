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
  let audio;
  function tono(bien) {
    try {
      audio ||= new AudioContext();
      audio.resume().catch(()=>{});
      (bien ? [523,784] : [330,247]).forEach((hz,i)=>{
        const o=audio.createOscillator(), g=audio.createGain(), t=audio.currentTime+i*.095;
        o.frequency.value=hz;
        g.gain.setValueAtTime(0,t);
        g.gain.linearRampToValueAtTime(.085,t+.012);
        g.gain.exponentialRampToValueAtTime(.0001,t+.26);
        o.connect(g).connect(audio.destination);
        o.start(t);
        o.stop(t+.27);
      });
    } catch {}
  }

  window.abrirVocabulario = async uid => {
    if (document.querySelector(".voc[open]")) return;
    const d=document.createElement("dialog");
    d.className="voc";
    d.setAttribute("aria-label","Vocabulario");
    d.innerHTML=`<header><button data-back>← Biblioteca</button>
      <div><button data-focus aria-pressed="false">Concentración</button>
      <button data-sound></button></div></header>
      <main><div class="vheading"><h1>Vocabulario</h1>
      <label>Dificultad <select disabled><option value="0">Mixta</option>
      <option value="1">1 · Inicial</option><option value="2">2 · Fácil</option>
      <option value="3">3 · Media</option><option value="4">4 · Avanzada</option>
      <option value="5">5 · Experta</option></select></label></div>
      <div class="vgrid"><section><div class="vcard">
      <div class="vfront"><small></small><h2 tabindex="-1">Preparando las tarjetas…</h2><div class="voptions"></div></div>
      <div class="vback" inert><strong role="status"></strong><h2></h2><small></small>
      <p></p><blockquote></blockquote><button data-next>Continuar →</button></div></div>
      <footer>1–4 para responder · Enter para continuar · Esc para salir</footer></section>
      <aside><small>Puntuación personal</small><div class="vscore"></div>
      <svg viewBox="0 0 250 65" role="img" aria-label="Evolución de puntuación"></svg>
      <div class="vstats"></div><small>Últimas respuestas</small><div class="vrecent"></div>
      <footer>Progreso local en este navegador</footer></aside></div>
      <p role="alert"></p></main>`;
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
      $('[data-sound]').textContent="Sonido "+(s.sonido?"✓":"×");
      $('[data-sound]').setAttribute("aria-pressed",s.sonido);
    };
    sonido();
    $('[data-sound]').onclick=()=>{s.sonido=!s.sonido; sonido(); guardar();};
    $('[data-focus]').onclick=e=>e.currentTarget.setAttribute("aria-pressed",d.classList.toggle("vsolo"));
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
    const sesion=Date.now();
    let q,respondida=false;
    const nivel=$("select"), card=$(".vcard");
    nivel.value=s.nivel;
    nivel.disabled=false;
    nivel.onchange=()=>{s.nivel=+nivel.value; guardar(); siguiente();};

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
      if(s.sonido) tono(bien);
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
      $("strong").className=bien?"vok":"verr";
      $("strong").textContent=(bien?"✓ Correcto":"× Incorrecto")+" · "+(cambio>0?"+":"")+cambio+" pts";
      $(".vback h2").textContent=q.respuesta_correcta;
      $(".vback small").textContent=bien?frase:"Elegiste «"+texto+"». "+frase;
      $(".vback p").textContent=q.descripcion+" "+q.explicacion;
      $("blockquote").textContent=q.ejemplo;
      card.classList.add("vgiro");
      $('[data-next]').focus({preventScroll:true});
      panel();
    }
    $('[data-next]').onclick=siguiente;
    d.onkeydown=e=>{
      if(e.ctrlKey||e.metaKey||e.altKey||e.target===nivel) return;
      if(/^[1-4]$/.test(e.key)&&!respondida){
        e.preventDefault();
        if(!e.repeat) $(".voptions").children[+e.key-1].click();
      } else if(e.key==="Enter"&&respondida&&!e.target.closest("header")){
        e.preventDefault();
        if(!e.repeat) siguiente();
      }
    };
    siguiente();
  };
})();


