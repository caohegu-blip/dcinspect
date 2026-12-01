import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import type { SaveRoomRequest } from '@shared/api.interface';

export class SaveRoomDto implements SaveRoomRequest {
  @IsString() @MaxLength(50) code!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) name!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) nameTh!: string;
  @IsOptional() @IsString() @MaxLength(255) address?: string;
  @IsOptional() @IsString() @MaxLength(255) addressTh?: string;
  @IsOptional() @IsString() @MaxLength(32) lat?: string;
  @IsOptional() @IsString() @MaxLength(32) lng?: string;
  @IsOptional() @IsString() @MaxLength(64) ownerId?: string;
  @IsOptional() @IsString() @MaxLength(100) ownerName?: string;
  @IsOptional() @IsString() @MaxLength(100) ownerNameTh?: string;
  @IsOptional() @IsBoolean() enabled?: boolean;
}

export class UpdateRoomDto {
  @IsOptional() @IsString() @MaxLength(50) code?: string;
  @IsOptional() @IsString() @MaxLength(100) name?: string;
  @IsOptional() @IsString() @MaxLength(100) nameTh?: string;
  @IsOptional() @IsString() @MaxLength(255) address?: string;
  @IsOptional() @IsString() @MaxLength(255) addressTh?: string;
  @IsOptional() @IsString() @MaxLength(32) lat?: string;
  @IsOptional() @IsString() @MaxLength(32) lng?: string;
  @IsOptional() @IsString() @MaxLength(64) ownerId?: string;
  @IsOptional() @IsString() @MaxLength(100) ownerName?: string;
  @IsOptional() @IsString() @MaxLength(100) ownerNameTh?: string;
  @IsOptional() @IsBoolean() enabled?: boolean;
}
