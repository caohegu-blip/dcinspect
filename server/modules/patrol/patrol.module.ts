import { Module } from '@nestjs/common';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';
import { CheckItemsController } from './check-items.controller';
import { CheckItemsService } from './check-items.service';
import { CheckTemplatesController } from './check-templates.controller';
import { CheckTemplatesService } from './check-templates.service';
import { CheckPlansController } from './check-plans.controller';
import { CheckPlansService } from './check-plans.service';
import { CheckTasksController } from './check-tasks.controller';
import { CheckTasksService } from './check-tasks.service';
import { ExceptionsController } from './exceptions.controller';
import { ExceptionOrdersService } from './exception-orders.service';
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';
import { PatrolAutomationService } from './patrol.automation';
import { FeishuTaskReminderService } from './task-reminders.service';
import { ReminderSettingsController } from './reminder-settings.controller';
import { PhotosController } from './photos.controller';
import { FilesController } from './files.controller';

@Module({
  controllers: [
    RoomsController,
    CheckItemsController,
    CheckTemplatesController,
    CheckPlansController,
    CheckTasksController,
    ReminderSettingsController,
    ExceptionsController,
    StatsController,
    PhotosController,
    FilesController,
  ],
  providers: [
    RoomsService,
    CheckItemsService,
    CheckTemplatesService,
    CheckPlansService,
    CheckTasksService,
    FeishuTaskReminderService,
    ExceptionOrdersService,
    StatsService,
    PatrolAutomationService,
  ],
})
export class InspectionModule {}
