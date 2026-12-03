import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { cronMatches, isValidCronExpression } from '@shared/cron';
import { CheckTasksService } from './check-tasks.service';
import { bangkokNow } from './patrol-time';

const SCAN_WINDOW_MINUTES = 30;
const SCAN_INTERVAL_MS = SCAN_WINDOW_MINUTES * 60 * 1000;

@Injectable()
export class PatrolAutomationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PatrolAutomationService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly checkTasksService: CheckTasksService) {}

  onModuleInit(): void {
    void this.generateTasks();
    this.timer = setInterval(() => void this.generateTasks(), SCAN_INTERVAL_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async generateTasks(): Promise<void> {
    const overdueCount = await this.checkTasksService.markOverdueTasks();
    if (overdueCount > 0) this.logger.log(`已将 ${overdueCount} 个超时任务标记为已超时`);

    const now = bangkokNow();
    const plans = await this.checkTasksService.listEnabledPlans();
    let created = 0;
    for (const plan of plans) {
      if (!isValidCronExpression(plan.cronExpression)) {
        this.logger.warn(`计划 ${plan.id} 的 Cron 表达式「${plan.cronExpression}」不合法，跳过`);
        continue;
      }
      for (let offset = SCAN_WINDOW_MINUTES; offset >= 0; offset -= 1) {
        const fireTime = now.subtract(offset, 'minute');
        if (!cronMatches(plan.cronExpression, fireTime.toDate())) continue;
        try {
          created += await this.checkTasksService.generateForPlan(plan.id, fireTime);
        } catch (error) {
          this.logger.error(`计划 ${plan.id} 生成任务失败`, error instanceof Error ? error.stack : String(error));
        }
      }
    }
    this.logger.log(`任务生成完成：新建任务 ${created} 个`);
  }
}
