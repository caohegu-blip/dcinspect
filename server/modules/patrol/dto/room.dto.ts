import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import type { CreateRoomRequest, UpdateRoomRequest } from '@shared/api.interface';

export class SaveRoomDto implements CreateRoomRequest {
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

export class UpdateRoomDto implements UpdateRoomRequest {
  @IsOptional() @IsString() @MaxLength(50) code?: string;
  @IsOptional() @IsString() @MaxLength(100) name?: string;
  @IsOptional() @IsString() @MaxLength(100) nameTh?: string | null;
  @IsOptional() @IsString() @MaxLength(255) address?: string | null;
  @IsOptional() @IsString() @MaxLength(255) addressTh?: string | null;
  @IsOptional() @IsString() @MaxLength(32) lat?: string | null;
  @IsOptional() @IsString() @MaxLength(32) lng?: string | null;
  @IsOptional() @IsString() @MaxLength(64) ownerId?: string | null;
  @IsOptional() @IsString() @MaxLength(100) ownerName?: string | null;
  @IsOptional() @IsString() @MaxLength(100) ownerNameTh?: string | null;
  @IsOptional() @IsBoolean() enabled?: boolean;
}
