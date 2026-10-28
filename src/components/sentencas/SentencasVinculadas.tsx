import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Gavel } from 'lucide-react';
export default function SentencasVinculadas({processo,cliente}:{processo?:number;cliente?:number}) {
 return <Button asChild variant="outline"><Link to={`/juridico/sentencas?${processo ? `processo=${processo}` : `cliente=${cliente}`}`}><Gavel className="mr-2 h-4 w-4"/>Sentenças vinculadas</Link></Button>;
}