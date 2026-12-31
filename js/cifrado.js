"use strict";
// Cada libro tiene una clave independiente. El fragmento del enlace sólo contiene
// esa clave. La clave de cuenta nunca se serializa ni se entrega a Supabase.
function crearCifrado(sb, origin) {
  const utf = new TextEncoder(), decoder = new TextDecoder("utf-8", {fatal:true});
  const rand = n => crypto.getRandomValues(new Uint8Array(n));
  const enc = bytes => btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/, "");
  const dec = s => Uint8Array.from(atob(s.replaceAll("-","+").replaceAll("_","/")), c => c.charCodeAt(0));
  const aes = bytes => crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt","decrypt"]);
  const params = (iv, context) => ({name:"AES-GCM",iv,additionalData:utf.encode("pensamientos/1/"+context)});
  async function seal(key, context, value) {
    const iv = rand(12);
    const data = await crypto.subtle.encrypt(params(iv,context), key, utf.encode(JSON.stringify(value)));
    const buf = new Uint8Array(data);
    let raw = "";
    for (let i=0;i<buf.length;i+=8192) raw += String.fromCharCode(...buf.subarray(i,i+8192));
    return "v1."+enc(iv)+"."+btoa(raw);
  }
  async function open(key, context, box) {
    const [v,iv,data,...rest] = box.split(".");
    if (v!=="v1" || rest.length || dec(iv).length!==12) throw Error("Formato inválido");
    return JSON.parse(decoder.decode(await crypto.subtle.decrypt(params(dec(iv),context),key,dec(data))));
  }
  let master, owner, local;
  const keys = new Map();
  async function unlock(uid, password, vault, session) {
    const salt = vault ? dec(vault.salt) : rand(16);
    const material = await crypto.subtle.importKey("raw",utf.encode(password),"PBKDF2",false,["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"}, material,256);
    try {
      await activate(uid, vault, salt, bits);
      if (session) await cache(uid, session, bits);
    } finally {
      new Uint8Array(bits).fill(0);
    }
  }

  function cache(uid, session, bits) {
    return session.save(uid, key => seal(key, "reload/" + uid, enc(new Uint8Array(bits))));
  }

  async function restore(uid, vault, session) {
    let bits;
    try {
      const ok = await session.resume(uid, async (key, box) => {
        bits = dec(await open(key, "reload/" + uid, box));
        await activate(uid, vault, null, bits);
        return true;
      });
      if (ok) await cache(uid, session, bits);
      return ok;
    } finally {
      bits?.fill(0);
    }
  }

  async function activate(uid, vault, salt, bits) {
    const check = await aes(bits);
    if (vault) {
      if (await open(check,uid,vault.proof)!=="ok") throw Error();
    } else {
      const r = await sb.from("pd_vault").insert({id:uid,salt:enc(salt),proof:await seal(check,uid,"ok")});
      if (r.error) throw r.error;
    }
    keys.clear();
    master = await crypto.subtle.importKey("raw",bits,"HKDF",false,["deriveBits"]);
    owner = uid;
    local = await aes(await derive("device"));
  }
  async function derive(info) {
    return new Uint8Array(await crypto.subtle.deriveBits({name:"HKDF",hash:"SHA-256",
      salt:utf.encode(owner), info:utf.encode(info)},master,256));
  }
  async function book(id, fragment) {
    if (!id) throw Error();
    if (!keys.has(id)) {
      const raw = fragment ? dec(fragment) : await derive("book/"+id);
      if (raw.length!==32) throw Error();
      keys.set(id,await aes(raw));
    }
    return keys.get(id);
  }
  const link = async id => "#k="+enc(await derive("book/"+id));
  const mediaPattern = /^pd1:([a-f0-9-]{36}\/[a-f0-9-]{36}):([A-Za-z0-9_-]{43}):([A-Za-z0-9_-]{16})$/;
  function objectPath(ref) {
    const path=mediaPattern.exec(ref)?.[1];
    if (!owner || !path?.startsWith(owner+"/")) throw Error("Adjunto ajeno o inválido");
    return path;
  }
  const legacy = origin+"/storage/v1/object/public/diary/";
  const valid = u => typeof u==="string" && (mediaPattern.test(u)||u.startsWith(legacy));
  async function upload(blob) {
    const path = owner+"/"+crypto.randomUUID(), raw = rand(32), iv = rand(12);
    const data = await crypto.subtle.encrypt(params(iv,path),await aes(raw),await blob.arrayBuffer());
    const r = await sb.storage.from("pd-media").upload(path,data,{contentType:"application/octet-stream"});
    if (r.error) throw r.error;
    return "pd1:"+path+":"+enc(raw)+":"+enc(iv);
  }
  async function download(ref,type) {
    const [,path,k,iv] = mediaPattern.exec(ref);
    const url = sb.storage.from("pd-media").getPublicUrl(path).data.publicUrl;
    const res = await fetch(url,{referrerPolicy:"no-referrer"});
    if (!res.ok) throw Error();
    const data = await crypto.subtle.decrypt(params(dec(iv),path),await aes(dec(k)),await res.arrayBuffer());
    return new Blob([data],{type});
  }
  const converted = new Map();
  async function convert(ref, voice=false) {
    if (!ref || mediaPattern.test(ref)) return ref;
    if (converted.has(ref)) return converted.get(ref);
    let blob;
    if (voice) {
      if (!/^[a-f0-9-]+\/[a-f0-9-]+\.wav$/i.test(ref)) throw Error();
      const r = await sb.storage.from("diary-voice").download(ref);
      if (r.error) throw r.error;
      blob = r.data;
    } else {
      if (!valid(ref)) throw Error();
      const path=ref.slice(legacy.length);
      if (!path.startsWith(owner+"/") || path.includes("..")) throw Error();
      const r = await sb.storage.from("diary").download(path);
      if (r.error) throw r.error;
      blob = r.data;
    }
    const result = await upload(blob);
    const copy = await download(result,blob.type);
    if (copy.size!==blob.size) throw Error();
    converted.set(ref,result);
    return result;
  }
  async function photo(p) {
    if (p?.u) p.u = await convert(p.u);
    return p;
  }
  // Los campos independientes permiten guardar el texto sin pisar otros cambios.
  async function transform(table, input, writing, id, bid) {
    const r = structuredClone(input), entry = table==="entries";
    if (writing) r.pd_version = crypto.randomUUID();
    if (!r.id && !id && writing) r.id = crypto.randomUUID();
    const rid = r.id || id, b = entry ? r.book_id || bid : rid;
    if (!rid || !b) throw Error();
    const key = await book(b);
    const field = (name,val) => (writing?seal:open)(key,rid+"/"+name,val);
    for (const name of entry?["ti","st","t","img"]:["title","author"]) {
      if (r[name]==null) continue;
      if (writing && name==="img") {
        r.img=await convert(r.img);
        r.pd_image=r.img?objectPath(r.img):null;
      }
      r[name] = await field(name,r[name]);
    }
    if (writing && entry && "img" in r && !r.img) r.pd_image=null;
    // Las columnas privadas sólo contienen rutas aleatorias, nunca claves ni URLs.
    if (writing && !entry && "bg" in r) {
      await photo(r.bg);
      r.pd_files=r.bg?.u ? [objectPath(r.bg.u)] : [];
    }
    if (r.bg!=null) r.bg = writing ? {box:await field("bg",r.bg)} : await field("bg",r.bg.box);
    for (const day of Object.keys(r.endings||{})) r.endings[day]=await field("end/"+day,r.endings[day]);
    if (r.cfg!=null) {
      if (writing) {
        const {pin,capsule,...cfg} = r.cfg;
        await photo(cfg.bg);
        if (cfg.voice?.path) cfg.voice.path=await convert(cfg.voice.path,true);
        r.pd_files=[cfg.bg?.u,cfg.voice?.path].filter(Boolean).map(objectPath);
        r.cfg={box:await field("cfg",cfg),pin:await seal(local,rid+"/private",{pin,capsule})};
      } else {
        const cfg=await field("cfg",r.cfg.box);
        if (local && r.cfg.pin) Object.assign(cfg,await open(local,rid+"/private",r.cfg.pin));
        r.cfg=cfg;
      }
    }
    if (r.photos) {
      // pd_move mueve la caja intacta dentro del mismo libro y reinicia x e y.
      if (writing) {
        await Promise.all(r.photos.map(photo));
        r.pd_photos=r.photos.map(p=>objectPath(p.u));
      }
      r.photos = await Promise.all(r.photos.map(async p=>{
        if (writing) return {box:await seal(key,b+"/photo",p)};
        const decoded = await open(key,b+"/photo",p.box);
        return p.x===5 && p.y===5 ? {...decoded,x:5,y:5} : decoded;
      }));
    }
    if (!writing) {
      delete r.pd_version;
      delete r.pd_files;
      delete r.pd_photos;
      delete r.pd_image;
    }
    return r;
  }
  async function shared(r) {
    for (const b of r.data||[]) {
      Object.assign(b,await transform("books",b,false));
      b.pages=await Promise.all(b.pages.map(p=>transform("entries",p,false,null,b.id)));
    }
    return r;
  }
  // Sólo se envían a PostgREST filas ya cifradas. Las proyecciones de id/fecha
  // de los guardados optimistas no contienen contenido que descifrar.
  function from(table) {
    const calls=[];
    const chain={};
    for (const name of ["insert","update","delete","select","eq","order","range","single"]) {
      chain[name]=(...args)=>{calls.push([name,args]);return chain;};
    }
    async function run() {
      try {
        if (!master) throw Error();
        const filter = k => calls.find(([op,a])=>op==="eq"&&a[0]===k)?.[1][1];
        let query=sb.from(table);
        for (let [name,args] of calls) {
          if (name==="insert"||name==="update") {
            const wrap = row=>transform(table,row,true,filter("id"),filter("book_id"));
            args=[Array.isArray(args[0])?await Promise.all(args[0].map(wrap)):await wrap(args[0])];
          }
          query=query[name](...args);
        }
        const result=await query;
        const read = row => row && ("t" in row || "title" in row) ?
          transform(table,row,false,null,filter("book_id")) : row;
        if (result.data) result.data=Array.isArray(result.data)?await Promise.all(result.data.map(read)):await read(result.data);
        return result;
      } catch {
        return {error:{message:"No se pudo verificar el contenido cifrado."}};
      }
    }
    chain.then=(resolve,reject)=>run().then(resolve,reject);
    return chain;
  }
  async function note(bid,eid,value,write) {
    return (write?seal:open)(await book(bid),eid+"/note",value);
  }
  async function migrate(status) {
    let count=0;
    for (const table of ["books","entries","margin_notes"]) {
      for (;;) {
        let q=sb.from(table).select(table==="margin_notes"?"id,body,entry_id,entries!inner(book_id)":"*")
          .is("pd_version",null).order("id").limit(30);
        const {data,error}=await q;
        if (error) throw error;
        if (!data.length) break;
        for (const row of data) {
          status(++count,table,row.id);
          let result;
          if (table==="margin_notes") {
            result=await sb.rpc("pd_seal_note",{nid:row.id,encrypted:await note(row.entries.book_id,row.entry_id,row.body,true)});
          } else {
            const fields=table==="books"?["title","author","bg","endings"]:["ti","st","t","img","photos","cfg"];
            const patch=Object.fromEntries(fields.map(f=>[f,row[f]]));
            const box=await transform(table,patch,true,row.id,row.book_id);
            await transform(table,box,false,row.id,row.book_id);
            if (table==="books") box.shared=false;
            result=await sb.from(table).update(box).eq("id",row.id).is("pd_version",null).select("id").single();
          }
          if (result.error) throw result.error;
        }
      }
    }
  }
  async function emptyPage(bid) {
    const row = await transform("entries",{t:"",cfg:{},book_id:bid},true);
    return {target_id:row.id,blank:row.t,settings:row.cfg};
  }
  // Storage es quien elimina los bytes. La reserva en SQL impide volver a
  // enlazar un objeto entre la comprobación de referencias y la eliminación.
  async function sweep(protectedPaths, preview=false, allowed=null) {
    const {data,error}=await sb.rpc("pd_unused_media");
    if (error || !Array.isArray(data)) throw Error("No se pudo consultar Storage");
    const held=protectedPaths();
    const paths=data.filter(path=>typeof path==="string" && path.startsWith(owner+"/")
      && (!allowed || allowed.has(path)) && /^[a-f0-9-]{36}$/.test(path.slice(owner.length+1)) && !held.has(path));
    if (preview) return paths;
    let removed=0;
    for (const path of paths) {
      if (protectedPaths().has(path)) continue;
      const claim=await sb.rpc("pd_claim_media",{target:path});
      if (claim.error) throw Error("No se pudo reservar el adjunto");
      if (claim.data!==true) continue;
      const result=await sb.storage.from("pd-media").remove([path]);
      if (result.error || !result.data?.some(item=>item.name===path)) continue;
      for (const [source,ref] of converted) if (objectPath(ref)===path) converted.delete(source);
      removed++;
    }
    return {removed,pending:paths.length-removed};
  }
  return {unlock,restore,book,link,from,shared,upload,download,valid,note,migrate,emptyPage,convert,sweep,
    saveLocal:(k,v)=>seal(local,"draft/"+k,v),readLocal:(k,v)=>open(local,"draft/"+k,v)};
}
