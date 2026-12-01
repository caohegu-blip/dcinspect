import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import PhotoGallery, { photoGalleryReducer } from './PhotoGallery';
import { changeLanguage, i18n, i18nReady } from '../../i18n';

vi.mock('./PhotoImg', () => ({
  default: ({ alt, className }: { alt: string; className: string }) => createElement('img', { alt, className }),
}));
vi.mock('./PhotoZoomDialog', () => ({
  default: () => null,
}));

describe('PhotoGallery', () => {
  it('opens a selected photo and closes the zoom state', () => {
    const opened = photoGalleryReducer(null, { type: 'open', index: 1 });
    expect(opened).toBe(1);
    expect(photoGalleryReducer(opened, { type: 'close' })).toBeNull();
  });

  it.each([
    ['zh', '现场照片'],
    ['th', 'ภาพถ่ายหน้างาน'],
  ])('renders localized alt, title, and aria text in %s', async (language, label) => {
    await i18nReady;
    await changeLanguage(language);
    const html = renderToStaticMarkup(createElement(PhotoGallery, { photos: ['/api/files/one.jpg'], label }));
    const viewText = i18n.t('photoGalleryView', { ns: 'ui', label, number: 1 });
    const altText = i18n.t('photoGalleryAlt', { ns: 'ui', label, number: 1 });
    expect(html).toContain(`aria-label="${viewText}"`);
    expect(html).toContain(`title="${viewText}"`);
    expect(html).toContain(`alt="${altText}"`);
  });

  it('is used for readonly task photos and both exception photo sets', () => {
    const taskSource = readFileSync(resolve(__dirname, '../../pages/TaskExecute/index.tsx'), 'utf8');
    const exceptionSource = readFileSync(resolve(__dirname, '../../pages/Exceptions/index.tsx'), 'utf8');
    expect(taskSource).toMatch(/readOnly[\s\S]*?<PhotoGallery/);
    expect(exceptionSource.match(/<PhotoGallery/g)).toHaveLength(2);
  });
});
