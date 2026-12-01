import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Response, Request } from 'express';
import { I18nService } from 'nestjs-i18n';
import { BusinessException } from '../interfaces/exception.interface';
import { HTTP_STATUS_TO_RESPONSE_CODE_MAP, ResponseCode } from '../constants/api_response_code';
import { ApiErrorResponse } from '../interfaces/api_response.interface';
import { resolveRequestLocale } from '../i18n';

const MESSAGE_KEYS: Record<string, string> = {
  '请先登录': 'errors.authMissing', '登录状态无效': 'errors.authInvalid', '登录状态已过期，请重新登录': 'errors.authExpired', '登录状态已失效': 'errors.authInactive',
  '用户名或密码错误': 'errors.authFailed', '用户名已存在': 'errors.usernameExists', '无操作权限，请联系管理员分配角色': 'errors.forbidden',
  '资源不存在': 'errors.notFound', '机房不存在': 'errors.roomNotFound', '点检项目不存在': 'errors.itemNotFound', '点检模板不存在': 'errors.templateNotFound',
  '巡检计划不存在': 'errors.planNotFound', '任务不存在': 'errors.taskNotFound', '异常单不存在': 'errors.exceptionNotFound', '当前状态不允许此操作': 'errors.conflict',
  '任务已提交': 'errors.taskSubmitted', '异常单状态已变更': 'errors.exceptionStateChanged', '该机房已被巡检计划引用，无法删除': 'errors.roomReferenced',
  '文件上传失败': 'errors.uploadFailed', '仅支持上传图片文件': 'errors.imageOnly', '照片地址格式不正确': 'errors.photoPathInvalid', '照片不存在': 'errors.photoNotFound',
  '操作失败，请重试': 'errors.generic', '无效的任务状态筛选值': 'errors.invalidTaskStatus', '无效的机房筛选值': 'errors.invalidRoomFilter',
  '提交时间起始日期格式应为 YYYY-MM-DD': 'errors.invalidStartDate', '提交时间结束日期格式应为 YYYY-MM-DD': 'errors.invalidEndDate',
  '计划未关联机房，无法生成任务': 'errors.noRooms', '未提供可更新字段': 'errors.noUpdateFields', '提交的点检项与任务快照不一致': 'errors.snapshotMismatch', 'Cron 表达式不合法，需为五段式「分 时 日 月 周」，如 0 9 * * *': 'errors.invalidCron',
};

@Injectable()
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(private readonly i18n: I18nService) {}

  private translate(message: string, request: Request): string {
    const locale = resolveRequestLocale(request);
    const direct = MESSAGE_KEYS[message];
    if (direct) return this.i18n.translate(direct, { lang: locale });
    const result = message.match(/^点检项「(.+)」必须填写检查结果$/);
    if (result) return this.i18n.translate('errors.resultRequired', { lang: locale, args: { name: result[1] } });
    const photo = message.match(/^点检项「(.+)」必须上传照片$/);
    if (photo) return this.i18n.translate('errors.photoRequired', { lang: locale, args: { name: photo[1] } });
    const abnormal = message.match(/^点检项「(.+)」结果为异常，必须填写异常描述$/);
    if (abnormal) return this.i18n.translate('errors.abnormalDescriptionRequired', { lang: locale, args: { name: abnormal[1] } });
    return message;
  }

  private translateValidation(message: unknown, request: Request): string {
    if (typeof message !== 'string') return String(message);
    const translated = this.translate(message, request);
    if (translated !== message) return translated;
    if (/should not be empty|must not be empty/i.test(message) || message.includes('不能为空')) return this.i18n.translate('validation.required', { lang: resolveRequestLocale(request) });
    if (/must be a string|must be an integer|must be a boolean|must be an array|must be a UUID/i.test(message)) return this.i18n.translate('validation.invalid', { lang: resolveRequestLocale(request) });
    return message;
  }

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    if (response.headersSent) return;
    let errorResponse: Omit<ApiErrorResponse, 'httpStatus'>;
    let httpStatus: HttpStatus;
    if (exception instanceof BusinessException) {
      httpStatus = exception.httpStatus;
      errorResponse = { error: { code: exception.code, message: this.translate(exception.message, request), details: exception.details, fieldErrors: exception.fieldErrors, timestamp: Date.now() } };
    } else if (exception instanceof HttpException) {
      httpStatus = exception.getStatus() as HttpStatus;
      const exceptionResponse = exception.getResponse();
      const rawMessage = typeof exceptionResponse === 'object' && exceptionResponse !== null && 'message' in exceptionResponse ? (exceptionResponse as { message?: unknown }).message : exceptionResponse;
      const messages = Array.isArray(rawMessage) ? rawMessage.map((message) => this.translateValidation(message, request)) : this.translateValidation(rawMessage ?? exception.message, request);
      errorResponse = { error: { code: HTTP_STATUS_TO_RESPONSE_CODE_MAP[httpStatus], message: Array.isArray(messages) ? messages.join('; ') : messages, details: typeof exceptionResponse === 'object' ? JSON.stringify(exceptionResponse) : undefined, timestamp: Date.now() } };
    } else if (typeof exception === 'object' && exception !== null && (exception as { code?: unknown }).code === '22P02') {
      httpStatus = HttpStatus.NOT_FOUND;
      errorResponse = { error: { code: ResponseCode.NOT_FOUND, message: this.translate('资源不存在', request), timestamp: Date.now() } };
    } else {
      httpStatus = HttpStatus.INTERNAL_SERVER_ERROR;
      errorResponse = { error: { code: ResponseCode.INTERNAL_ERROR, message: this.i18n.translate('errors.internal', { lang: resolveRequestLocale(request) }), stack: (exception as Error).stack, cause: (exception as Error).cause as string, timestamp: Date.now() } };
    }
    response.status(httpStatus).json(errorResponse);
  }
}
