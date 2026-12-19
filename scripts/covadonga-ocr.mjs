import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
const folder = new URL('../.local/ocr/',import.meta.url);
const file = new URL('spa.traineddata',folder);
const digest = '6f2e04d02774a18f01bed44b1111f2cd7f3ba7ac9dc4373cd3f898a40ea6b464';
let data, install = false;
try { data = await readFile(file); }
catch (err) {
  if(err.code!=='ENOENT') throw err;
  const r=await fetch('https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/spa.traineddata',
    {redirect:'error',signal:AbortSignal.timeout(60000)});
  if(!r.ok) throw Error('No se pudo descargar el modelo de español.');
  data=Buffer.from(await r.arrayBuffer());
  install=true;
}
if(createHash('sha256').update(data).digest('hex')!==digest) throw Error('Modelo inesperado. No se sobrescribe ningún archivo.');
if(install) {
  await mkdir(folder,{recursive:true});
  await writeFile(file,data,{flag:'wx'});
}
console.log('Modelo de español verificado para OCR en el navegador.');
