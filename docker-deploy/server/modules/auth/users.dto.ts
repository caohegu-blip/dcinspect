import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import type { LocalRole } from './auth.service';

const IDENTIFIER_PATTERN = /^[A-Za-z0-9._-]+$/;

export class CreateUserDto {
  @IsString() @IsNotEmpty() @MaxLength(50) @Matches(IDENTIFIER_PATTERN)
  username!: string;

  @IsString() @IsNotEmpty() @MaxLength(50) @Matches(IDENTIFIER_PATTERN)
  employeeId!: string;

  @IsString() @IsNotEmpty() @Matches(/\S/u) @MaxLength(100)
  name!: string;

  @IsString() @IsNotEmpty() @Matches(/\S/u) @MaxLength(100)
  nameTh!: string;

  @IsString() @IsIn(['admin', 'inspector'])
  role!: LocalRole;
}

export class UpdateUserDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(50) @Matches(IDENTIFIER_PATTERN)
  employeeId?: string;

  @IsOptional() @IsString() @IsNotEmpty() @Matches(/\S/u) @MaxLength(100)
  name?: string;

  @IsOptional() @IsString() @IsNotEmpty() @Matches(/\S/u) @MaxLength(100)
  nameTh?: string;

  @IsOptional() @IsString() @IsIn(['admin', 'inspector'])
  role?: LocalRole;

  @IsOptional() @IsBoolean()
  enabled?: boolean;
}

export class ChangePasswordDto {
  @IsString() @IsNotEmpty() @MaxLength(128)
  currentPassword!: string;

  @IsString() @IsNotEmpty() @MaxLength(128)
  newPassword!: string;
}
