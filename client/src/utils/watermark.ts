import type { SupportedLocale } from '@shared/locale';
import zhUi from '@shared/locales/zh/ui.json';
import thUi from '@shared/locales/th/ui.json';
import { formatWeekday, watermarkDate } from './format-locale';

export interface WatermarkInfo {
  inspector: string;
  coords: string | null;
}

const MAX_DIMENSION = 1440;
const labels = { zh: zhUi, th: thUi } as const;

export function buildWatermarkLines(info: WatermarkInfo, language: SupportedLocale, at = new Date()): string[] {
  const text = labels[language];
  return [
    `${text.watermarkInspector}${language === 'zh' ? '：' : ': '}${info.inspector || text.watermarkUnknown}`,
    `${text.watermarkTime}${language === 'zh' ? '：' : ': '}${watermarkDate(at, language)} ${formatWeekday(at, language)}`,
    `${text.watermarkLocation}${language === 'zh' ? '：' : ': '}${info.coords ?? text.watermarkNoLocation}`,
  ];
}

async function loadImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      // Fall back to an HTML image when ImageBitmap is unavailable.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function applyWatermark(file: File, info: WatermarkInfo, language: SupportedLocale): Promise<File> {
  const image = await loadImage(file);
  const source = image instanceof HTMLImageElement
    ? { width: image.naturalWidth, height: image.naturalHeight }
    : { width: image.width, height: image.height };
  const scale = Math.min(1, MAX_DIMENSION / Math.max(source.width, source.height));
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(labels[language].watermarkCanvasError);
  ctx.drawImage(image, 0, 0, width, height);

  const lines = buildWatermarkLines(info, language);
  const fontSize = Math.max(16, Math.round(width / 32));
  const lineHeight = Math.round(fontSize * 1.6);
  const padding = Math.round(fontSize * 0.7);
  ctx.font = `500 ${fontSize}px "Noto Sans Thai", Tahoma, "PingFang SC", "Microsoft YaHei", sans-serif`;

  let maxTextWidth = 0;
  for (const line of lines) maxTextWidth = Math.max(maxTextWidth, ctx.measureText(line).width);
  const barWidth = Math.min(width, Math.round(maxTextWidth + padding * 2));
  const barHeight = lines.length * lineHeight + padding * 2 - lineHeight / 2;
  const barY = height - barHeight;
  const gradient = ctx.createLinearGradient(0, barY, 0, height);
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
  gradient.addColorStop(0.25, 'rgba(0, 0, 0, 0.55)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0.65)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, barY, barWidth, barHeight);
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = Math.max(2, Math.round(fontSize / 8));
  ctx.textBaseline = 'middle';
  lines.forEach((line, index) => ctx.fillText(line, padding, barY + padding + lineHeight * index + lineHeight / 4));

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!blob) throw new Error(labels[language].watermarkGenerateError);
  return new File([blob], `patrol-${Date.now()}.jpg`, { type: 'image/jpeg' });
}
