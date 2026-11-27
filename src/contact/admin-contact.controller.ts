import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RATE_LIMITS } from '../common/constants/rate-limits.js';
import {
  CurrentAdmin,
  type CurrentAdminUser,
} from '../common/decorators/current-admin.decorator.js';
import { ParseIntIdPipe } from '../common/pipes/parse-int-id.pipe.js';
import { ContactService } from './contact.service.js';
import { ListContactMessagesQueryDto } from './dto/list-contact-messages.dto.js';
import { UpdateContactMessageDto } from './dto/update-contact-message.dto.js';

@Controller('admin/contact-messages')
@UseGuards(JwtAuthGuard)
@Throttle({ admin: RATE_LIMITS.admin })
export class AdminContactController {
  constructor(private readonly contactService: ContactService) {}

  @Get()
  findAll(@Query() query: ListContactMessagesQueryDto) {
    return this.contactService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntIdPipe) id: string) {
    return this.contactService.findById(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntIdPipe) id: string,
    @Body() dto: UpdateContactMessageDto,
    @CurrentAdmin() admin: CurrentAdminUser,
  ) {
    return this.contactService.update(id, dto, admin.id);
  }
}
