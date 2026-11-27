import { Module } from '@nestjs/common';
import { AdminInstituteApplicationsController } from './admin-institute-applications.controller.js';
import { InstituteApplicationsController } from './institute-applications.controller.js';
import { InstituteApplicationsService } from './institute-applications.service.js';

@Module({
  controllers: [InstituteApplicationsController, AdminInstituteApplicationsController],
  providers: [InstituteApplicationsService],
  exports: [InstituteApplicationsService],
})
export class InstituteApplicationsModule {}
