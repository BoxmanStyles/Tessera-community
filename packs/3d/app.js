import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const $ = (id) => document.getElementById(id);
const MIB = 1024 * 1024;
const translations = {
  es: {
    subtitle: "Modelado 3D generativo", preview: "Vista previa", render: "Render", fit: "Centrar",
    emptyTitle: "Tu modelo aparecerá aquí", emptyHint: "Describe un objeto o importa una malla para empezar.",
    noGeometry: "Sin geometría", orbit: "Arrastra para girar · Rueda para acercar",
    model: "Modelo de IA", provider: "Proveedor", modelId: "Modelo (opcional)", defaultModel: "Predeterminado del proveedor",
    local: "Modelo local", free: "API gratuita", references: "Referencias", addImages: "Agregar imágenes",
    importMesh: "Importar modelo", meshHelp: "GLB, OBJ o STL. Hasta 20 MB por malla.",
    output: "Exportación", format: "Formato", units: "Unidades", renderView: "Vista de render", quad: "Cuatro vistas",
    iso: "Isométrica", front: "Frontal", right: "Lateral", top: "Superior", export: "Exportar archivo",
    instructions: "Instrucciones para la IA", promptPlaceholder: "Crea una maceta hexagonal con drenaje, modifica el material a cobre o cambia el tamaño...",
    purpose: "Uso final", general: "General", game: "Asset para juego", print: "Impresión 3D", reset: "Nuevo",
    generate: "Generar modelo", modify: "Modificar modelo", source: "Script y diagnóstico", sourceHelp: "Edita el script Sculta-Pipe y renderiza directamente sin emplear IA.",
    runScript: "Renderizar script", thinking: "Preparando instrucciones de modelado…", modeling: "Construyendo geometría y vista previa…", exporting: "Preparando exportación…",
    ready: "Modelo actualizado.", exported: "Exportación preparada.", remove: "Quitar referencia", badMesh: "Selecciona un archivo GLB, OBJ o STL válido (máximo 20 MB).",
    badImages: "Puedes incluir hasta 4 imágenes PNG, JPG o WebP de 5 MB cada una.", noPrompt: "Escribe una indicación o agrega una imagen.",
    noScript: "El modelo no proporcionó un script Sculta-Pipe válido.", renderFallback: "La vista interactiva no está disponible. Puedes inspeccionar el render.",
    confirmReset: "¿Empezar un modelo nuevo y descartar el borrador actual?", referenceInUse: "El modelo utiliza esta malla. Crea un modelo nuevo o modifica el script antes de quitarla.", triangles: "triángulos", noBridge: "La conexión de Virga no está disponible.",
  },
  en: {
    subtitle: "Generative 3D modeling", preview: "Preview", render: "Render", fit: "Fit",
    emptyTitle: "Your model will appear here", emptyHint: "Describe an object or import a mesh to get started.",
    noGeometry: "No geometry", orbit: "Drag to orbit · Scroll to zoom",
    model: "AI model", provider: "Provider", modelId: "Model (optional)", defaultModel: "Provider default",
    local: "Local model", free: "Free API", references: "References", addImages: "Add images",
    importMesh: "Import model", meshHelp: "GLB, OBJ or STL. Up to 20 MB per mesh.",
    output: "Export", format: "Format", units: "Units", renderView: "Render view", quad: "Four views",
    iso: "Isometric", front: "Front", right: "Right", top: "Top", export: "Export file",
    instructions: "AI instructions", promptPlaceholder: "Create a hexagonal plant pot with drainage, change the material to copper or resize...",
    purpose: "Target use", general: "General", game: "Game asset", print: "3D printing", reset: "New",
    generate: "Generate model", modify: "Modify model", source: "Script and diagnostics", sourceHelp: "Edit the Sculta-Pipe script and render directly without invoking AI.",
    runScript: "Render script", thinking: "Preparing modeling instructions…", modeling: "Building geometry and preview…", exporting: "Preparing export…",
    ready: "Model updated.", exported: "Export prepared.", remove: "Remove reference", badMesh: "Select a valid GLB, OBJ or STL file (max 20 MB).",
    badImages: "Add up to 4 PNG, JPG or WebP images, maximum 5 MB each.", noPrompt: "Write an instruction or add an image.",
    noScript: "The model did not return a valid Sculta-Pipe script.", renderFallback: "Interactive preview is unavailable. You can inspect the render.",
    confirmReset: "Start a new model and discard the current draft?", referenceInUse: "The model uses this mesh. Start a new model or edit the script before removing it.", triangles: "triangles", noBridge: "The Virga connection is unavailable.",
  },
};
let language = navigator.language.toLowerCase().startsWith("en") ? "en" : "es";
const t = (key) => translations[language][key];
const state = { script: "", result: null, reference: null, images: [], busy: false, mode: "interactive" };
let renderer, scene, camera, controls, grid, modelObject, resizeObserver;
let triangleCount = 0;

function localized() {
  document.documentElement.lang = language;
  for (const el of document.querySelectorAll("[data-label]")) el.textContent = t(el.dataset.label);
  for (const el of document.querySelectorAll("[data-placeholder]")) el.placeholder = t(el.dataset.placeholder);
  for (const el of document.querySelectorAll("[data-label-aria]")) el.setAttribute("aria-label", t(el.dataset.labelAria));
  updateControls();
  showReferences();
}

function bridge(method, params = {}) {
  if (!window.virga?.call) throw new Error(t("noBridge"));
  return window.virga.call(method, params);
}

function say(message = "", error = false) {
  $("status").textContent = message;
  $("status").classList.toggle("error", error);
}

function progress(message) {
  state.busy = Boolean(message);
  $("progress").hidden = !message;
  $("progressText").textContent = message || "";
  updateControls();
}

function updateControls() {
  const ids = ["provider", "model", "format", "unit", "view", "prompt", "purpose", "reset", "generate", "runScript", "images", "mesh", "script"];
  for (const id of ids) $(id).disabled = state.busy;
  for (const button of document.querySelectorAll(".reference button")) button.disabled = state.busy;
  $("export").disabled = state.busy || !state.script;
  $("generate").textContent = t(state.script ? "modify" : "generate");
  $("interactiveButton").disabled = !renderer;
  $("imageButton").disabled = !state.result?.preview;
  $("fitButton").disabled = !modelObject || state.mode !== "interactive";
  $("geometryInfo").textContent = modelObject ? `${triangleCount.toLocaleString(language)} ${t("triangles")}` : t("noGeometry");
}

function readBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(file);
  });
}

function toArrayBuffer(base64) {
  const decoded = atob(base64);
  const bytes = new Uint8Array(decoded.length);
  for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i);
  return bytes.buffer;
}

function showReferences() {
  const lists = [["imageList", state.images, true], ["meshList", state.reference ? [state.reference] : [], false]];
  for (const [id, entries, image] of lists) {
    const list = $(id);
    list.replaceChildren();
    for (const entry of entries) {
      const row = document.createElement("div");
      row.className = "reference";
      if (image) {
        const thumbnail = document.createElement("img");
        thumbnail.src = `data:${entry.mime};base64,${entry.data}`;
        thumbnail.alt = "";
        row.append(thumbnail);
      }
      const name = document.createElement("span");
      name.textContent = entry.displayName || entry.name;
      name.title = name.textContent;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.setAttribute("aria-label", t("remove"));
      remove.disabled = state.busy;
      remove.addEventListener("click", () => {
        if (state.busy) return;
        if (image) state.images = state.images.filter((item) => item !== entry);
        else {
          if (state.script.includes(entry.name) || $("script").value.includes(entry.name)) { say(t("referenceInUse"), true); return; }
          state.reference = null;
        }
        showReferences();
      });
      row.append(name, remove);
      list.append(row);
    }
  }
}

function initViewer() {
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x171717, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    $("threeView").append(renderer.domElement);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(43, 1, 0.01, 1000);
    camera.position.set(4, 3, 4);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.addEventListener("change", drawViewer);
    const ambient = new THREE.HemisphereLight(0xffead8, 0x696c73, 2.5);
    const key = new THREE.DirectionalLight(0xfff4eb, 3);
    const fill = new THREE.DirectionalLight(0xc5d8ff, 1.1);
    key.position.set(4, 6, 3);
    fill.position.set(-4, 2, -3);
    scene.add(ambient, key, fill);
    grid = new THREE.GridHelper(10, 20, 0x7b716a, 0x403a36);
    scene.add(grid);
    resizeObserver = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = $("threeView");
      if (!clientWidth || !clientHeight) return;
      renderer.setSize(clientWidth, clientHeight, false);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
      drawViewer();
    });
    resizeObserver.observe($("viewport"));
  } catch {
    renderer?.dispose();
    renderer = null;
  }
  updateControls();
}

function drawViewer() {
  if (renderer && state.mode === "interactive") renderer.render(scene, camera);
}

function disposeModel() {
  if (!modelObject) return;
  scene.remove(modelObject);
  const geometry = new Set();
  const materials = new Set();
  const textures = new Set();
  modelObject.traverse((node) => {
    if (node.geometry) geometry.add(node.geometry);
    if (!node.material) return;
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  geometry.forEach((item) => item.dispose());
  materials.forEach((item) => item.dispose());
  textures.forEach((item) => item.dispose());
  modelObject = null;
  triangleCount = 0;
}

function fitModel() {
  if (!modelObject) return;
  const box = new THREE.Box3().setFromObject(modelObject);
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(size.length() / 2, 0.000001);
  const verticalFov = THREE.MathUtils.degToRad(camera.fov);
  const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * camera.aspect);
  const distance = radius / Math.sin(Math.min(verticalFov, horizontalFov) / 2) * 1.2;
  camera.position.copy(center).add(new THREE.Vector3(0.9, 0.65, 1).normalize().multiplyScalar(distance));
  camera.near = Math.max(radius / 1000, 0.00000001);
  camera.far = radius * 1000;
  camera.updateProjectionMatrix();
  controls.target.copy(center);
  controls.minDistance = radius * .15;
  controls.maxDistance = radius * 90;
  controls.update();
  grid.scale.setScalar(radius / 2.5);
  grid.position.set(center.x, box.min.y - radius * .01, center.z);
  drawViewer();
}

function switchView(mode) {
  state.mode = mode;
  $("threeView").hidden = mode !== "interactive";
  $("nativePreview").hidden = mode !== "render" || !state.result?.preview;
  $("interactiveButton").classList.toggle("selected", mode === "interactive");
  $("imageButton").classList.toggle("selected", mode === "render");
  updateControls();
  if (mode === "interactive") {
    requestAnimationFrame(() => {
      if (renderer && modelObject) {
        renderer.setSize($("threeView").clientWidth, $("threeView").clientHeight, false);
        camera.aspect = $("threeView").clientWidth / Math.max(1, $("threeView").clientHeight);
        camera.updateProjectionMatrix();
        drawViewer();
      }
    });
  }
}

async function visualize(result) {
  $("emptyPreview").hidden = true;
  $("nativePreview").src = `data:image/png;base64,${result.preview}`;
  if (!renderer) {
    switchView("render");
    return;
  }
  try {
    const gltf = await new Promise((resolve, reject) => new GLTFLoader().parse(toArrayBuffer(result.model), "", resolve, reject));
    disposeModel();
    modelObject = gltf.scene;
    scene.add(modelObject);
    modelObject.traverse((node) => {
      if (!node.isMesh || !node.geometry) return;
      triangleCount += Math.floor((node.geometry.index?.count || node.geometry.attributes.position?.count || 0) / 3);
    });
    switchView("interactive");
    fitModel();
  } catch {
    disposeModel();
    switchView("render");
    $("diagnostics").textContent = [result.diagnostics, t("renderFallback")].filter(Boolean).join("\n");
    $("diagnostics").hidden = false;
  }
}

const modelingGuidance = `You generate Sculta-Pipe scripts for Sculta native 0.4.7. Output ONLY the completed script, no markdown or prose.
Match the selected units (default metres), Z-up modeling coordinates, and named parts. Do not change units mid-project. Syntax uses a name assignment then pipe operations, for example:
body = box(1, 2, 0.2)
  | mat("copper", color=(0.66, 0.36, 0.18), metallic=0.8, roughness=0.35)
  | cut(cyl(0.1, 0.4))
Use primitives and conservative CSG, meaningful part names, and exact dimensions. Common primitives include box(sx,sy,sz), cyl(r,h,segs=32), cone(r0,r1,h), pipe(r_out,r_in,h), sphere(r), torus(R,r). Place primitives with at=(x,y,z) or z0=Z. Prefix construction-only helper names with an underscore so that they are not included in scene exports. For repeated details use a bounded pattern, keep the mesh manifold with no zero-area geometry and avoid accidental intersections. Ensure cutter solids extend past the target faces. Avoid coplanar boolean boundaries. Plan major geometry separately from small features and use moderate segment counts. Keep operations simple and exportable. Preserve independent parts as appropriate. Use semantic edge and face selectors for bevels or shells if known. Never guess unsupported function names. The renderer and exporter automatically check the model; do not add export commands to the script.
For game assets: create a useful grounded pivot, sensible polygon count and scale in metres; apply color/metallic/roughness parameters and UV unwrap only if appropriate. For print: prioritize watertight volumes, millimetres if selected, real wall thickness and sufficient clearances, avoid disconnected fragile details. For CAD: use explicit dimensions and preserve analytic primitives. For reference images: infer visible proportions, do not claim exact dimensions or photorealistic texture recovery from a photo. Improve matching through simple silhouette, major forms, then details.
For an imported model use only load("reference.glb"), load("reference.obj") or load("reference.stl") matching the file supplied below. Never use other filesystem paths or external network resources. Do not emit commands, code in other languages, scripts that run software, or file exports. If modifying, keep unrelated geometry, dimensions and material assignments from the existing script. To modify the appearance use documented Sculta material factors; do not promise texture baking or imported texture-image editing.
Result will be evaluated with strict geometry checks and all named parts exported. See Sculta-Pipe syntax: https://github.com/wrong-nebula/sculta/tree/v0.4.7/docs/reference`;

function scriptFromAnswer(answer) {
  const text = typeof answer === "string" ? answer : answer?.text;
  if (typeof text !== "string") throw new Error(t("noScript"));
  const fenced = text.match(/\x60\x60\x60[^\r\n]*\r?\n([\s\S]*?)\x60\x60\x60/);
  const script = (fenced?.[1] || text).trim();
  if (!script || script.length > 40000 || !/^[\s\S]*[A-Za-z_][\w]*\s*=/.test(script)) throw new Error(t("noScript"));
  return script;
}

function options(script, format) {
  const reference = state.reference && { name: state.reference.name, mime: state.reference.mime, data: state.reference.data };
  return { script, format, unit: $("unit").value, view: $("view").value, ...(reference ? { reference } : {}) };
}

async function renderScript(script, format = "glb", update = true) {
  const result = await bridge("sculta.render", options(script, format));
  if (!result?.model || !result?.preview || (update === false && !result.export)) throw new Error("Invalid Sculta response");
  if (update) {
    state.result = result;
    state.script = script;
    $("script").value = script;
    $("diagnostics").textContent = result.diagnostics || "";
    $("diagnostics").hidden = !result.diagnostics;
    await visualize(result);
  }
  return result;
}

async function generate() {
  if (state.busy) return;
  const instruction = $("prompt").value.trim();
  if (!instruction && !state.images.length) { say(t("noPrompt"), true); return; }
  progress(t("thinking"));
  say();
  const draft = $("script").value.trim() || state.script;
  const context = [
    modelingGuidance, `Target: ${$("purpose").value}; unit: ${$("unit").value}; language: ${language}`,
    state.reference ? `Imported mesh available as "${state.reference.name}".` : "No imported mesh.",
    draft ? `Existing complete script:\n${draft}` : "Create a new scene.",
    `User request: ${instruction || "Create a 3D model from the supplied image references."}`,
  ].join("\n\n");
  try {
    const answer = await bridge("ai", {
      provider: $("provider").value, model: $("model").value.trim(), prompt: context,
      images: state.images.map(({ name, mime, data }) => ({ name, mime, data })),
    });
    const next = scriptFromAnswer(answer);
    $("script").value = next;
    progress(t("modeling"));
    await renderScript(next);
    $("prompt").value = "";
    say(t("ready"));
  } catch (error) {
    say(String(error?.message || error), true);
  } finally {
    progress();
    showReferences();
  }
}

async function runEdited() {
  if (state.busy) return;
  const script = $("script").value.trim();
  if (!script) { say(t("noScript"), true); return; }
  progress(t("modeling"));
  say();
  try {
    await renderScript(script);
    say(t("ready"));
  } catch (error) {
    say(String(error?.message || error), true);
  } finally {
    progress();
    showReferences();
  }
}

async function exportModel() {
  if (state.busy || !state.script) return;
  progress(t("exporting"));
  say();
  try {
    const format = $("format").value.toLowerCase();
    if (format === "sculta") {
      const encoded = new TextEncoder().encode(state.script);
      const data = btoa(Array.from(encoded, (byte) => String.fromCharCode(byte)).join(""));
      await bridge("export", { name: "model.sculta", mime: "text/plain", data });
    } else {
      const result = await renderScript(state.script, format, false);
      await bridge("export", { name: result.name, mime: result.mime, data: result.export });
    }
    say(t("exported"));
  } catch (error) {
    say(String(error?.message || error), true);
  } finally {
    progress();
    showReferences();
  }
}

$("images").addEventListener("change", async (event) => {
  if (state.busy) return;
  const files = [...event.target.files];
  event.target.value = "";
  if (files.length + state.images.length > 4 || files.some((file) => !["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * MIB)) {
    say(t("badImages"), true);
    return;
  }
  try {
    const pending = await Promise.all(files.map(async (file) => ({ name: file.name, mime: file.type, data: await readBase64(file) })));
    if (state.busy || pending.length + state.images.length > 4) return;
    state.images.push(...pending);
    showReferences();
    say();
  } catch (error) { say(String(error), true); }
});

$("mesh").addEventListener("change", async (event) => {
  if (state.busy) return;
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  const extension = file.name.split(".").pop().toLowerCase();
  const mimes = { glb: "model/gltf-binary", obj: "model/obj", stl: "model/stl" };
  if (!mimes[extension] || file.size > 20 * MIB || !file.size) { say(t("badMesh"), true); return; }
  try {
    const reference = { name: `reference.${extension}`, displayName: file.name, mime: mimes[extension], data: await readBase64(file) };
    if (state.busy) return;
    const prior = state.reference;
    state.reference = reference;
    progress(t("modeling"));
    showReferences();
    try {
      await renderScript(`reference_model = load("${reference.name}")`);
      say(t("ready"));
    } catch (error) {
      state.reference = prior;
      throw error;
    }
  } catch (error) {
    say(String(error?.message || error), true);
  } finally {
    progress();
    showReferences();
  }
});

$("reset").addEventListener("click", () => {
  if (state.busy) return;
  if ((state.script || $("prompt").value || state.reference || state.images.length) && !window.confirm(t("confirmReset"))) return;
  state.script = "";
  state.result = null;
  state.reference = null;
  state.images = [];
  disposeModel();
  $("emptyPreview").hidden = false;
  $("nativePreview").removeAttribute("src");
  $("script").value = "";
  $("prompt").value = "";
  $("diagnostics").hidden = true;
  switchView("interactive");
  drawViewer();
  showReferences();
  say();
});

$("generate").addEventListener("click", generate);
$("runScript").addEventListener("click", runEdited);
$("export").addEventListener("click", exportModel);
$("fitButton").addEventListener("click", fitModel);
$("interactiveButton").addEventListener("click", () => switchView("interactive"));
$("imageButton").addEventListener("click", () => switchView("render"));
$("purpose").addEventListener("change", () => {
  if ($("purpose").value === "print") { $("unit").value = "mm"; $("format").value = "STL"; }
  else if ($("purpose").value === "game") { $("unit").value = "m"; $("format").value = "GLB"; }
  else if ($("purpose").value === "cad") { $("unit").value = "mm"; $("format").value = "STEP"; }
});
$("prompt").addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") { event.preventDefault(); void generate(); }
});

// MCP requests use the same validated engine bridge as manual editing. Return a
// compact summary to agents instead of copying the binary model into their chat.
window.virga?.onJob?.(async (action, args = {}) => {
  if (!["render", "sculta.render"].includes(action)) throw new Error("Unknown Sculta Studio action");
  if (state.busy) throw new Error("Sculta Studio is already rendering");
  if (typeof args.script !== "string" || !args.script.trim() || args.script.length > 40000) {
    throw new Error("Provide a Sculta-Pipe script (1–40000 characters)");
  }
  if (args.unit !== undefined && !["m", "cm", "mm"].includes(args.unit)) throw new Error("Invalid unit");
  if (args.view !== undefined && !["quad", "iso", "front", "right", "top"].includes(args.view)) throw new Error("Invalid view");
  if (args.format !== undefined && !["glb", "stl", "obj", "3mf", "step", "png", "svg"].includes(args.format)) throw new Error("Invalid format");
  if (args.unit) $("unit").value = args.unit;
  if (args.view) $("view").value = args.view;
  if (args.format) $("format").value = args.format.toUpperCase();
  progress(t("modeling"));
  say();
  try {
    const result = await renderScript(args.script, args.format || "glb");
    say(t("ready"));
    return { ok: true, diagnostics: result.diagnostics || "", name: result.name, mime: result.mime, triangles: triangleCount };
  } catch (error) {
    say(String(error?.message || error), true);
    throw error;
  } finally {
    progress();
    showReferences();
  }
});

window.addEventListener("pagehide", () => {
  resizeObserver?.disconnect();
  disposeModel();
  controls?.dispose();
  grid?.geometry.dispose();
  grid?.material.dispose();
  renderer?.dispose();
});

initViewer();
try {
  const locale = window.virga?.locale;
  if (typeof locale === "string") language = locale.toLowerCase().startsWith("es") ? "es" : "en";
} catch { /* Use the operating system language when the host has no locale API. */ }
localized();
