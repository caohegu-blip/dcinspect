import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { Response, Request } from 'express';
import { I18nService } from 'nestjs-i18n';
import { BusinessException } from '../interfaces/exception.interface';
import { HTTP_STATUS_TO_RESPONSE_CODE_MAP, ResponseCode } from '../constants/api_response_code';
import { ApiErrorResponse } from '../interfaces/api_response.interface';
import { resolveRequestLocale } from '../i18n';
import { LocalizedHttpException } from '../interfaces/localized-exception';

const FALLBACK_KEYS: Record<string, string> = {
  '请先登录':'errors.authMissing','登录状态无效':'errors.authInvalid','登录状态已过期，请重新登录':'errors.authExpired','登录状态已失效':'errors.authInactive','用户名或密码错误':'errors.authFailed','用户名已存在':'errors.usernameExists','无操作权限，请联系管理员分配角色':'errors.forbidden','资源不存在':'errors.notFound','机房不存在':'errors.roomNotFound','点检项目不存在':'errors.itemNotFound','点检模板不存在':'errors.templateNotFound','巡检计划不存在':'errors.planNotFound','任务不存在':'errors.taskNotFound','异常单不存在':'errors.exceptionNotFound','当前状态不允许此操作':'errors.conflict','任务已提交':'errors.taskSubmitted','异常单状态已变更':'errors.exceptionStateChanged','该机房已被巡检计划引用，无法删除':'errors.roomReferenced','文件上传失败':'errors.uploadFailed','仅支持上传图片文件':'errors.imageOnly','照片地址格式不正确':'errors.photoPathInvalid','照片不存在':'errors.photoNotFound','操作失败，请重试':'errors.generic','无效的任务状态筛选值':'errors.invalidTaskStatus','无效的机房筛选值':'errors.invalidRoomFilter','提交时间起始日期格式应为 YYYY-MM-DD':'errors.invalidStartDate','提交时间结束日期格式应为 YYYY-MM-DD':'errors.invalidEndDate','计划未关联机房，无法生成任务':'errors.noRooms','至少关联一个机房':'errors.roomsRequired','未提供可更新字段':'errors.noUpdateFields','提交的点检项与任务快照不一致':'errors.snapshotMismatch','Cron 表达式不合法，需为五段式「分 时 日 月 周」，如 0 9 * * *':'errors.invalidCron','异常单当前状态不是待处理，无法派单':'errors.exceptionNotOpen','异常单当前状态不是处理中，无法提交整改':'errors.exceptionNotProcessing','异常单当前状态不是待验收，无法验收':'errors.exceptionNotChecking'
};

@Injectable()
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('GlobalExceptionFilter');
  constructor(private readonly i18n: I18nService) {}

  private t(key: string, request: Request, args: Record<string, unknown> = {}): string {
    return this.i18n.translate(key, { lang: resolveRequestLocale(request), args });
  }

  private message(message: string, request: Request): string {
    const key = FALLBACK_KEYS[message];
    if (key) return this.t(key, request);
    return message;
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
    if (exception instanceof LocalizedHttpException) {
      status = exception.getStatus() as HttpStatus;
      code = (exception.getResponse() as any).code ?? HTTP_STATUS_TO_RESPONSE_CODE_MAP[status];
      message = this.t(exception.translationKey, request, exception.translationArgs);
    } else if (exception instanceof BusinessException) {
      status = exception.httpStatus;
      code = exception.code;
      message = this.message(exception.message, request);
    } else if (exception instanceof HttpException) {
      status = exception.getStatus() as HttpStatus;
      code = HTTP_STATUS_TO_RESPONSE_CODE_MAP[status];
      const raw = exception.getResponse();
      const rawMessage = typeof raw === 'object' && raw !== null ? (raw as any).message : raw;
      if (Array.isArray(rawMessage) && rawMessage.some((item) => item && typeof item === 'object' && ('constraints' in item || 'children' in item))) {
        fieldErrors = this.validationErrors(rawMessage, request);
        message = fieldErrors.map((item) => item.message).join('; ') || this.t('validation.invalid', request);
      } else if (Array.isArray(rawMessage)) {
        message = rawMessage.map((item) => this.message(String(item), request)).join('; ');
      } else {
        message = this.message(String(rawMessage ?? exception.message), request);
      }
    } else if ((exception as any)?.name === 'MulterError' || (exception as any)?.code === 'LIMIT_FILE_SIZE') {
      status = HttpStatus.BAD_REQUEST;
      code = HTTP_STATUS_TO_RESPONSE_CODE_MAP[status];
      message = this.t((exception as any).code === 'LIMIT_FILE_SIZE' ? 'errors.fileTooLarge' : 'errors.uploadFailed', request);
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
