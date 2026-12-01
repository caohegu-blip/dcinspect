import React, { useMemo, useRef, useState } from 'react';
import { Camera, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { axiosForBackend } from '@client/src/api/http';
import { useAuth } from '@client/src/app/auth';
import PhotoImg from '@client/src/components/inspection/PhotoImg';
import PhotoZoomDialog from '@client/src/components/inspection/PhotoZoomDialog';
import { applyWatermark } from '@client/src/utils/watermark';

interface PhotoCaptureProps {
  roomName: string;
  inspectorName: string;
  photos: string[];
  onChange: (photos: string[]) => void;
}

/** 默认定位：欣旺达一期 */
const DEFAULT_LOCATION = '欣旺达泰国基地';

/** 图片压缩参数 */
const MAX_IMAGE_SIZE = 1600; // 长边最大像素
const JPEG_QUALITY = 0.82; // JPEG 质量
const UPLOAD_CONCURRENCY = 2; // 并发上传数量（手机建议 2，避免内存压力）

const fetchCoords = (): Promise<string | null> => {
  return Promise.resolve(DEFAULT_LOCATION);
};

/**
 * 压缩图片：长边限制到 MAX_IMAGE_SIZE，输出 JPEG。
 * 失败时回退到原文件，保证不影响主流程。
 */
const compressImage = (file: File): Promise<File> => {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/')) {
      resolve(file);
      return;
    }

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
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              resolve(file);
              return;
            }
            const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
            resolve(
              new File([blob], name, {
                type: 'image/jpeg',
                lastModified: Date.now(),
              }),
            );
          },
          'image/jpeg',
          JPEG_QUALITY,
        );
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        console.warn('图片压缩失败，使用原文件', err);
        resolve(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      console.warn('图片解码失败，使用原文件');
      resolve(file);
    };

    img.src = objectUrl;
  });
};

/**
 * 简单并发控制：限制同时执行的任务数量。
 */
const runWithConcurrency = async <T,>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> => {
  let cursor = 0;
  const runnerCount = Math.max(1, Math.min(concurrency, items.length));

  const runners = Array.from({ length: runnerCount }, async () => {
    while (true) {
      const current = cursor;
      cursor += 1;
      if (current >= items.length) return;
      await worker(items[current], current);
    }
  });

  await Promise.all(runners);
};

const PhotoCapture: React.FC<PhotoCaptureProps> = ({
  roomName,
  inspectorName,
  photos,
  onChange,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);
  const { user: profile } = useAuth();

  const inspector = useMemo(() => {
    const name = profile?.name ?? inspectorName ?? '';
    const employeeId = profile?.employeeId;
    return employeeId ? `${name}-${employeeId}` : name;
  }, [profile, inspectorName]);

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    if (!roomName.trim()) {
      toast.error('缺少机房信息，无法上传照片');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setUploading(true);

    try {
      const coords = await fetchCoords();

      // 结果数组按索引写入，保证顺序与选择顺序一致
      const urls: string[] = new Array(files.length).fill('');

      await runWithConcurrency(files, UPLOAD_CONCURRENCY, async (file, index) => {
        // 1. 先压缩，减小上传体积
        const compressed = await compressImage(file);

        // 2. 打水印
        const watermarked = await applyWatermark(compressed, {
          inspector,
          coords,
        });

        // 3. 上传到本地文件服务
        const form = new FormData();
        form.append('file', watermarked);
        const { data } = await axiosForBackend.post<{ url: string }>('/api/files', form);
        if (!data?.url) throw new Error('照片上传失败');
        urls[index] = data.url;
      });

      onChange([...photos, ...urls]);
      toast.success(`已上传 ${urls.length} 张水印照片`);
    } catch (err) {
      console.error('水印照片上传失败', err);
      toast.error('水印照片上传失败，请重试');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const removePhoto = (index: number) => {
    onChange(photos.filter((_: string, i: number) => i !== index));
  };

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        onChange={handleFiles}
        className="hidden"
      />
      <button
        type="button"
        className="btn btn-dark btn-sm"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
      >
        {uploading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Camera className="h-4 w-4" />
        )}
        {uploading ? '处理上传中…' : '拍照（自动水印）'}
      </button>

      {photos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {photos.map((url: string, index: number) => (
            <div key={`${url}-${index}`} className="group relative">
              <button
                type="button"
                aria-label={`查看巡检照片 ${index + 1} 大图`}
                className="h-20 w-20 overflow-hidden rounded-md border"
                onClick={() => setZoomUrl(url)}
              >
                <PhotoImg
                  url={url}
                  alt={`巡检照片 ${index + 1}`}
                  className="h-full w-full object-cover"
                />
              </button>
              <button
                type="button"
                aria-label="删除照片"
                className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100"
                onClick={() => removePhoto(index)}
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <PhotoZoomDialog
        url={zoomUrl}
        alt="巡检照片"
        onClose={() => setZoomUrl(null)}
      />
    </div>
  );
};

export default PhotoCapture;