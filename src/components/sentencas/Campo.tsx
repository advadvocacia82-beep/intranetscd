import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import DataFormularioInput from '@/components/formularios/DataFormularioInput';
export default function Campo({label,value,onChange,type='text',disabled=false}:{label:string;value:string|number|null;onChange:(v:string)=>void;type?:string;disabled?:boolean}) {
 const id='sentenca-'+label.replace(/\s/g,'-');
 return <div className="min-w-0 space-y-2"><Label htmlFor={id}>{label}</Label>{type==='date' ? <DataFormularioInput id={id} valor={String(value||'')} onChange={onChange} disabled={disabled}/> : type==='textarea' ? <Textarea id={id} value={value??''} onChange={e=>onChange(e.target.value)} disabled={disabled} className="min-h-28"/> : <Input id={id} type={type} min={type==='number'?0:undefined} step={type==='number'?'0.01':undefined} value={value??''} onChange={e=>onChange(e.target.value)} disabled={disabled}/>}</div>;
}