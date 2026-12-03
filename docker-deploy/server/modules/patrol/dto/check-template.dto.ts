import { IsArray, IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import type { CreateTemplateRequest, UpdateTemplateRequest } from '@shared/api.interface';

export class SaveTemplateDto implements CreateTemplateRequest {
  @IsString() @IsNotEmpty() @MaxLength(100) name!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) nameTh!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsString() @MaxLength(1000) descriptionTh?: string;
  @IsArray() @IsUUID('all', { each: true }) itemIds!: string[];
  @IsOptional() @IsBoolean() enabled?: boolean;
}

export class UpdateTemplateDto implements UpdateTemplateRequest {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() nameTh?: string | null;
  @IsOptional() @IsString() description?: string | null;
  @IsOptional() @IsString() descriptionTh?: string | null;
  @IsOptional() @IsArray() @IsUUID('all', { each: true }) itemIds?: string[];
  @IsOptional() @IsBoolean() enabled?: boolean;
}
