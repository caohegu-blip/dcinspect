import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Injectable, type ExecutionContext } from '@nestjs/common';
import type { I18nResolver } from 'nestjs-i18n';
import type { Request } from 'express';
import { normalizeLocale, type SupportedLocale } from '@shared/locale';

export function resolveRequestLocale(request: Pick<Request, 'headers'>): SupportedLocale {
  const header = request.headers['accept-language'];
  const value = Array.isArray(header) ? header.join(',') : header;
  if (!value) return 'zh';
  const candidates = value.split(',').map((part) => {
    const [tag, ...params] = part.trim().split(';');
    const q = params.find((param) => /^q\s*=/.test(param.trim().toLowerCase()));
    const quality = q ? Number(q.split('=')[1]) : 1;
    return { tag: tag.trim(), quality: Number.isFinite(quality) ? quality : 0 };
  }).filter((candidate) => candidate.quality > 0).sort((a, b) => b.quality - a.quality);
  for (const candidate of candidates) {
    const base = candidate.tag.toLowerCase().split(/[-_]/)[0];
    if (candidate.tag === '*') return 'zh';
    if (base === 'zh' || base === 'th') return normalizeLocale(candidate.tag);
  }
  return 'zh';
}

@Injectable()
export class AcceptLanguageHeaderResolver implements I18nResolver {
  resolve(context: ExecutionContext): SupportedLocale {
    return resolveRequestLocale(context.switchToHttp().getRequest<Request>());
  }
}

export function localePath(): string {
  const modulePath = join(__dirname, '..', 'locales');
  const sourcePath = join(__dirname, '..', '..', 'shared', 'locales');
  const cwdPath = join(process.cwd(), 'shared', 'locales');
  return [modulePath, sourcePath, cwdPath].find((candidate) => existsSync(candidate)) ?? modulePath;
}
