import { useState, useRef, useCallback, useEffect } from 'react';
import ReactCrop, { Crop, PixelCrop, centerCrop, makeAspectCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { escalaSegura } from '@/lib/canvas-seguro';
import { toast } from 'sonner';
import { Crop as CropIcon, RotateCw, RotateCcw, FlipHorizontal, FlipVertical, ZoomIn, Check, X, Maximize2 } from 'lucide-react';

interface Props {
  file: File;
  isOpen: boolean;
  onClose: () => void;
  onSave: (file: File) => void;
}

function centerAspectCrop(w: number, h: number, aspect: number) {
  return centerCrop(makeAspectCrop({ unit: '%', width: 90 }, aspect, w, h), w, h);
}

export const ImageCropEditor = ({ file, isOpen, onClose, onSave }: Props) => {
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [aspect, setAspect] = useState<number | undefined>(undefined);
  const [imageUrl, setImageUrl] = useState('');
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (file && isOpen) {
      const url = URL.createObjectURL(file);
      setImageUrl(url);
      return () => URL.revokeObjectURL(url);
    }
  }, [file, isOpen]);

  const onImageLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;
    setCrop(centerAspectCrop(width, height, aspect || width / height));
  }, [aspect]);

  const reset = () => {
    setCrop(undefined); setCompletedCrop(undefined);
    setRotation(0); setFlipH(false); setFlipV(false); setZoom(1); setAspect(undefined);
  };

  const handleSave = async () => {
    if (!imgRef.current) return;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const image = imgRef.current;
    const scaleX = image.naturalWidth / image.width;
    const scaleY = image.naturalHeight / image.height;

    let sx = 0, sy = 0, sw = image.naturalWidth, sh = image.naturalHeight;
    if (completedCrop) {
      sx = completedCrop.x * scaleX; sy = completedCrop.y * scaleY;
      sw = completedCrop.width * scaleX; sh = completedCrop.height * scaleY;
    }

    let cw = sw, ch = sh;
    if (rotation === 90 || rotation === 270) { cw = sh; ch = sw; }

    // Zoom limitado ao que o aparelho aguenta (foto grande + zoom estourava o canvas e o botão não fazia nada).
    const z = escalaSegura(cw, ch, zoom);
    canvas.width = Math.round(cw * z);
    canvas.height = Math.round(ch * z);

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.scale(z, z);
    ctx.drawImage(image, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
    ctx.restore();

    canvas.toBlob((blob) => {
      if (blob) {
        const edited = new File([blob], file.name, { type: 'image/jpeg' });
        onSave(edited);
        reset();
        onClose();
      } else {
        toast.error('Não foi possível gerar a imagem recortada neste aparelho. Diminua o zoom ou use uma foto menor.');
      }
    }, 'image/jpeg', 0.92);
  };

  const handleClose = () => { reset(); onClose(); };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CropIcon className="h-5 w-5" />
            Editor de Imagem
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-auto p-4">
          <div className="flex flex-wrap gap-2 mb-4 p-3 bg-muted rounded-lg">
            <div className="flex items-center gap-1 border-r pr-3">
              <Button variant="ghost" size="icon" onClick={() => setRotation((p) => (p - 90 + 360) % 360)}>
                <RotateCcw className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" onClick={() => setRotation((p) => (p + 90) % 360)}>
                <RotateCw className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex items-center gap-1 border-r pr-3">
              <Button variant={flipH ? 'secondary' : 'ghost'} size="icon" onClick={() => setFlipH((p) => !p)}>
                <FlipHorizontal className="h-4 w-4" />
              </Button>
              <Button variant={flipV ? 'secondary' : 'ghost'} size="icon" onClick={() => setFlipV((p) => !p)}>
                <FlipVertical className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex items-center gap-1 border-r pr-3">
              <span className="text-xs text-muted-foreground mr-1">Proporção:</span>
              {[
                { l: 'Livre', v: undefined },
                { l: '1:1', v: 1 },
                { l: '4:3', v: 4 / 3 },
                { l: 'A4', v: 210 / 297 },
              ].map(({ l, v }) => (
                <Button
                  key={l}
                  variant={aspect === v ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={() => {
                    setAspect(v);
                    if (imgRef.current && v) {
                      const { width, height } = imgRef.current;
                      setCrop(centerAspectCrop(width, height, v));
                    } else setCrop(undefined);
                  }}
                  className="text-xs h-7 px-2"
                >
                  {l}
                </Button>
              ))}
            </div>
            <div className="flex items-center gap-2 flex-1 min-w-[150px]">
              <ZoomIn className="h-4 w-4 text-muted-foreground" />
              <Slider value={[zoom]} onValueChange={([v]) => setZoom(v)} min={0.5} max={2} step={0.1} className="flex-1" />
              <span className="text-xs text-muted-foreground w-10">{Math.round(zoom * 100)}%</span>
            </div>
            <Button variant="ghost" size="sm" onClick={reset} className="text-xs">Resetar</Button>
          </div>

          <div className="relative flex items-center justify-center bg-muted/50 rounded-lg min-h-[400px] overflow-auto" style={{ maxHeight: 'calc(90vh - 280px)' }}>
            <div style={{ transform: `rotate(${rotation}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`, transition: 'transform 0.3s ease' }}>
              <ReactCrop
                crop={crop}
                onChange={(_, p) => setCrop(p)}
                onComplete={(c) => setCompletedCrop(c)}
                aspect={aspect}
                className="max-w-full"
              >
                <img
                  ref={imgRef}
                  src={imageUrl}
                  alt="Editar"
                  onLoad={onImageLoad}
                  style={{ maxWidth: '100%', maxHeight: 'calc(90vh - 300px)', objectFit: 'contain' }}
                />
              </ReactCrop>
            </div>
          </div>

          <div className="mt-3 text-sm text-muted-foreground text-center">
            <Maximize2 className="inline h-4 w-4 mr-1" />
            Clique e arraste para selecionar a área. Use a barra para rotacionar, espelhar ou ajustar a proporção.
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={handleClose}>
            <X className="h-4 w-4 mr-2" /> Cancelar
          </Button>
          <Button onClick={handleSave}>
            <Check className="h-4 w-4 mr-2" /> Aplicar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
