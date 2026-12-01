import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import type { SaveCheckItemRequest } from '@shared/api.interface';

export class SaveCheckItemDto implements SaveCheckItemRequest {
  @IsString() @MaxLength(50) code!: string; @IsString() @IsNotEmpty() @MaxLength(100) name!: string; @IsString() @IsNotEmpty() @MaxLength(100) nameTh!: string;
  @IsString() @MaxLength(32) category!: string; @IsOptional() @IsString() @MaxLength(100) categoryTh?: string;
  @IsOptional() @IsString() @MaxLength(255) standard?: string; @IsOptional() @IsString() @MaxLength(255) standardTh?: string;
  @IsOptional() @IsString() @MaxLength(64) method?: string; @IsOptional() @IsString() @MaxLength(64) methodTh?: string;
  @IsString() resultType!: 'normal_abnormal' | 'value'; @IsOptional() @IsString() unit?: string; @IsOptional() @IsString() minValue?: string; @IsOptional() @IsString() maxValue?: string;
  @IsBoolean() required!: boolean; @IsString() photoMode!: 'none' | 'optional' | 'required'; @IsInt() photoCount!: number; @IsString() exceptionLevel!: 'normal' | 'important' | 'urgent'; @IsInt() sort!: number; @IsOptional() @IsBoolean() enabled?: boolean;
}
export class UpdateCheckItemDto {
  @IsOptional() @IsString() code?: string; @IsOptional() @IsString() name?: string; @IsOptional() @IsString() nameTh?: string; @IsOptional() @IsString() category?: string; @IsOptional() @IsString() categoryTh?: string;
  @IsOptional() @IsString() standard?: string; @IsOptional() @IsString() standardTh?: string; @IsOptional() @IsString() method?: string; @IsOptional() @IsString() methodTh?: string; @IsOptional() @IsString() resultType?: 'normal_abnormal' | 'value';
  @IsOptional() @IsString() unit?: string; @IsOptional() @IsString() minValue?: string; @IsOptional() @IsString() maxValue?: string; @IsOptional() @IsBoolean() required?: boolean; @IsOptional() @IsString() photoMode?: 'none' | 'optional' | 'required'; @IsOptional() @IsInt() photoCount?: number; @IsOptional() @IsString() exceptionLevel?: 'normal' | 'important' | 'urgent'; @IsOptional() @IsInt() sort?: number; @IsOptional() @IsBoolean() enabled?: boolean;
}
