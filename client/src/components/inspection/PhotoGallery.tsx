import { useReducer } from 'react';
import { useTranslation } from 'react-i18next';
import PhotoImg from './PhotoImg';
import PhotoZoomDialog from './PhotoZoomDialog';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import { formatNumber } from '@client/src/utils/format-locale';

export type PhotoGalleryAction =
  | { type: 'open'; index: number }
  | { type: 'close' };

export function photoGalleryReducer(_activeIndex: number | null, action: PhotoGalleryAction): number | null {
  return action.type === 'open' ? action.index : null;
}

export default function PhotoGallery({ photos, label }: { photos: string[]; label: string }) {
  const { t } = useTranslation('ui');
  const { language } = useLocalizedField();
  const [activeIndex, dispatch] = useReducer(photoGalleryReducer, null);
  const activeUrl = activeIndex === null ? null : photos[activeIndex] ?? null;
  const zoomTitle = activeIndex === null
    ? label
    : t('photoGalleryTitle', { label, number: formatNumber(activeIndex + 1, language) });

  if (photos.length === 0) return null;
  return <>
    <div className="photo-row">
      {photos.map((url, index) => {
        const number = formatNumber(index + 1, language);
        const alt = t('photoGalleryAlt', { label, number });
        const view = t('photoGalleryView', { label, number });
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
