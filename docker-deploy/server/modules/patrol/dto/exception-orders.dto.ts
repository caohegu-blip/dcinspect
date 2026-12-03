import {
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import type {
  AcceptExceptionRequest,
  DispatchExceptionRequest,
  HandleExceptionRequest,
} from '@shared/api.interface';

export class DispatchExceptionDto implements DispatchExceptionRequest {
  @IsUUID()
  handlerId!: string;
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
