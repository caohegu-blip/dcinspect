import { HttpException, HttpStatus } from '@nestjs/common';

export class LocalizedHttpException extends HttpException {
  constructor(
    public readonly translationKey: string,
    public readonly translationArgs: Record<string, unknown> = {},
    status: HttpStatus,
    code?: string,
  ) {
    super({ message: translationKey, code }, status);
  }
}
