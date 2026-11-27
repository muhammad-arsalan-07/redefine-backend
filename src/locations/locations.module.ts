import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminLocationsController } from './admin-locations.controller.js';
import { LocationsService } from './locations.service.js';
import { LocationUsageService } from './location-usage.service.js';

@Module({
  imports: [AuthModule],
  controllers: [AdminLocationsController],
  providers: [LocationsService, LocationUsageService],
  exports: [LocationUsageService],
})
export class LocationsModule {}
