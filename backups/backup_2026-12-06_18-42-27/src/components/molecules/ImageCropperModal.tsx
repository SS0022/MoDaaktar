import { useState, useCallback } from 'react';
import Cropper from 'react-easy-crop';
import { X, Check } from 'lucide-react';
import { Button } from '@/src/components/atoms/Components';

interface ImageCropperModalProps {
  image: string;
  onCropComplete: (croppedImage: string) => void;
  onCancel: () => void;
  aspectRatio?: number;
  outputSize?: { width: number, height: number };
}

export function ImageCropperModal({ 
  image, 
  onCropComplete, 
  onCancel, 
  aspectRatio = 1,
  outputSize = { width: 512, height: 512 }
}: ImageCropperModalProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<any>(null);
  const [cropError, setCropError] = useState('');

  const onCropChange = (crop: { x: number, y: number }) => {
    setCrop(crop);
  };

  const onZoomChange = (zoom: number) => {
    setZoom(zoom);
  };

  const onCropCompleteInternal = useCallback((_showCroppedArea: any, croppedAreaPixels: any) => {
    setCroppedAreaPixels(croppedAreaPixels);
  }, []);

  const createCroppedImage = async () => {
    setCropError('');
    try {
      const croppedImage = await getCroppedImg(image, croppedAreaPixels, outputSize);
      onCropComplete(croppedImage);
    } catch (e) {
      console.error(e);
      setCropError('Could not process this image. Please try a different file.');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/90 backdrop-blur-xl flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-lg bg-white rounded-[40px] overflow-hidden shadow-2xl relative flex flex-col h-[80vh]">
        <div className="p-6 flex items-center justify-between border-b border-slate-100">
          <div>
            <h3 className="text-lg font-black text-slate-900 tracking-tight italic leading-none mb-1">Position Image</h3>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{aspectRatio === 1 ? '1:1 Square Ratio' : 'Landscape Ratio'} • Optimized</p>
          </div>
          <button onClick={onCancel} className="p-2 hover:bg-slate-50 rounded-full transition-colors">
            <X className="w-6 h-6 text-slate-400" />
          </button>
        </div>

        <div className="relative flex-1 bg-slate-100">
          <Cropper
            image={image}
            crop={crop}
            zoom={zoom}
            aspect={aspectRatio}
            onCropChange={onCropChange}
            onZoomChange={onZoomChange}
            onCropComplete={onCropCompleteInternal}
            cropShape="rect"
            showGrid={true}
          />
        </div>

        <div className="p-8 space-y-6 bg-white">
          <div className="space-y-4">
             <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Zoom Level</span>
                <span className="text-[10px] font-black text-primary uppercase tracking-widest">{Math.round(zoom * 100)}%</span>
             </div>
             <input
                type="range"
                value={zoom}
                min={1}
                max={3}
                step={0.1}
                aria-labelledby="Zoom"
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full h-2 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-primary"
              />
          </div>

          <div className="flex gap-4">
            <Button
              fullWidth
              variant="outline"
              onClick={onCancel}
              className="h-14 rounded-2xl text-[10px] uppercase tracking-widest font-black"
            >
              Cancel
            </Button>
            <Button
              fullWidth
              onClick={createCroppedImage}
              className="h-14 rounded-2xl text-[10px] uppercase tracking-widest font-black"
            >
              Apply Crop <Check className="w-4 h-4 ml-2" />
            </Button>
          </div>

          {cropError && (
            <p role="alert" className="text-xs font-bold text-rose-600 text-center -mt-2">{cropError}</p>
          )}
        </div>
      </div>
    </div>
  );
}

async function getCroppedImg(
  imageSrc: string, 
  pixelCrop: any, 
  outputSize: { width: number, height: number }
): Promise<string> {
  const image = await createImage(imageSrc);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    throw new Error('Canvas 2D context is not available.');
  }

  if (!pixelCrop || !pixelCrop.width || !pixelCrop.height) {
    throw new Error('Crop area is not ready yet.');
  }

  canvas.width = outputSize.width;
  canvas.height = outputSize.height;

  // Fill white first so transparent PNG areas don't render black in JPEG output.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    outputSize.width,
    outputSize.height
  );

  return canvas.toDataURL('image/jpeg', 0.9);
}

function createImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener('load', () => resolve(image));
    image.addEventListener('error', (error) => reject(error));
    image.setAttribute('crossOrigin', 'anonymous');
    image.src = url;
  });
}
