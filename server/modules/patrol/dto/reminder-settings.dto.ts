import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class SaveReminderSettingsDto {
  @IsBoolean()
  enabled!: boolean;

  @IsOptional() @IsString() @MaxLength(2048)
  webhook?: string;

  @IsOptional() @IsString() @MaxLength(2048)
  publicUrl?: string;
}
