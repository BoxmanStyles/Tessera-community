import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import workerCode from "virga-pdf-worker-text";
import catalog from "./stirling-tools.json";
import {MAX_FILE, MAX_PAGES, pageIndices, asBase64, fromBase64, safeName, stem, isPdf, performLocal} from "./core.js";

const host=window.virga;
const spanish=String(host?.locale||navigator.language||"es").toLowerCase().startsWith("es");
const T=(es,en)=>spanish?es:en;
const $=id=>document.getElementById(id);
document.documentElement.lang=spanish?"es":"en";
const names={
 subtitle:T("Edita, organiza y convierte documentos PDF","Edit, organize and convert PDF documents"),
 "local-tag":T("Local por defecto","Local by default"),
 "add-label":T("＋ Añadir archivos","＋ Add files"),
 "library-title":T("Archivos de trabajo","Working files"),
 "outputs-title":T("Resultados","Outputs"),
 "preview-title":T("Vista previa","Preview"),
 "empty-title":T("Tu documento aparecerá aquí","Your document appears here"),
 "empty-hint":T("Añade un PDF o una imagen para comenzar.","Add a PDF or image to begin."),
 "local-tab":T("Edición local","Local editing"),
 "tools-title":T("Herramientas esenciales","Essential tools"),
 "tools-hint":T("Los archivos no salen de este módulo durante la edición local. Los originales se conservan.","Files stay inside this module during local editing. Originals are preserved."),
 "op-label":T("Operación","Operation"),
 "local-run":T("Procesar documento","Process document"),
 "stirling-title":T("Herramientas avanzadas","Advanced tools"),
 "stirling-hint":T("Conecta con tu instalación local de Stirling PDF. Iníciala por separado, sin inicio de sesión, en el puerto indicado. El catálogo depende de la versión y configuración del servidor. Solo se envían los archivos seleccionados a esa instancia.","Connect to your local Stirling PDF instance. Start it separately, with login disabled, on the specified port. Availability depends on its version and configuration. Only selected files are sent to that instance."),
 "port-label":T("Puerto local","Local port"),
 "search-label":T("Buscar herramienta","Search tool"),
 "stirling-op-label":T("Operación del servidor","Server operation"),
 "stirling-run":T("Procesar con Stirling","Process with Stirling"),
};
for(const [id,value] of Object.entries(names))$(id).textContent=value;
$("search").placeholder=T("Ej. comprimir, OCR, Word","E.g. compress, OCR, Word");
$("prev").ariaLabel=T("Página anterior","Previous page");$("next").ariaLabel=T("Página siguiente","Next page");
const localOps=[
 ["merge",T("Unir varios PDF","Merge PDFs")],["extract",T("Extraer páginas","Extract pages")],
 ["split",T("Dividir en un PDF por página","Split into one PDF per page")],["reorder",T("Reordenar / duplicar páginas","Reorder / duplicate pages")],
 ["delete",T("Eliminar páginas","Delete pages")],["rotate",T("Rotar páginas","Rotate pages")],
 ["blank",T("Insertar páginas en blanco","Insert blank pages")],["text",T("Añadir texto","Add text")],
 ["watermark",T("Añadir marca de agua","Add watermark")],["number",T("Numerar páginas","Number pages")],
 ["metadata",T("Editar metadatos","Edit metadata")],["images",T("Convertir imágenes a PDF","Images to PDF")],
 ["png",T("Convertir páginas a PNG","Convert pages to PNG")],["extract-text",T("Extraer texto","Extract text")],
];
const option=(value,label)=>{const o=document.createElement("option");o.value=value;o.textContent=label;return o};
$("operation").replaceChildren(...localOps.map(([v,l])=>option(v,l)));

let files=[], outputs=[], active=null, pageNumber=1, previewDocument=null, previewSource=null, previewEpoch=0, renderTask=null, busy=false;
const maxTotal=128*1024*1024;
const sizeText=bytes=>bytes<1024?bytes+" B":bytes<1048576?(bytes/1024).toFixed(1)+" KB":(bytes/1048576).toFixed(1)+" MB";
const status=(msg,error=false)=>{$("status").textContent=String(msg||"");$("status").classList.toggle("error",error)};
function makeBtn(label,onClick,title=label){const b=document.createElement("button");b.type="button";b.className="btn";b.textContent=label;b.title=title;b.setAttribute("aria-label",title);b.addEventListener("click",onClick);return b}
function makeId(){return Math.random().toString(36).slice(2)+Date.now().toString(36)}
function updateControls(){for(const id of ["local-run","stirling-run","files","operation","stirling-operation","port","search"])$(id).disabled=busy;}
function fileEntry(f,i,list,output=false){
 const entry=document.createElement("div");entry.className="entry"+(active===f?" active":"");
 const title=document.createElement("button");title.className="entry-name";title.textContent=f.name;title.type="button";title.addEventListener("click",()=>select(f));
 const meta=document.createElement("div");meta.className="entry-meta";meta.textContent=sizeText(f.bytes.length);
 const actions=document.createElement("div");actions.className="entry-actions";
 if(output){
  actions.append(makeBtn(T("Guardar","Save"),()=>void saveFile(f)),makeBtn(T("Editar","Edit"),()=>{if(files.includes(f))return select(f);if(totalBytes(files)+f.bytes.length>maxTotal){status(T("Límite total de memoria alcanzado.","Total memory limit reached."),true);return}files.push({...f,id:makeId()});select(files.at(-1));refreshLists();}));
 }else{
  const swap=dir=>{const j=i+dir;if(j<0||j>=list.length||busy)return;[list[i],list[j]]=[list[j],list[i]];refreshLists()};
  const up=makeBtn("↑",()=>swap(-1),T("Subir archivo","Move file up"));up.disabled=i===0||busy;
  const down=makeBtn("↓",()=>swap(1),T("Bajar archivo","Move file down"));down.disabled=i===list.length-1||busy;
  actions.append(up,down);
 }
 const remove=makeBtn("×",()=>{if(busy)return;list.splice(i,1);if(active===f)select(files[0]||outputs[0]||null);refreshLists()},T("Quitar archivo","Remove file"));
 remove.disabled=busy;actions.append(remove);entry.append(title,meta,actions);return entry;
}
const totalBytes=list=>list.reduce((n,f)=>n+f.bytes.length,0);
function refreshLists(){
 $("file-count").textContent=String(files.length);
 for(const [id,list,out] of [["file-list",files,false],["output-list",outputs,true]]){
  const children=list.map((f,i)=>fileEntry(f,i,list,out));
  if(!children.length){const p=document.createElement("p");p.className="empty-list";p.textContent=T("Sin archivos","No files");children.push(p)}
  $(id).replaceChildren(...children);
 }
}
async function addFiles(incoming){
 let total=totalBytes(files);const collected=[];
 for(const f of incoming){if(f.size>MAX_FILE||total+f.size>maxTotal||files.length+collected.length>=100){status(T("Se omitieron archivos por el límite de 64 MB por archivo, 128 MB en total o 100 archivos.","Files skipped due to 64 MB per file, 128 MB total or 100 file limit."),true);break;}let bytes=new Uint8Array(await f.arrayBuffer());if(bytes.length===0)continue;collected.push({id:makeId(),name: safeName(f.name),mime:f.type||(/\.pdf$/i.test(f.name)?"application/pdf":"application/octet-stream"),bytes});total+=bytes.length;}
 files.push(...collected);if(collected.length)select(collected[0]);refreshLists();
}
$("files").addEventListener("change",e=>{const selected=[...e.target.files];e.target.value="";void addFiles(selected).catch(err=>status(err.message,true));});
async function saveFile(file){
 if(!host?.call){status(T("La exportación requiere el host de Virga.","Export requires the Virga host."),true);return;}
 try{await host.call("export",{name:safeName(file.name),mime:file.mime,data:asBase64(file.bytes)});status(T("Exportación solicitada.","Export requested."));}catch(e){status(String(e?.message||e),true);}
}

// PDF.js and its worker are part of this independent package; no network fetch.
const workerUrl=URL.createObjectURL(new Blob([workerCode],{type:"text/javascript"}));
pdfjs.GlobalWorkerOptions.workerSrc=workerUrl;
function openRender(file){return pdfjs.getDocument({data:file.bytes.slice(),isEvalSupported:false,disableFontFace:true,useSystemFonts:true,disableAutoFetch:true,disableRange:true,disableStream:true,useWasm:false,stopAtErrors:false,maxImageSize:25000000}).promise;}
let imageURL=null;
async function select(file){active=file;pageNumber=1;refreshLists();await preview();}
async function preview(){
 const id=++previewEpoch, file=active;
 if(renderTask){try{renderTask.cancel()}catch{}renderTask=null;}
 $("preview-name").textContent=file?.name||"";
 $("preview-canvas").hidden=true;$("preview-image").hidden=true;$("preview-error").hidden=true;$("page-nav").hidden=true;$("preview-empty").hidden=!!file;
 if(imageURL){URL.revokeObjectURL(imageURL);imageURL=null;}
 if(!file){if(previewDocument){void previewDocument.destroy();previewDocument=null;previewSource=null;}return}
 try{
  if(isPdf(file)){
   if(previewSource!==file){const old=previewDocument;previewDocument=null;previewSource=null;if(old)await old.destroy();if(id!==previewEpoch)return;const doc=await openRender(file);if(id!==previewEpoch){await doc.destroy();return;}previewDocument=doc;previewSource=file;}
   if(!previewDocument||id!==previewEpoch)return;
   pageNumber=Math.max(1,Math.min(pageNumber,previewDocument.numPages));
   $("page-nav").hidden=false;$("page-count").textContent=pageNumber+" / "+previewDocument.numPages;
   $("prev").disabled=pageNumber<=1;$("next").disabled=pageNumber>=previewDocument.numPages;
   const p=await previewDocument.getPage(pageNumber);if(id!==previewEpoch)return;
   const size=p.getViewport({scale:1});const maxWidth=Math.max(180,$("preview-area").clientWidth-32);
   const scale=Math.min(Math.sqrt(25000000/(size.width*size.height)),8192/Math.max(size.width,size.height),Math.min(2,maxWidth/size.width)*Math.min(window.devicePixelRatio||1,2));
   const viewport=p.getViewport({scale});const canvas=$("preview-canvas");
   canvas.width=Math.max(1,Math.floor(viewport.width));canvas.height=Math.max(1,Math.floor(viewport.height));
   renderTask=p.render({canvasContext:canvas.getContext("2d"),viewport});await renderTask.promise;if(id!==previewEpoch)return;canvas.hidden=false;
  }else if(/^image\/(jpeg|png|webp|gif|bmp)$/i.test(file.mime)){
   imageURL=URL.createObjectURL(new Blob([file.bytes],{type:file.mime}));$("preview-image").src=imageURL;$("preview-image").alt=file.name;$("preview-image").hidden=false;
  }else{throw new Error(T("Este formato se puede exportar, pero no previsualizar.","This format can be exported, but not previewed."));}
 }catch(e){if(id===previewEpoch&&e?.name!=="RenderingCancelledException"){$("preview-error").textContent=T("Vista previa no disponible. ","Preview unavailable. ")+String(e?.message||e);$("preview-error").hidden=false;}}
}
$("prev").addEventListener("click",()=>{pageNumber--;void preview()});$("next").addEventListener("click",()=>{pageNumber++;void preview()});
window.addEventListener("pagehide",()=>{if(imageURL)URL.revokeObjectURL(imageURL);URL.revokeObjectURL(workerUrl);if(previewDocument)void previewDocument.destroy()},{once:true});
function field(parent,name,label,type="text",value="",attrs={}){
 const box=document.createElement("div"),lab=document.createElement("label");lab.textContent=label;
 const input=document.createElement(type==="textarea"?"textarea":type==="select"?"select":"input");
 input.name=name;input.id=parent.id+"-"+name;lab.htmlFor=input.id;if(type!=="textarea"&&type!=="select")input.type=type;
 for(const [k,v] of Object.entries(attrs)){if(k==="options"){input.append(...v.map(item=>option(String(item),String(item))));}else if(k==="hint"){continue;}else input[k]=v;}
 if(type==="checkbox")input.checked=value===true||value==="true";else if(type!=="file")input.value=String(value??"");
 if(type==="checkbox"){lab.className="check-row";lab.prepend(input);box.append(lab);}else box.append(lab,input);
 if(attrs.hint){const p=document.createElement("p");p.className="field-hint";p.textContent=attrs.hint;box.append(p)}
 parent.append(box);return input;
}
function renderLocalFields(){
 const el=$("local-fields"),op=$("operation").value;el.replaceChildren();
 if(!["merge","images","blank","metadata"].includes(op))field(el,"pages",T("Páginas (1-3, 5 o todas con *)","Pages (1-3, 5 or all with *)"),"text",op==="reorder"?"":"*",{placeholder:op==="reorder"?"3,1,2":"*"});
 if(op==="rotate")field(el,"angle",T("Grados","Degrees"),"select","90",{options:["90","180","270","-90"]});
 if(op==="blank"){field(el,"after",T("Insertar después de página (0 = inicio; vacío = final)","Insert after page (0 = start; blank = end)"),"number","",{min:0,max:500});field(el,"copies",T("Cantidad","Count"),"number",1,{min:1,max:100});}
 if(op==="text"||op==="watermark")field(el,"text",T("Texto","Text"),"text","",{maxLength:500});
 if(["text","watermark","number"].includes(op)){field(el,"size",T("Tamaño de letra","Font size"),"number",op==="watermark"?44:16,{min:8,max:100});field(el,"color",T("Color","Color"),"color","#333333");}
 if(op==="text"){field(el,"x",T("Posición horizontal (%)","Horizontal position (%)"),"number",10,{min:0,max:100});field(el,"y",T("Posición desde arriba (%)","Position from top (%)"),"number",10,{min:0,max:100});}
 if(op==="watermark"){field(el,"angle",T("Ángulo","Angle"),"number",35,{min:-180,max:180});field(el,"opacity",T("Opacidad","Opacity"),"number",0.25,{min:0.05,max:1,step:0.05});}
 if(op==="number")field(el,"start",T("Número inicial","Starting number"),"number",1,{min:1,max:100000});
 if(op==="metadata"){field(el,"title",T("Título","Title"));field(el,"author",T("Autor","Author"));field(el,"subject",T("Tema","Subject"));}
 if(op==="png")field(el,"dpi","DPI","number",144,{min:72,max:300});
 if(op==="merge"||op==="images"){const p=document.createElement("p");p.className="field-hint";p.textContent=T("Usará los archivos de trabajo en el orden de la lista.","Uses working files in the order shown.");el.append(p);}
}
const values=parent=>Object.fromEntries([...parent.querySelectorAll("input,select,textarea")].filter(e=>e.type!=="file").map(e=>[e.name,e.type==="checkbox"?String(e.checked):e.value]));
$("operation").addEventListener("change",renderLocalFields);renderLocalFields();
function activePdf(){const f=active&&isPdf(active)?active:files.find(isPdf);if(!f)throw new Error(T("Primero añade o selecciona un PDF.","Add or select a PDF first."));return f;}
async function renderOutput(op,file,args){
 const doc=await openRender(file),results=[];
 try{
  const indexes=pageIndices(args.pages,doc.numPages);
  if(op==="png"&&indexes.length>60)throw new Error(T("Exporta hasta 60 páginas a la vez.","Export up to 60 pages at a time."));
  let text="";
  for(const i of indexes){
   const page=await doc.getPage(i+1);
   if(op==="extract-text"){let content=await page.getTextContent();text+=T("Página ","Page ")+(i+1)+"\n"+content.items.map(x=>x.str+(x.hasEOL?"\n":" ")).join("")+"\n\n";if(text.length>8_000_000)throw new Error("Text result too large.");}
   else{const dpi=Math.min(300,Math.max(72,Number(args.dpi)||144));const v=page.getViewport({scale:dpi/72});const factor=Math.min(1,Math.sqrt(25000000/(v.width*v.height)),8192/Math.max(v.width,v.height));const view=page.getViewport({scale:dpi/72*factor});const canvas=document.createElement("canvas");canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);await page.render({canvasContext:canvas.getContext("2d"),viewport:view}).promise;const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));if(!blob)throw new Error("Render did not produce an image.");results.push({name:stem(file.name)+"-"+(i+1)+".png",mime:"image/png",bytes:new Uint8Array(await blob.arrayBuffer())});canvas.width=1;canvas.height=1;if(totalBytes(results)>maxTotal)throw new Error("Image export too large.");}
   page.cleanup();
  }
  if(op==="extract-text")results.push({name:stem(file.name)+".txt",mime:"text/plain",bytes:new TextEncoder().encode(text)});
  return results;
 }finally{await doc.destroy();}
}
async function run(action,args={}){
 if(busy)throw new Error(T("Ya hay una operación en marcha.","An operation is already running."));
 busy=true;updateControls();refreshLists();status(T("Procesando…","Processing…"));
 try{
  const result=action==="png"||action==="extract-text"?await renderOutput(action,activePdf(),args):await performLocal(action,["merge","images"].includes(action)?files:[activePdf()],args);
  if(totalBytes(result)>maxTotal||result.some(f=>f.bytes.length>MAX_FILE))throw new Error("Result exceeds module memory limits.");
  outputs=result.map(f=>({...f,id:makeId()}));refreshLists();if(outputs.length)void select(outputs[0]);status(T("Listo. Guarda los resultados que necesites.","Done. Save the results you need."));
  return {files:outputs.map(f=>({name:f.name,mime:f.mime,bytes:f.bytes.length})),count:outputs.length};
 }catch(e){status(String(e?.message||e),true);throw e}finally{busy=false;updateControls();refreshLists();}
}
$("local-run").addEventListener("click",()=>void run($("operation").value,values($("local-fields"))).catch(()=>{}));
const esNames={"compress-pdf":"Comprimir PDF","ocr-pdf":"OCR / reconocer texto","repair":"Reparar PDF","pdf-to-single-page":"PDF en una sola página","split-pages":"Dividir páginas","merge-pdfs":"Unir PDF","rotate-pdf":"Rotar PDF","remove-pages":"Eliminar páginas","rearrange-pages":"Reordenar páginas","sanitize-pdf":"Sanear PDF","auto-redact":"Redactar texto","redact":"Redacción manual","add-password":"Proteger con contraseña","remove-password":"Quitar contraseña conocida","add-watermark":"Marca de agua","add-stamp":"Sello","add-page-numbers":"Numerar páginas","add-image":"Añadir imagen","extract-images":"Extraer imágenes","extract-attachments":"Extraer adjuntos","extract-single-attachment":"Extraer un adjunto","list-attachments":"Listar adjuntos","add-attachments":"Añadir adjuntos","delete-attachment":"Eliminar adjunto","rename-attachment":"Renombrar adjunto","update-metadata":"Editar metadatos","remove-blanks":"Eliminar páginas en blanco","flatten":"Aplanar formularios PDF","decompress-pdf":"Descomprimir PDF","auto-rename":"Renombrar PDF","auto-rotate-pdf":"Rotar automáticamente","auto-split-pdf":"Dividir automáticamente","overlay-pdfs":"Superponer PDF","crop":"Recortar PDF","scale-pages":"Cambiar escala","multi-page-layout":"Varias páginas en una hoja","booklet-imposition":"Imposición de folleto","split-by-size-or-count":"Dividir por tamaño o cantidad","split-pdf-by-chapters":"Dividir por capítulos","split-pdf-by-sections":"Dividir por secciones","split-for-poster-print":"Dividir para póster","scanner-effect":"Efecto escáner","get-info-on-pdf":"Información PDF","replace-invert-pdf":"Invertir colores","remove-image-pdf":"Eliminar imágenes","create-portfolio":"Crear portafolio","flatten-portfolio":"Aplanar portafolio","extract-bookmarks":"Extraer marcadores","edit-table-of-contents":"Editar índice","add-comments":"Añadir comentarios","extract-image-scans":"Extraer imágenes de escaneo","validate-compliance":"Validar conformidad","remove-cert-sign":"Quitar firmas","accessibility-report":"Reporte de accesibilidad"};
const titleCase=s=>s.replace(/[-_]/g," ").replace(/(^|\s)[a-z]/g,c=>c.toUpperCase());
function catalogName(tool){const path=tool.endpoint.split("/");if(path[3]==="convert"&&path.length===6)return spanish?path[4].toUpperCase()+" → "+path[5].toUpperCase():path[4].toUpperCase()+" to "+path[5].toUpperCase();const id=path.at(-1);return spanish&&esNames[id]?esNames[id]:titleCase(id);}
function catalogFilter(){const q=$("search").value.trim().toLowerCase();const items=catalog.filter(t=>!q||(catalogName(t)+" "+t.endpoint).toLowerCase().includes(q));const current=$("stirling-operation").value;$("stirling-operation").replaceChildren(...items.map(t=>option(t.endpoint,catalogName(t))));if(items.some(t=>t.endpoint===current))$("stirling-operation").value=current;renderAdvancedFields()}
function renderAdvancedFields(){
 const el=$("stirling-fields"),tool=catalog.find(t=>t.endpoint===$("stirling-operation").value);el.replaceChildren();if(!tool)return;
 for(const f of tool.fields){
  const label=titleCase(f.name.replace(/([a-z])([A-Z])/g,"$1 $2"))+(f.required?" *":"");
  if(f.type==="file"){field(el,f.name,label,"file","",{multiple:!!f.multiple,hint:/^(fileInput|files|file)$/.test(f.name)?T("Si lo dejas vacío, se usará el documento seleccionado o los archivos de trabajo.","If empty, uses the selected document or working files."):""});continue}
  if(f.enum?.length){const options=f.required?f.enum:["",...f.enum];field(el,f.name,label,"select",f.default??(f.required?f.enum[0]:""),{options});continue}
  if(f.type==="boolean"){field(el,f.name,label,"checkbox",f.default??false);continue}
  const value=f.default??(typeof f.example==="object"?JSON.stringify(f.example):f.example)??"";
  const type=["number","integer"].includes(f.type)?"number":/password/i.test(f.name)?"password":"text";
  field(el,f.name,label,type,value,{required:!!f.required,...(typeof f.minimum==="number"?{min:f.minimum}:{}),...(typeof f.maximum==="number"?{max:f.maximum}:{}),...(f.type==="number"?{step:"any"}:{}),hint:f.type==="array"?T("Separa los valores con comas.","Separate values with commas."):undefined});
 }
}
$("search").addEventListener("input",catalogFilter);$("stirling-operation").addEventListener("change",renderAdvancedFields);catalogFilter();

async function runStirling(endpoint,params=null){
 if(busy)throw new Error("Busy.");
 if(!host?.call)throw new Error(T("Conexión de Virga no disponible.","Virga connection unavailable."));
 const tool=catalog.find(t=>t.endpoint===endpoint);if(!tool)throw new Error("This endpoint is not in the allowed PDF catalog.");
 const port=Number(params?.port??$("port").value);if(!Number.isInteger(port)||port<1||port>65535)throw new Error("Invalid local port.");
 busy=true;updateControls();refreshLists();status(T("Procesando con Stirling local…","Processing with local Stirling…"));
 try{
  const fields={}, attachments=[];
  for(const f of tool.fields){
   const input=$("stirling-fields-"+f.name);
   if(f.type==="file"){
    const given=params?.files?.filter(x=>x.field===f.name)||[];
    if(given.length){for(const x of given){const bytes=fromBase64(x.data);attachments.push({field:f.name,name:safeName(x.name),mime:x.mime||"application/octet-stream",data:asBase64(bytes)})}continue}
    const selected=params?[]:[...(input?.files||[])];
    if(selected.length){for(const x of selected){if(x.size>MAX_FILE)throw new Error("Input too large.");attachments.push({field:f.name,name:safeName(x.name),mime:x.type||"application/octet-stream",data:asBase64(new Uint8Array(await x.arrayBuffer()))})}}
    else if(/^(fileInput|files|file)$/.test(f.name)){
      const selection=f.multiple?files:[active||files[0]].filter(Boolean);for(const x of selection){attachments.push({field:f.name,name:x.name,mime:x.mime,data:asBase64(x.bytes)});}
    }
    if(f.required&&!attachments.some(x=>x.field===f.name))throw new Error(T("Falta el archivo ","Missing input file ")+f.name);
   }else{
    const v=params?.fields?.[f.name]??(params?(f.default??""):input?.type==="checkbox"?String(input.checked):input?.value);
    if(v!==undefined&&v!==""&&v!==null)fields[f.name]=String(v);
    else if(f.required)throw new Error(T("Completa ","Complete ")+f.name);
   }
  }
  if(!attachments.length||attachments.length>100||attachments.reduce((n,f)=>n+f.data.length,0)>Math.ceil(maxTotal*4/3))throw new Error("Input file count/size limit.");
  const response=await host.call("pdf.request",{endpoint,port,fields,files:attachments});
  const bytes=fromBase64(response?.data);
  if(!bytes.length)throw new Error("Empty result.");
  outputs=[{id:makeId(),name:safeName(response.name||"result.pdf"),mime:response.mime||"application/octet-stream",bytes}];refreshLists();void select(outputs[0]);status(T("Resultado recibido de Stirling.","Result received from Stirling."));
  return {files:outputs.map(f=>({name:f.name,mime:f.mime,bytes:f.bytes.length}))};
 }catch(e){status(String(e?.message||e),true);throw e}finally{busy=false;updateControls();refreshLists();}
}
$("stirling-run").addEventListener("click",()=>void runStirling($("stirling-operation").value).catch(e=>status(e.message,true)));
for(const tab of ["local","stirling"]){$(tab+"-tab").addEventListener("click",()=>{for(const t of ["local","stirling"]){$(t+"-pane").hidden=t!==tab;$(t+"-tab").setAttribute("aria-selected",String(t===tab));}});}
refreshLists();

// The host decides whether MCP jobs are authorized. This module exposes only
// operations on explicitly selected files, never arbitrary filesystem paths.
if(host?.onJob)host.onJob(async (action,args={})=>{
 if(typeof action==="object"&&action){args=action.args||action.input||{};action=action.action||action.name||action.operation}
 const name=String(action||"").replace(/^pdf[.:]/,"");
 if(name==="list")return {files:files.map(f=>({name:f.name,mime:f.mime,bytes:f.bytes.length})),outputs:outputs.map(f=>({name:f.name,mime:f.mime,bytes:f.bytes.length})),local:localOps.map(x=>x[0]),stirling:catalog.map(t=>({endpoint:t.endpoint,fields:t.fields}))};
 if(name==="stirling")return runStirling(String(args.endpoint||""),args);
 if(!localOps.some(x=>x[0]===name))throw new Error("Unknown PDF action.");
 return run(name,args);
});
