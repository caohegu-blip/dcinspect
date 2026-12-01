import { IsArray, IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import type { SaveTemplateRequest } from '@shared/api.interface';
export class SaveTemplateDto implements SaveTemplateRequest {
  @IsString() @IsNotEmpty() @MaxLength(100) name!: string; @IsString() @IsNotEmpty() @MaxLength(100) nameTh!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string; @IsOptional() @IsString() @MaxLength(1000) descriptionTh?: string;
  @IsArray() @IsUUID('all', { each: true }) itemIds!: string[]; @IsOptional() @IsBoolean() enabled?: boolean;
}
export class UpdateTemplateDto {
  @IsOptional() @IsString() name?: string; @IsOptional() @IsString() nameTh?: string; @IsOptional() @IsString() description?: string; @IsOptional() @IsString() descriptionTh?: string; @IsOptional() @IsArray() itemIds?: string[]; @IsOptional() @IsBoolean() enabled?: boolean;
}
