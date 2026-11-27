import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminCategoriesController } from './admin-categories.controller.js';
import { CategoriesService } from './categories.service.js';
import { CategoryUsageService } from './category-usage.service.js';

@Module({
  imports: [AuthModule],
  controllers: [AdminCategoriesController],
  providers: [CategoriesService, CategoryUsageService],
  exports: [CategoryUsageService],
})
export class CategoriesModule {}
