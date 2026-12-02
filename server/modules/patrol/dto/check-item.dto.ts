import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import type { CreateCheckItemRequest, UpdateCheckItemRequest } from '@shared/api.interface';

export class SaveCheckItemDto implements CreateCheckItemRequest {
  @IsString() @MaxLength(50) code!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) name!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) nameTh!: string;
  @IsString() @MaxLength(32) category!: string;
  @IsOptional() @IsString() @MaxLength(100) categoryTh?: string;
  @IsOptional() @IsString() @MaxLength(255) standard?: string;
  @IsOptional() @IsString() @MaxLength(255) standardTh?: string;
  @IsOptional() @IsString() @MaxLength(64) method?: string;
  @IsOptional() @IsString() @MaxLength(64) methodTh?: string;
  @IsString() @IsIn(['normal_abnormal', 'value']) resultType!: 'normal_abnormal' | 'value';
  @IsOptional() @IsString() @MaxLength(64) unit?: string;
  @IsOptional() @IsString() @MaxLength(32) minValue?: string;
  @IsOptional() @IsString() @MaxLength(32) maxValue?: string;
  @IsBoolean() required!: boolean;
  @IsString() @IsIn(['none', 'optional', 'required']) photoMode!: 'none' | 'optional' | 'required';
  @IsInt() photoCount!: number;
  @IsString() @IsIn(['normal', 'important', 'urgent']) exceptionLevel!: 'normal' | 'important' | 'urgent';
  @IsInt() sort!: number;
  @IsOptional() @IsBoolean() enabled?: boolean;
}

export class UpdateCheckItemDto implements UpdateCheckItemRequest {
  @IsOptional() @IsString() @MaxLength(50) code?: string;
  @IsOptional() @IsString() @MaxLength(100) name?: string;
  @IsOptional() @IsString() @MaxLength(100) nameTh?: string | null;
  @IsOptional() @IsString() @MaxLength(32) category?: string;
  @IsOptional() @IsString() @MaxLength(100) categoryTh?: string | null;
  @IsOptional() @IsString() @MaxLength(255) standard?: string | null;
  @IsOptional() @IsString() @MaxLength(255) standardTh?: string | null;
  @IsOptional() @IsString() @MaxLength(64) method?: string | null;
  @IsOptional() @IsString() @MaxLength(64) methodTh?: string | null;
  @IsOptional() @IsString() @IsIn(['normal_abnormal', 'value']) resultType?: 'normal_abnormal' | 'value';
  @IsOptional() @IsString() @MaxLength(64) unit?: string | null;
  @IsOptional() @IsString() @MaxLength(32) minValue?: string | null;
  @IsOptional() @IsString() @MaxLength(32) maxValue?: string | null;
  @IsOptional() @IsBoolean() required?: boolean;
  @IsOptional() @IsString() @IsIn(['none', 'optional', 'required']) photoMode?: 'none' | 'optional' | 'required';
  @IsOptional() @IsInt() photoCount?: number;
  @IsOptional() @IsString() @IsIn(['normal', 'important', 'urgent']) exceptionLevel?: 'normal' | 'important' | 'urgent';
  @IsOptional() @IsInt() sort?: number;
  @IsOptional() @IsBoolean() enabled?: boolean;
}
