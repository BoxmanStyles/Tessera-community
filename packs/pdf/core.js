/** Local PDF operations, independent of the DOM and Virga's host. */
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

export const MAX_FILE = 64 * 1024 * 1024;
export const MAX_PAGES = 500;

export function pageIndices(expression, count, allowDuplicates = false) {
  if (!Number.isSafeInteger(count) || count < 1 || count > MAX_PAGES) throw new Error("Unsupported page count (1–500).");
  const raw = String(expression ?? "").trim();
  if (!raw || raw === "*" || raw.toLowerCase() === "all") return Array.from({length:count},(_,i)=>i);
  const result = [];
  for (const part of raw.split(",")) {
    const m = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(part);
    if (!m) throw new Error("Use comma-separated page numbers or ranges (1-3, 5).");
    const first=Number(m[1]),last=Number(m[2]??m[1]);
    if (first<1||first>count||last<1||last>count) throw new Error("Page number outside the document.");
    const step=first<=last?1:-1;
    for(let n=first;;n+=step){result.push(n-1);if(result.length>MAX_PAGES)throw new Error("Too many requested pages.");if(n===last)break;}
  }
  return allowDuplicates?result:[...new Set(result)];
}
export function asBase64(bytes) {
  let binary="";
  for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
  return btoa(binary);
}
export function fromBase64(text) {
  if(typeof text!=="string"||text.length>Math.ceil(MAX_FILE*4/3)+8)throw new Error("Invalid or oversized file.");
  return Uint8Array.from(atob(text),c=>c.charCodeAt(0));
}
export function safeName(value){return String(value||"document").replace(/[\\/:*?"<>|\x00-\x1f]/g,"_").slice(0,120);}
export const stem=name=>safeName(name).replace(/\.[^.]+$/,"");
export function isPdf(file){return file.mime==="application/pdf"||/\.pdf$/i.test(file.name);}
export function isImage(file){return /\.(png|jpe?g)$/i.test(file.name)||/^image\/(png|jpeg)$/.test(file.mime);}
export async function loadPdf(file) {
  if(!file||!isPdf(file))throw new Error("Select a PDF document.");
  if(file.bytes.length>MAX_FILE)throw new Error("File is larger than 64 MB.");
  const doc=await PDFDocument.load(file.bytes);
  if(doc.getPageCount()>MAX_PAGES)throw new Error("PDF has more than 500 pages.");
  return doc;
}
async function output(doc,name){const bytes=await doc.save();if(bytes.length>MAX_FILE)throw new Error("Result is larger than 64 MB.");return {name:safeName(name),mime:"application/pdf",bytes};}
function num(value,min,max,fallback){const n=value==null||value===""?fallback:Number(value);if(!Number.isFinite(n)||n<min||n>max)throw new Error("Numeric option out of range.");return n;}
function ink(value){const hex=/^#([0-9a-f]{6})$/i.exec(String(value||"#333333"));if(!hex)throw new Error("Invalid color.");return rgb(...[0,2,4].map(i=>parseInt(hex[1].slice(i,i+2),16)/255));}
function fitPage(page,font,text,size){return Math.min(size, Math.max(5,(page.getWidth()-24)*size/Math.max(1,font.widthOfTextAtSize(text,size))));}
export async function performLocal(action, files, args={}) {
  const source=files[0], pdfs=files.filter(isPdf);
  if(action==="merge"){
    if(!pdfs.length)throw new Error("Select at least one PDF.");
    const result=await PDFDocument.create();let total=0;
    for(const file of pdfs){const doc=await loadPdf(file);total+=doc.getPageCount();if(total>MAX_PAGES)throw new Error("Maximum 500 output pages.");for(const page of await result.copyPages(doc,doc.getPageIndices()))result.addPage(page);}
    return [await output(result,"merged.pdf")];
  }
  if(action==="images"){
    const result=await PDFDocument.create();const images=files.filter(isImage);if(!images.length)throw new Error("Choose JPEG or PNG images.");
    if(images.length>100)throw new Error("Maximum 100 images.");
    for(const file of images){const pic=file.mime==="image/png"||/\.png$/i.test(file.name)?await result.embedPng(file.bytes):await result.embedJpg(file.bytes);const factor=Math.min(1,1600/Math.max(pic.width,pic.height));const page=result.addPage([pic.width*factor,pic.height*factor]);page.drawImage(pic,{x:0,y:0,width:page.getWidth(),height:page.getHeight()});}
    return [await output(result,"images.pdf")];
  }
  const doc=await loadPdf(source), count=doc.getPageCount(), pages=pageIndices(args.pages,count,action==="reorder");
  const label=stem(source.name);
  if(action==="extract"||action==="reorder"||action==="split"){
    const groups=action==="split"?pages.map(i=>[i]):[pages];const result=[];let totalBytes=0;
    for(const group of groups){const out=await PDFDocument.create();for(const page of await out.copyPages(doc,group))out.addPage(page);const file=await output(out,label+(action==="split"?"-page-"+(group[0]+1):"-"+action)+".pdf");totalBytes+=file.bytes.length;if(totalBytes>2*MAX_FILE)throw new Error("Total result exceeds 128 MB.");result.push(file);}
    return result;
  }
  if(action==="delete"){
    if(pages.length===count)throw new Error("Cannot remove every page.");
    for(const i of [...pages].sort((a,b)=>b-a))doc.removePage(i);
  }else if(action==="rotate"){
    const angle=num(args.angle,-270,270,90);if(angle%90!==0)throw new Error("Rotation must be a multiple of 90°.");
    for(const i of pages){const page=doc.getPage(i);page.setRotation(degrees((page.getRotation().angle+angle+360)%360));}
  }else if(action==="blank"){
    const after=num(args.after,0,count,count),copies=num(args.copies,1,100,1);
    if(!Number.isInteger(after)||!Number.isInteger(copies)||count+copies>MAX_PAGES)throw new Error("Invalid number of blank pages.");
    const p=doc.getPage(Math.max(0,after-1));
    for(let i=0;i<copies;i++)doc.insertPage(after+i,[p.getWidth(),p.getHeight()]);
  }else if(["text","watermark","number"].includes(action)){
    const font=await doc.embedFont(StandardFonts.Helvetica), size=num(args.size,8,100,action==="watermark"?44:16),color=ink(args.color);
    for(const i of pages){
      const page=doc.getPage(i);const text=action==="number"?String(i+num(args.start,1,100000,1)):String(args.text||"").trim();
      if(!text||text.length>500)throw new Error("Enter text (maximum 500 characters).");
      try{font.encodeText(text);}catch{throw new Error("This font supports Latin characters only. Use the advanced server for other alphabets.");}
      const actual=fitPage(page,font,text,size),w=font.widthOfTextAtSize(text,actual);
      if(action==="watermark"){page.drawText(text,{x:Math.max(12,(page.getWidth()-w)/2),y:page.getHeight()/2,size:actual,color,font,opacity:num(args.opacity,0.05,1,0.25),rotate:degrees(num(args.angle,-180,180,35))});}
      else{
        const pctX=action==="number"?50:num(args.x,0,100,10),pctY=action==="number"?95:num(args.y,0,100,10);
        const x=Math.max(4,Math.min(page.getWidth()-w-4,page.getWidth()*pctX/100-(action==="number"?w/2:0)));
        const y=Math.max(4,Math.min(page.getHeight()-actual-4,page.getHeight()*(1-pctY/100)-actual));
        page.drawText(text,{x,y,size:actual,color,font});
      }
    }
  }else if(action==="metadata"){doc.setTitle(String(args.title||""));doc.setAuthor(String(args.author||""));doc.setSubject(String(args.subject||""));}
  else throw new Error("Unknown local operation.");
  return [await output(doc,label+"-"+action+".pdf")];
}
