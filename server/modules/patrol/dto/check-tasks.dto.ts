import {
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import type { ReassignTaskRequest, SubmitTaskRequest, TaskCheckItem } from '@shared/api.interface';

class TaskCheckItemDto implements TaskCheckItem {
  @IsString()
  itemId!: string;

  @IsString()
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  nameTh?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  categoryTh?: string;

  @IsOptional()
  @IsString()
  standardTh?: string;

  @IsOptional()
  @IsString()
  methodTh?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  category!: string;

  @IsOptional()
  @IsString()
  standard!: string;

  @IsOptional()
  @IsString()
  method!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  unit!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  resultType!: string;

  @IsString()
  @MaxLength(16)
  photoMode!: string;

  @IsOptional()
  @IsInt()
  photoCount!: number;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  exceptionLevel!: string;

  @IsOptional()
  @IsInt()
  sort!: number;

  @IsString()
  @MaxLength(16)
  result!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  value!: string;

  @IsOptional()
  @IsString()
  description!: string;

  @IsArray()
  @IsString({ each: true })
  photos!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  remark!: string;
}

export class ReassignTaskDto implements ReassignTaskRequest {
  @IsUUID()
  executorId!: string;
}

export class SubmitTaskDto implements SubmitTaskRequest {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TaskCheckItemDto)
  items!: TaskCheckItem[];
}
