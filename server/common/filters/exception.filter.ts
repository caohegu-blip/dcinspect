import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { Response, Request } from 'express';
import { I18nService } from 'nestjs-i18n';
import { HTTP_STATUS_TO_RESPONSE_CODE_MAP, ResponseCode } from '../constants/api_response_code';
import { ApiErrorResponse } from '../interfaces/api_response.interface';
import { resolveRequestLocale } from '../i18n';
import { LocalizedHttpException } from '../interfaces/localized-exception';

const FRAMEWORK_HTTP_ERROR_KEYS: Readonly<Partial<Record<HttpStatus, string>>> = {
  [HttpStatus.BAD_REQUEST]: 'errors.badRequest',
  [HttpStatus.UNAUTHORIZED]: 'errors.authInvalid',
  [HttpStatus.FORBIDDEN]: 'errors.forbidden',
  [HttpStatus.NOT_FOUND]: 'errors.routeNotFound',
  [HttpStatus.METHOD_NOT_ALLOWED]: 'errors.badRequest',
  [HttpStatus.NOT_ACCEPTABLE]: 'errors.badRequest',
  [HttpStatus.REQUEST_TIMEOUT]: 'errors.badRequest',
  [HttpStatus.CONFLICT]: 'errors.conflict',
  [HttpStatus.GONE]: 'errors.routeNotFound',
  [HttpStatus.PRECONDITION_FAILED]: 'errors.badRequest',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: 'errors.badRequest',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'errors.badRequest',
  [HttpStatus.TOO_MANY_REQUESTS]: 'errors.generic',
  [HttpStatus.INTERNAL_SERVER_ERROR]: 'errors.internal',
  [HttpStatus.NOT_IMPLEMENTED]: 'errors.internal',
  [HttpStatus.BAD_GATEWAY]: 'errors.internal',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'errors.internal',
  [HttpStatus.GATEWAY_TIMEOUT]: 'errors.internal',
};

function frameworkErrorKey(status: HttpStatus): string {
  return FRAMEWORK_HTTP_ERROR_KEYS[status] ??
    (status >= HttpStatus.INTERNAL_SERVER_ERROR ? 'errors.internal' : 'errors.badRequest');
}

function responseCodeForStatus(status: HttpStatus): ResponseCode {
  return HTTP_STATUS_TO_RESPONSE_CODE_MAP[status] ??
    (status >= HttpStatus.INTERNAL_SERVER_ERROR ? ResponseCode.INTERNAL_ERROR : ResponseCode.BAD_REQUEST);
}

@Injectable()
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('GlobalExceptionFilter');
  constructor(private readonly i18n: I18nService) {}

  private t(key: string, request: Request, args: Record<string, unknown> = {}): string {
    return this.i18n.translate(key, { lang: resolveRequestLocale(request), args });
  }

  private validationErrors(value: unknown, request: Request): Array<{ property: string; constraint: string; message: string }> {
    const output: Array<{ property: string; constraint: string; message: string }> = [];
    const visit = (error: any, parent = '') => {
      if (!error || typeof error !== 'object') return;
      const property = parent ? `${parent}.${error.property ?? ''}` : String(error.property ?? '');
      for (const [constraint, raw] of Object.entries(error.constraints ?? {})) {
        const rawText = String(raw);
        const args: Record<string, unknown> = { field: property, value: error.value };
        const max = rawText.match(/(?:max(?:imum)? length|length must not exceed|equal to)\D*(\d+)/i);
        const min = rawText.match(/(?:at least|minimum size|\bmin\b)\s*(\d+)/i);
        if (max) args.max = Number(max[1]);
        if (min) args.min = Number(min[1]);
        const keyConstraint = constraint === 'isUUID' ? 'isUuid' : constraint;
        const key = `validation.${keyConstraint}`;
        const translated = String(this.i18n.translate(key, { lang: resolveRequestLocale(request), args, defaultValue: this.i18n.translate('validation.invalid', { lang: resolveRequestLocale(request), args }) }));
        output.push({ property, constraint, message: translated });
      }
      for (const child of error.children ?? []) visit(child, property);
    };
    for (const error of Array.isArray(value) ? value : []) visit(error);
    return output;
  }

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const request = host.switchToHttp().getRequest<Request>();
    if (response.headersSent) return;
    let status: HttpStatus = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = ResponseCode.INTERNAL_ERROR;
    let message = this.t('errors.internal', request);
    let fieldErrors: Array<{ property: string; constraint: string; message: string }> | undefined;
    if ((exception as any)?.name === 'MulterError' || (exception as any)?.code === 'LIMIT_FILE_SIZE') {
      status = HttpStatus.BAD_REQUEST;
      code = HTTP_STATUS_TO_RESPONSE_CODE_MAP[status];
      message = this.t((exception as any).code === 'LIMIT_FILE_SIZE' ? 'errors.fileTooLarge' : 'errors.uploadFailed', request);
    } else if (exception instanceof LocalizedHttpException) {
      status = exception.getStatus() as HttpStatus;
      code = (exception.getResponse() as any).code ?? HTTP_STATUS_TO_RESPONSE_CODE_MAP[status];
      message = this.t(exception.translationKey, request, exception.translationArgs);
    } else if (exception instanceof HttpException && exception.getStatus() === HttpStatus.PAYLOAD_TOO_LARGE) {
      status = HttpStatus.BAD_REQUEST;
      code = HTTP_STATUS_TO_RESPONSE_CODE_MAP[status];
      message = this.t('errors.fileTooLarge', request);
    } else if (exception instanceof HttpException) {
      status = exception.getStatus() as HttpStatus;
      code = responseCodeForStatus(status);
      const raw = exception.getResponse();
      const rawMessage = typeof raw === 'object' && raw !== null ? (raw as any).message : raw;
      if (Array.isArray(rawMessage) && rawMessage.some((item) => item && typeof item === 'object' && ('constraints' in item || 'children' in item))) {
        fieldErrors = this.validationErrors(rawMessage, request);
        message = fieldErrors.map((item) => item.message).join('; ') || this.t('validation.invalid', request);
      } else {
        message = this.t(frameworkErrorKey(status), request);
      }
    } else if (typeof exception === 'object' && exception !== null && (exception as any).code === '22P02') {
      status = HttpStatus.NOT_FOUND;
      code = ResponseCode.NOT_FOUND;
      message = this.t('errors.notFound', request);
    } else {
      const stack = exception instanceof Error ? exception.stack?.replace(/^.*$/m, `${exception.name}`) : undefined;
      this.logger.error('Unhandled HTTP exception', stack);
    }
    const body: any = { error: { code, message, timestamp: Date.now() } };
    if (fieldErrors?.length) body.error.fieldErrors = fieldErrors;
    response.status(status).json(body as ApiErrorResponse);
  }
}
