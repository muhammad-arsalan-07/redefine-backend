import { Body, Controller, Post } from '@nestjs/common';
import { IsEmail, IsString, Length } from 'class-validator';

export class TestValidationDto {
  @IsEmail()
  email!: string;

  @IsString()
  @Length(2, 10)
  name!: string;
}

/**
 * Test-only route used to verify the global ValidationPipe and 422 envelope.
 */
@Controller('test-validation')
export class TestValidationController {
  @Post()
  create(@Body() dto: TestValidationDto): TestValidationDto {
    return dto;
  }
}
