import React, { useMemo, useRef, useState } from 'react';
import { Camera, Loader2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { axiosForBackend, errorMessage, localizedError } from '@client/src/api/http';
import { useAuth } from '@client/src/app/auth';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import PhotoImg from '@client/src/components/inspection/PhotoImg';
import PhotoZoomDialog from '@client/src/components/inspection/PhotoZoomDialog';
import { applyWatermark } from '@client/src/utils/watermark';
import { formatNumber } from '@client/src/utils/format-locale';

interface PhotoCaptureProps {
  roomName: string;
  inspectorName: string;
  photos: string[];
  onChange: (photos: string[]) => void;
}

const MAX_IMAGE_SIZE = 1600;
const JPEG_QUALITY = 0.82;
const UPLOAD_CONCURRENCY = 2;

const fetchCoords = (): Promise<string | null> => new Promise((resolve) => {
  if (typeof navigator === 'undefined' || !navigator.geolocation) { resolve(null); return; }
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolve(`${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`),
    () => resolve(null),
    { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 },
  );
});

const compressImage = (file: File): Promise<File> => new Promise((resolve) => {
  if (!file.type.startsWith('image/')) { resolve(file); return; }
  const objectUrl = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    try {
      let { width, height } = img;
      const maxSide = Math.max(width, height);
      if (maxSide > MAX_IMAGE_SIZE) {
        const ratio = MAX_IMAGE_SIZE / maxSide;
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) { URL.revokeObjectURL(objectUrl); resolve(file); return; }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((blob) => {
        URL.revokeObjectURL(objectUrl);
        if (!blob) { resolve(file); return; }
        resolve(new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg', lastModified: Date.now() }));
      }, 'image/jpeg', JPEG_QUALITY);
    } catch (compressionError) {
      URL.revokeObjectURL(objectUrl);
      console.warn('Image compression failed; using original file', compressionError);
      resolve(file);
    }
  };
  img.onerror = () => { URL.revokeObjectURL(objectUrl); console.warn('Image decoding failed; using original file'); resolve(file); };
  img.src = objectUrl;
});

async function runWithConcurrency<T>(items: T[], concurrency: number, worker: (item: T, index: number) => Promise<void>): Promise<void> {
  let cursor = 0;
  const runners = Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, async () => {
    while (true) {
      const current = cursor++;
      if (current >= items.length) return;
      await worker(items[current], current);
    }
  });
  await Promise.all(runners);
}

const PhotoCapture: React.FC<PhotoCaptureProps> = ({ roomName, inspectorName, photos, onChange }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);
  const { user: profile } = useAuth();
  const { t } = useTranslation('ui');
  const { field, language } = useLocalizedField();
  const inspector = useMemo(() => {
    const name = profile ? field(profile.name, profile.nameTh) : inspectorName;
    return profile?.employeeId ? `${name}-${profile.employeeId}` : name;
  }, [profile, inspectorName, field]);

  const handleFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    if (!roomName.trim()) { toast.error(t('photoMissingRoom')); if (inputRef.current) inputRef.current.value = ''; return; }
    setUploading(true);
    try {
      const coords = await fetchCoords();
      const urls = new Array<string>(files.length).fill('');
      await runWithConcurrency(files, UPLOAD_CONCURRENCY, async (file, index) => {
        const watermarked = await applyWatermark(await compressImage(file), { inspector, coords }, language);
        const form = new FormData();
        form.append('file', watermarked);
        const { data } = await axiosForBackend.post<{ url: string }>('/api/files', form);
        if (!data?.url) throw new Error(t('photoUploadInvalid'));
        urls[index] = data.url;
      });
      onChange([...photos, ...urls]);
      toast.success(t('photoUploadSuccess', { count: formatNumber(urls.length, language) }));
    } catch (uploadError) {
      console.error('Watermarked photo upload failed', uploadError);
      toast.error(errorMessage(uploadError, localizedError('photoUploadError', 'ui')));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return <div className="photo-capture">
    <input ref={inputRef} type="file" accept="image/*" capture="environment" multiple onChange={handleFiles} className="hidden" />
    <button type="button" className="btn btn-dark btn-sm" disabled={uploading} onClick={() => inputRef.current?.click()}>{uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}{uploading ? t('photoUploading') : t('photoCapture')}</button>
    {photos.length ? <div className="photo-row">{photos.map((url, index) => <div key={`${url}-${index}`} className="photo-item"><button type="button" aria-label={t('photoViewLarge', { number: formatNumber(index + 1, language) })} className="photo-open" onClick={() => setZoomUrl(url)}><PhotoImg url={url} alt={t('photoPatrolAlt', { number: formatNumber(index + 1, language) })} className="photo-open-image" /></button><button type="button" aria-label={t('photoDelete')} className="photo-remove" onClick={() => onChange(photos.filter((_, photoIndex) => photoIndex !== index))}><X className="h-3 w-3" /></button></div>)}</div> : null}
    <PhotoZoomDialog url={zoomUrl} alt={t('photoPatrol')} onClose={() => setZoomUrl(null)} />
  </div>;
};

export default PhotoCapture;
