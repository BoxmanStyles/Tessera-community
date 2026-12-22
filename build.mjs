import { build } from "esbuild";
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, "dist");
// This repository was called Virga-community. Installed versions of Virga only accept files under the old name,
// and GitHub redirects it, so the registry keeps it. Never create another repository called Virga-community.
const base = "https://github.com/BoxmanStyles/Virga-community/releases/download";
const tag = process.argv[2] || "v1.0.0";
if (!/^v[0-9]+\.[0-9]+\.[0-9]+$/.test(tag)) throw new Error("Invalid release tag");
await mkdir(out,{recursive:true});
const registry = [];
for (const id of (await readdir(join(root,"packs"))).sort()) {
  const dir = join(root,"packs",id);
  const manifest = JSON.parse(await readFile(join(dir,"manifest.json"),"utf8"));
  if (manifest.id !== id) throw new Error("Module ID mismatch");
  let html = await readFile(join(dir,"index.html"),"utf8");
  const script = html.match(/<script\s+type="module"\s+src="([^"]+)"><\/script>/);
  const link = html.match(/<link\s+rel="stylesheet"\s+href="([^"]+)">/);
  if (!script || !link) throw new Error(id + ": missing local entry files");
  const result = await build({
    entryPoints: [join(dir,script[1])],
    bundle:true, format:"iife", platform:"browser", target:"es2022",
    write:false, minify:true, legalComments:"inline", loader:{".mjs":"js"},
    define:{"process.env.NODE_ENV":JSON.stringify("production")},
    plugins:[{name:"pdf-worker-text",setup(build){
      build.onResolve({filter:/^virga-pdf-worker-text$/},()=>({path:join(root,"node_modules","pdfjs-dist","legacy","build","pdf.worker.mjs"),namespace:"pdf-worker"}));
      build.onLoad({filter:/.*/,namespace:"pdf-worker"},async args=>({contents:await readFile(args.path,"utf8"),loader:"text"}));
    }}]
  });
  const js = result.outputFiles[0].text.replace(/<\/script/gi,"<\\/script");
  const css = (await readFile(join(dir,link[1]),"utf8")).replace(/<\/style/gi,"<\\/style");
  html = html.replace(script[0],()=>"<script>"+js+"</script>").replace(link[0],()=>"<style>"+css+"</style>");
  const bytes = Buffer.from(JSON.stringify({api:1,manifest,html}));
  if (bytes.length > 32*1024*1024) throw new Error(id+": pack exceeds 32 MiB");
  const name = id + ".virgamodule";
  await writeFile(join(out,name),bytes);
  registry.push({manifest,url:`${base}/${tag}/${name}`,sha256:createHash("sha256").update(bytes).digest("hex"),bytes:bytes.length});
  console.log(id,bytes.length);
}
await writeFile(join(out,"registry.json"),JSON.stringify(registry,null,2)+"\n");
