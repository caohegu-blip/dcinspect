import { Body, Controller, Get, Post, Put } from '@nestjs/common';
import { CanRole, NeedLogin } from '../auth/auth.decorators';
import { FeishuTaskReminderService } from './task-reminders.service';
import { SaveReminderSettingsDto } from './dto/reminder-settings.dto';

@NeedLogin()
@CanRole(['admin'])
@Controller('api/reminder-settings')
export class ReminderSettingsController {
  constructor(private readonly reminders: FeishuTaskReminderService) {}

  @Get()
  getSettings(): ReturnType<FeishuTaskReminderService['getSettings']> {
    return this.reminders.getSettings();
  }

  @Put()
  save(@Body() dto: SaveReminderSettingsDto): ReturnType<FeishuTaskReminderService['getSettings']> {
    return this.reminders.saveSettings(dto);
  }

  @Post('test')
  sendTest(): Promise<{ sent: true }> {
    return this.reminders.sendTest();
  }
}
