import { Controller, Get } from '@nestjs/common';
import { StatsService } from './stats.service';
import type { StatsResponse } from '@shared/api.interface';

@Controller('api/stats')
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  @Get()
  async getStats(): Promise<StatsResponse> {
    return this.statsService.getStats();
  }
}
