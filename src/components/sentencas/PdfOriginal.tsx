import { useEffect,useRef,useState } from 'react';
import { Button } from '@/components/ui/button';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
pdfjs.GlobalWorkerOptions.workerSrc=worker;
export default function PdfOriginal({url}:{url:string}) {
 const canvas=useRef<HTMLCanvasElement>(null);const [page,setPage]=useState(1);const [total,setTotal]=useState(0);const [error,setError]=useState('');
 useEffect(()=>{let cancelled=false;let render:pdfjs.RenderTask|undefined;const task=pdfjs.getDocument(url);(async()=>{try{const pdf=await task.promise;if(cancelled)return;setTotal(pdf.numPages);const p=await pdf.getPage(page);const viewport=p.getViewport({scale:1.5});const element=canvas.current;const context=element?.getContext('2d');if(!element||!context||cancelled)return;element.width=viewport.width;element.height=viewport.height;render=p.render({canvasContext:context,viewport});await render.promise;}catch(e){if(!cancelled)setError(e instanceof Error?e.message:'Não foi possível visualizar.');}})();return()=>{cancelled=true;render?.cancel();task.destroy();};},[url,page]);
 return <div className="space-y-3">{error?<p className="text-destructive">{error}</p>:<><div className="flex items-center justify-center gap-3"><Button variant="outline" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span className="text-sm">Página {page} de {total||'…'}</span><Button variant="outline" disabled={page>=total} onClick={()=>setPage(p=>p+1)}>Próxima</Button></div><canvas ref={canvas} aria-label="Página do documento original" className="max-w-full h-auto mx-auto border"/></>}</div>;
}