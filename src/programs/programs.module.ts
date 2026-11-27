import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { InstituteAuthModule } from '../institute-auth/institute-auth.module.js';
import { AdminProgramsController } from './admin-programs.controller.js';
import { InstituteProgramOptionsController } from './institute-program-options.controller.js';
import { InstituteProgramsController } from './institute-programs.controller.js';
import { PublicProgramsController } from './public-programs.controller.js';
import { PROGRAM_IMAGE_STORAGE } from './image-storage/program-image-storage.js';
import { SqlProgramImageStorage } from './image-storage/sql-program-image-storage.js';
import { ProgramReferencesService } from './program-references.service.js';
import { ProgramsService } from './programs.service.js';

@Module({
  imports: [AuthModule, InstituteAuthModule],
  controllers: [
    InstituteProgramOptionsController,
    InstituteProgramsController,
    AdminProgramsController,
    PublicProgramsController,
  ],
  providers: [
    ProgramsService,
    ProgramReferencesService,
    { provide: PROGRAM_IMAGE_STORAGE, useClass: SqlProgramImageStorage },
  ],
  exports: [PROGRAM_IMAGE_STORAGE],
})
export class ProgramsModule {}
