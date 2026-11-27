import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/admin.module.js';
import { AdminTrainerApplicationsController } from './admin-trainer-applications.controller.js';
import { TrainerApplicationsController } from './trainer-applications.controller.js';
import { TrainerApplicationsService } from './trainer-applications.service.js';

@Module({
  imports: [AdminModule],
  controllers: [
    TrainerApplicationsController,
    AdminTrainerApplicationsController,
  ],
  providers: [TrainerApplicationsService],
  exports: [TrainerApplicationsService],
})
export class TrainerApplicationsModule {}
