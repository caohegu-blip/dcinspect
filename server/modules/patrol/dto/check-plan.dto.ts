import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import type { SavePlanRequest } from '@shared/api.interface';

export class SavePlanDto implements SavePlanRequest {
  @IsString()
  @MaxLength(100)
  name!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsUUID(undefined, { each: true })
  roomIds!: string[];

  @IsUUID()
  templateId!: string;

  @IsString()
  @MaxLength(64)
  cronExpression!: string;

  @IsString()
  @MaxLength(64)
  executorId!: string;

  @IsString()
  @MaxLength(100)
  executorName!: string;

  @IsInt()
  deadlineHours!: number;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class UpdatePlanDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID(undefined, { each: true })
  roomIds?: string[];

  @IsOptional()
  @IsUUID()
  templateId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  cronExpression?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  executorId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  executorName?: string;

  @IsOptional()
  @IsInt()
  deadlineHours?: number;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}
