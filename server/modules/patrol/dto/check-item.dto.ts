import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import type { SaveCheckItemRequest } from '@shared/api.interface';

export class SaveCheckItemDto implements SaveCheckItemRequest {
  @IsString()
  @MaxLength(50)
  code!: string;

  @IsString()
  @MaxLength(100)
  name!: string;

  @IsString()
  @MaxLength(32)
  category!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  standard?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  method?: string;

  @IsString()
  @IsIn(['normal_abnormal', 'value'])
  resultType!: 'normal_abnormal' | 'value';

  @IsOptional()
  @IsString()
  @MaxLength(16)
  unit?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  minValue?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  maxValue?: string;

  @IsBoolean()
  required!: boolean;

  @IsString()
  @IsIn(['none', 'optional', 'required'])
  photoMode!: 'none' | 'optional' | 'required';

  @IsInt()
  photoCount!: number;

  @IsString()
  @IsIn(['normal', 'important', 'urgent'])
  exceptionLevel!: 'normal' | 'important' | 'urgent';

  @IsInt()
  sort!: number;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class UpdateCheckItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  standard?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  method?: string;

  @IsOptional()
  @IsString()
  @IsIn(['normal_abnormal', 'value'])
  resultType?: 'normal_abnormal' | 'value';

  @IsOptional()
  @IsString()
  @MaxLength(16)
  unit?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  minValue?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  maxValue?: string;

  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @IsOptional()
  @IsString()
  @IsIn(['none', 'optional', 'required'])
  photoMode?: 'none' | 'optional' | 'required';

  @IsOptional()
  @IsInt()
  photoCount?: number;

  @IsOptional()
  @IsString()
  @IsIn(['normal', 'important', 'urgent'])
  exceptionLevel?: 'normal' | 'important' | 'urgent';

  @IsOptional()
  @IsInt()
  sort?: number;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}
