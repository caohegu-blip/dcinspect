import { ArrayMinSize, IsArray, IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import type { SavePlanRequest } from '@shared/api.interface';
export class SavePlanDto implements SavePlanRequest {
  @IsString() @IsNotEmpty() @MaxLength(100) name!: string; @IsString() @IsNotEmpty() @MaxLength(100) nameTh!: string; @IsArray() @ArrayMinSize(1) @IsUUID(undefined, { each: true }) roomIds!: string[]; @IsUUID() templateId!: string;
  @IsString() @MaxLength(64) cronExpression!: string; @IsString() @MaxLength(64) executorId!: string; @IsString() @MaxLength(100) executorName!: string; @IsOptional() @IsString() @MaxLength(100) executorNameTh?: string; @IsInt() deadlineHours!: number; @IsOptional() @IsBoolean() enabled?: boolean;
}
export class UpdatePlanDto {
  @IsOptional() @IsString() name?: string; @IsOptional() @IsString() nameTh?: string; @IsOptional() @IsArray() roomIds?: string[]; @IsOptional() @IsUUID() templateId?: string; @IsOptional() @IsString() cronExpression?: string; @IsOptional() @IsString() executorId?: string; @IsOptional() @IsString() executorName?: string; @IsOptional() @IsString() executorNameTh?: string; @IsOptional() @IsInt() deadlineHours?: number; @IsOptional() @IsBoolean() enabled?: boolean;
}
