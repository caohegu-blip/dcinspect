import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { axiosForBackend } from '@client/src/api/http';

const cache = new Map<string, string>();
export default function PhotoImg({ url, alt, className = '' }: { url: string; alt: string; className?: string }) {
  const [src, setSrc] = useState(cache.get(url) ?? ''); const [failed, setFailed] = useState(false);
  useEffect(() => { if (cache.has(url)) { setSrc(cache.get(url) ?? ''); setFailed(false); return; } let live = true; setSrc(''); setFailed(false); axiosForBackend.get<Blob>(url, { responseType: 'blob' }).then(({ data }) => { const objectUrl = URL.createObjectURL(data); cache.set(url, objectUrl); if (live) setSrc(objectUrl); }).catch(() => { if (live) setFailed(true); }); return () => { live = false; }; }, [url]);
  if (failed) return <div className={`image-fallback ${className}`}><ImageOff size={20} /></div>;
  if (!src) return <div className={`image-loading ${className}`} />;
  return <img src={src} alt={alt} className={className} />;
}
