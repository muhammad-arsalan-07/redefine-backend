import { Module } from '@nestjs/common';
import { AdminsService } from './admins.service.js';
import { DashboardController } from './dashboard/dashboard.controller.js';
import { DashboardService } from './dashboard/dashboard.service.js';

@Module({
  controllers: [DashboardController],
  providers: [AdminsService, DashboardService],
  exports: [AdminsService],
})
export class AdminModule {}
