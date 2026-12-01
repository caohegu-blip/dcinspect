import {
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import type {
  AcceptExceptionRequest,
  DispatchExceptionRequest,
  HandleExceptionRequest,
} from '@shared/api.interface';

export class DispatchExceptionDto implements DispatchExceptionRequest {
  @IsString()
  @MaxLength(64)
  handlerId!: string;

  @IsString()
  @MaxLength(100)
  handlerName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  handlerNameTh?: string;
}

export class HandleExceptionDto implements HandleExceptionRequest {
  @IsString()
  @MaxLength(2000)
  handleNote!: string;

  @IsArray()
  @IsString({ each: true })
  handlePhotos!: string[];
}

export class AcceptExceptionDto implements AcceptExceptionRequest {
  @IsBoolean()
  accepted!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  acceptNote?: string;
}
