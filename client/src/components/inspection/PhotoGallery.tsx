import { useReducer } from 'react';
import { useTranslation } from 'react-i18next';
import PhotoImg from './PhotoImg';
import PhotoZoomDialog from './PhotoZoomDialog';

export type PhotoGalleryAction =
  | { type: 'open'; index: number }
  | { type: 'close' };

export function photoGalleryReducer(_activeIndex: number | null, action: PhotoGalleryAction): number | null {
  return action.type === 'open' ? action.index : null;
}

export default function PhotoGallery({ photos, label }: { photos: string[]; label: string }) {
  const { t } = useTranslation('ui');
  const [activeIndex, dispatch] = useReducer(photoGalleryReducer, null);
  const activeUrl = activeIndex === null ? null : photos[activeIndex] ?? null;
  const zoomTitle = activeIndex === null
    ? label
    : t('photoGalleryTitle', { label, number: activeIndex + 1 });

  if (photos.length === 0) return null;
  return <>
    <div className="photo-row">
      {photos.map((url, index) => {
        const alt = t('photoGalleryAlt', { label, number: index + 1 });
        const view = t('photoGalleryView', { label, number: index + 1 });
        return <button
          type="button"
          key={`${url}-${index}`}
          className="photo-open"
          aria-label={view}
          title={view}
          onClick={() => dispatch({ type: 'open', index })}
        >
          <PhotoImg url={url} alt={alt} className="photo-open-image" />
        </button>;
      })}
    </div>
    <PhotoZoomDialog url={activeUrl} alt={zoomTitle} onClose={() => dispatch({ type: 'close' })} />
  </>;
}
