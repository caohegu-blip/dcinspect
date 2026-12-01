import { Modal } from '@client/src/components/Modal';
import PhotoImg from './PhotoImg';
export default function PhotoZoomDialog({ url, alt, onClose }: { url: string | null; alt: string; onClose: () => void }) {
  return <Modal open={url !== null} title={alt} onClose={onClose}>{url ? <PhotoImg url={url} alt={alt} className="zoom-image" /> : null}</Modal>;
}
