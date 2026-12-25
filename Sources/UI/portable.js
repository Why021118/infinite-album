// Android/Windows keep the same request protocol as the Apple hosts.
// Originals and previews live in separate stores to limit memory while browsing.
const portableBridge=(()=>{
 const dbReady=new Promise((resolve,reject)=>{
   const req=indexedDB.open('PhotoLocal',1)
   req.onupgradeneeded=()=>{for(const key of ['assets','sources','edits','ui','exports'])req.result.createObjectStore(key)}
   req.onblocked=()=>reject(Error('busy'))
   req.onerror=()=>reject(req.error)
   req.onsuccess=()=>resolve(req.result)
 })
 async function read(store,key){
   const db=await dbReady
   return new Promise((resolve,reject)=>{
     const table=db.transaction(store).objectStore(store)
     const req=key===undefined?table.getAll():table.get(key)
     req.onsuccess=()=>resolve(req.result)
     req.onerror=()=>reject(req.error)
   })
 }
 async function writeAll(rows){
   const db=await dbReady
   return new Promise((resolve,reject)=>{
     const tx=db.transaction([...new Set(rows.map(row=>row[0]))],'readwrite')
     tx.oncomplete=()=>resolve(true)
     tx.onabort=()=>reject(tx.error||Error('storage'))
     for(const [table,key,data] of rows)tx.objectStore(table).put(data,key)
   })
 }
 const memory=new WebAssembly.Memory({initial:1})
 const module=new WebAssembly.Module(Uint8Array.from(atob(metricBytes),s=>s.charCodeAt(0)))
 const {measure}=new WebAssembly.Instance(module,{env:{__linear_memory:memory,
   __stack_pointer:new WebAssembly.Global({value:'i32',mutable:true},65536),
   __indirect_function_table:new WebAssembly.Table({element:'anyfunc',initial:0})}}).exports
 function metrics(frame,box){
   const {data,width:w,height:h}=frame
   if(!w||!h||w>1600||h>1600)throw Error('size')
   const src=65536,out=src+2560000*8+8*20000
   if(memory.buffer.byteLength<out+160) memory.grow(Math.ceil((out+160-memory.buffer.byteLength)/65536))
   new Uint8Array(memory.buffer,src,data.length).set(data)
   measure(out,src,w,h,...(box||[0,0,1,1]))
   const v=new Float64Array(memory.buffer,out,13)
   const [mean,black,white,vivid,clip,spread,separation,detail,axis,edge,noise,edgeFraction,regionMean]=v
   const [p10,p50,p95,...tiles]=new Int32Array(memory.buffer,out+104,7)
   return {mean,black,white,vivid,clip,spread,separation,detail,axis,edge,noise,regionMean,p10,p50,p95,tiles,width:w,height:h}
 }
 async function imageFrom(url){
   const image=new Image()
   image.src=url
   await image.decode()
   const w=image.naturalWidth,h=image.naturalHeight
   if(!w||!h||w>32000||h>32000||w*h>80000000)throw Error('size')
   return image
 }
 function resized(image,edge){
   const c=document.createElement('canvas')
   const ratio=Math.min(1,edge/Math.max(image.naturalWidth,image.naturalHeight))
   c.width=Math.max(1,Math.round(image.naturalWidth*ratio))
   c.height=Math.max(1,Math.round(image.naturalHeight*ratio))
   const ctx=c.getContext('2d',{willReadFrequently:true})
   ctx.fillStyle='#808080'
   ctx.fillRect(0,0,c.width,c.height)
   ctx.drawImage(image,0,0,c.width,c.height)
   return c
 }
 const bundled=new Map(sampleInfo.map((row,i)=>[row.sha256,i]))
 async function source(id){
   if(bundled.has(id))return 'data:image/jpeg;base64,'+sampleData[bundled.get(id)]
   const blob=await read('sources',id)
   if(!blob)throw Error('missing')
   return new Promise((resolve,reject)=>{
     const reader=new FileReader()
     reader.onerror=()=>reject(reader.error)
     reader.onload=()=>resolve(reader.result)
     reader.readAsDataURL(blob)
   })
 }
 async function asset(id,file,url,bytes,format,sample=false){
   const image=await imageFrom(url)
   const c=resized(image,480)
   const thumb=c.toDataURL('image/jpeg',.84)
   c.width=c.height=0
   return {id,file,thumb,sample,created:sample?0:Date.now(),
     metadata:{width:image.naturalWidth,height:image.naturalHeight,bytes,format}}
 }
 async function ingest(value,file){
   const raw=Uint8Array.from(atob(value),v=>v.charCodeAt(0))
   const format=raw[0]===255&&raw[1]===216?'jpeg':raw[0]===137&&raw[1]===80?'png':
    String.fromCharCode(...raw.slice(8,12))==='WEBP'?'webp':String.fromCharCode(...raw.slice(4,8))==='ftyp'?'heic':''
   if(!format||raw.length>160000000)throw Error('format')
   const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),n=>n.toString(16).padStart(2,'0')).join('')
   const prior=await read('assets',id)
   if(prior)return {asset:JSON.stringify(prior),fresh:false}
   const space=await navigator.storage?.estimate?.().catch(()=>null)
   if(space&&space.quota-space.usage<raw.length)throw Error('storage')
   const blob=new Blob([raw],{type:'image/'+format})
   const url=URL.createObjectURL(blob)
   try{
     const row=await asset(id,file,url,blob.size,format)
     await writeAll([['assets',id,row],['sources',id,blob]])
     return {asset:JSON.stringify(row),fresh:true}
   }finally{URL.revokeObjectURL(url)}
 }
 async function catalog(){
   const rows=await read('assets')
   const byID=new Map(rows.map(r=>[r.id,r]))
   const assets=rows.filter(r=>!r.sample).sort((a,b)=>b.created-a.created)
   for(const [id,i] of bundled){
     let row=byID.get(id)
     if(!row){
       row=await asset(id,sampleInfo[i].title+'.jpg',await source(id),atob(sampleData[i]).length,'jpeg',true)
       await writeAll([['assets',id,row]])
     }
     assets.push(row)
   }
   return {trash:Object.entries(await read('ui','trash')||{}),backup:await read('ui','backupTime')||'',assets:JSON.stringify(assets),edits:Object.fromEntries(await read('edits')),
     preferences:await read('ui','state')||'{}',exports:await read('exports','log')||[]}
 }
 async function report(url,box,ref){
   const c=resized(await imageFrom(url),1600)
   const frame=c.getContext('2d').getImageData(0,0,c.width,c.height)
   c.width=c.height=0
   const m=metrics(frame,box)
   const {sky,forest}=lookSignals(frame)
   const scene=ref?.scene||(m.p50<58?'夜景':inspectFrame(frame).lines?'建筑':sky+forest>.25?'风光':'待确认')
   return {...m,box,scene,confidence:0,label:'',faceCount:0,subject:box?'手选主体':'全图'}
 }
 let fileResult=null
 window.photoSaveDone=(value)=>{const fn=fileResult;fileResult=null;fn?.(value)}
 async function saveCopy(name,url,group=false){
   if(window.photoHost)return window.photoHost.save(name,url,group)
   if(window.AndroidFiles){
     if(fileResult)throw Error('busy')
     const data=url.slice(url.indexOf(',')+1)
     if(!AndroidFiles.hasSpace(Math.ceil(data.length*.75)))throw Error('storage')
     AndroidFiles.begin()
     for(let i=0;i<data.length;i+=262144)if(!AndroidFiles.append(data.slice(i,i+262144)))throw Error('write')
     return new Promise((resolve,reject)=>{
       fileResult=v=>v===null?reject(Error('write')):resolve(v?name:false)
       if(group)AndroidFiles.batchFile(name,url.startsWith('data:image/png'))
     else AndroidFiles.finish(name,url.startsWith('data:image/png'))
     })
   }
   const a=document.createElement('a')
   a.href=url;a.download=name;a.click()
   return name
 }
 // One transaction covers visibility, edits, stored blobs and history.
 async function organize(command,ids,value){
   const db=await dbReady
   if(!['trash','restore','purge','backup','recover'].includes(command))throw Error('command')
   return new Promise((resolve,reject)=>{
     const tx=db.transaction(['assets','ui','edits','sources','exports'],'readwrite')
     tx.onabort=()=>reject(tx.error||Error('invalid selection'))
     tx.oncomplete=()=>resolve(0)
     const store=name=>tx.objectStore(name)
     const ui=store('ui'),edits=store('edits')
     if(command==='backup'){
       const all=store('assets').getAllKeys()
       edits.getAll().onsuccess=e=>{
         const values=Object.fromEntries(e.target.result)
         ui.put(all.result.map(id=>[id,values[id]||'{}']),'checkpoint')
         ui.put(Date.now(),'backupTime')
       }
       return
     }
     if(command==='recover'){
       ui.get('checkpoint').onsuccess=e=>{
         for(const pair of e.target.result||[])edits.put(pair,pair[0])
       }
       return
     }
     const selected=new Set(ids)
     if(!ids.length||selected.size!==ids.length){tx.abort();return}
     const assets=store('assets').getAllKeys()
     ui.get('trash').onsuccess=e=>{
       const trash=e.target.result||{},known=new Set(assets.result)
       for(const id of ids){
         if(!known.has(id)||bundled.has(id)||!!trash[id]===(command==='trash')){tx.abort();return}
         if(command==='trash')trash[id]=Date.now()
         else delete trash[id]
         if(command==='purge')for(const name of ['assets','sources','edits'])store(name).delete(id)
       }
       ui.put(trash,'trash')
       if(command==='purge'){
         ui.put(value,'state')
         for(const [name,key] of [['exports','log'],['ui','checkpoint']]){
           store(name).get(key).onsuccess=ev=>{
             store(name).put((ev.target.result||[]).filter(row=>!selected.has(row[0])),key)
           }
         }
       }
     }
   })
 }
 async function postMessage({op,id,value,file,name,data,thumb,command,ids,box=null}){
   switch(op){
    case 'organize':return organize(command,ids,value)
    case 'catalog':return catalog()
    case 'edit':return writeAll([['edits',id,[id,value]]])
    case 'prefs':return writeAll([['ui','state',value]])
    case 'original':return source(id)
    case 'subjects':return 'null'
    case 'drop':return ingest(value,file)
    case 'measure':return JSON.stringify(await report(await source(id),box))
    case 'review':{
     const raw=await report(await source(id),box)
     return {before:JSON.stringify(raw),after:JSON.stringify(await report(data,box,raw))}
    }
    case 'batchStart':
     if(window.photoHost)return window.photoHost.folder(true)
     if(!window.AndroidFiles||fileResult)throw Error('folder')
     return new Promise((resolve,reject)=>{
       fileResult=v=>v===null?reject(Error('folder')):resolve(v)
       AndroidFiles.startFolder()
     })
    case 'batchEnd':
     if(window.photoHost)return window.photoHost.folder(false)
     window.AndroidFiles?.endFolder()
     return true
    case 'batchSave':
    case 'save':{
     const saved=await saveCopy(name,data,op==='batchSave')
     if(saved){
      try {
       const past=await read('exports','log')||[]
       await writeAll([['exports','log',[[id,saved,Date.now(),thumb],...past.slice(0,99)]]])
      } catch(error) {
       if(op==='batchSave')return {name:saved,logged:false}
       throw error
      }
      if(op==='batchSave')return {name:saved,logged:true}
     }
     return saved
    }
    default:throw Error('unknown operation')
   }
 }
 return {postMessage,metrics}
})()
