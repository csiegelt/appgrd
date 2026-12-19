// Vista diaria de Medilink. Mantener la geometría original para detectar las divisiones.
// Cada reconocimiento se asigna por coordenada vertical, incluso si falta una celda.
function tabla(bitmap) {
  const imagen=document.createElement('canvas');
  const w=imagen.width=bitmap.width, h=imagen.height=bitmap.height;
  const ctx=imagen.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(bitmap,0,0);
  const data=ctx.getImageData(0,0,w,h).data;
  const limites=[0];
  for(let y=0;y<h;y++){
    let gris=0;
    for(let x=0;x<w;x+=2){
      const i=4*(y*w+x);
      if(data[i]>150 && data[i]<248 && Math.abs(data[i]-data[i+1])<6 && Math.abs(data[i]-data[i+2])<6)gris++;
    }
    if(gris>w*.32 && y-limites.at(-1)>w*.018)limites.push(y);
  }
  limites.push(h);
  const filas=limites.slice(1).map((fin,i)=>[limites[i],fin-limites[i]]).filter(([,alto])=>alto>=w*.06);
  if(!filas.length || filas.length>50 || filas.some(([,alto])=>alto>w*.29))
    throw Error('Recorta la tabla completa desde Hora hasta Situación, o pega el texto de Medilink.');
  for(const fila of filas) {
    // La altura completa también puede deberse al texto del profesional.
    let azul=0;
    for(let y=fila[0]+Math.round(w*0.04);y<fila[0]+w*0.058;y++)
      for(let x=Math.round(w*.087);x<w*.365;x++){
        const i=4*(y*w+x);
        if(data[i+2]-data[i]>112 && data[i+2]>170) azul++;
      }
    fila.push(azul>5);
  }
  return {filas,imagen,w};
}

// Las franjas del nombre y del estado usan el color azul del texto.
// El texto de contacto y las horas se procesan aparte en escala de grises.
function columna({filas,imagen,w},tipo) {
  const out=document.createElement('canvas'), scale=768/w, step=80;
  const ancho={hora:190,nombre:1450,estado:380,rut:400,telefono:780}[tipo];
  out.width=ancho; out.height=filas.length*step;
  const c=out.getContext('2d',{willReadFrequently:true});
  c.fillStyle='white';c.fillRect(0,0,ancho,out.height);
  filas.forEach(([y,alto,doble],i)=>{
    function copiar(x,dy,width,height,dx=12){
      // Para dígitos pequeños, no mezclar píxeles de las líneas adyacentes.
      const coord=v=>tipo==='rut'||tipo==='telefono'?Math.round(v/scale):v/scale;
      c.drawImage(imagen,coord(x),y+coord(dy),coord(width),coord(height),dx,step*i+7,width*3,height*3);
    }
    if(tipo==='hora')copiar(10,12,48,22);
    if(tipo==='nombre'){
      copiar(77,6,231,21);
      if(doble)copiar(64,26,235,21,717);
    }
    if(tipo==='estado')copiar(499,6,118,21);
    const offset=doble?19:0;
    if(tipo==='rut')copiar(82,30+offset,93,18);
    if(tipo==='telefono')copiar(83,49+offset,216,18);
  });
  const pixels=c.getImageData(0,0,ancho,out.height), d=pixels.data;
  for(let i=0;i<d.length;i+=4){
    const r=d[i],g=d[i+1],b=d[i+2];
    const color=tipo==='nombre'||tipo==='estado';
    const value=color ? 255-3*(b-r-32) : tipo==='hora' ? (r+g+b)/1.5-180 : ((tipo==='rut'?r*.7+g*.3:g)-110)*1.8;
    d[i]=d[i+1]=d[i+2]=value;
  }
  c.putImageData(pixels,0,0);
  return out;
}

export async function reconocer(file,signal,progress=()=>{}) {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size>10000000) throw Error('Usa PNG, JPG o WebP de hasta 10 MB.');
  const img=await createImageBitmap(file);
  let source;
  try {
    if(img.width<300||img.width*img.height>14000000||img.height>11000) throw Error('Recorta la tabla en capturas más pequeñas.');
    source=tabla(img);
  } finally { img.close(); }
  const base=location.origin+'/api/covadonga/ocr';
  const {default:Tesseract}=await import(base+'/tesseract.esm.min.js');
  signal.throwIfAborted();
  const worker=await Tesseract.createWorker('spa',1,{langPath:base,corePath:base,workerPath:base+'/worker.min.js',
    gzip:false,cacheMethod:'none',workerBlobURL:false,errorHandler:()=>{}});
  const stop=()=>worker.terminate();
  signal.addEventListener('abort',stop,{once:true});
  try {
    const rows=source.filas.map(()=>({hora:'',nombre:'',estado:'',rut:'',telefono:''}));
    for(const [tipo,chars] of Object.entries({hora:'0123456789:.',nombre:'',estado:'',rut:'0123456789Kk-',telefono:'0123456789+- '})){
      signal.throwIfAborted();
      progress(tipo);
      await worker.setParameters({tessedit_pageseg_mode:'6',tessedit_char_whitelist:chars});
      const {data}=await worker.recognize(columna(source,tipo),{},{blocks:true});
      for(const block of data.blocks||[])for(const par of block.paragraphs)for(const line of par.lines){
        const i=Math.floor((line.bbox.y0+line.bbox.y1)/160);
        if(rows[i])rows[i][tipo]=(rows[i][tipo]+' '+line.text).trim();
      }
    }
    return rows;
  } finally {signal.removeEventListener('abort',stop);await worker.terminate();}
}
