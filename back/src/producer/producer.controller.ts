import {
  Body,
  Controller,
  Get,
  Param,
  ParseFilePipe,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChecksRights, Public } from '../auth/public.decorator';
import { PositiveIntPipe } from '../common/positive-int.pipe';
import { Parity } from '../config/parity.guard';
import { ImageTypeValidator } from '../minio/image-type';
import { MAX_IMAGE_BYTES } from '../network/network.controller';
import type { ProducerDto, ProducerMapPointDto } from './dto/producer.dto';
import { ProducerProfileRequestDto } from './dto/producer.dto';
import { ProducerService } from './producer.service';

// multer rejects bigger files with 413 before they are fully buffered in memory.
const imageUpload = FileInterceptor('image', {
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
});

/** Hidden until the parity release (P00). Rights: ADR 0008, section 11. */
@Parity()
@Controller('producer')
export class ProducerController {
  constructor(private readonly producers: ProducerService) {}

  // Before ':id', or "map" would go through the id pipe and answer 400.
  @Public()
  @Get('map')
  map(): Promise<ProducerMapPointDto[]> {
    return this.producers.map();
  }

  @Public()
  @Get(':id')
  get(
    @Param('id', PositiveIntPipe) id: number,
    @CurrentUser() user: AuthUser | undefined,
  ): Promise<ProducerDto> {
    return this.producers.get(id, user);
  }

  @Put(':id/profile')
  @ChecksRights()
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: ProducerProfileRequestDto,
  ): Promise<ProducerDto> {
    return this.producers.update(user, id, dto);
  }

  @Post(':id/image')
  @ChecksRights()
  @UseInterceptors(imageUpload)
  setImage(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @UploadedFile(
      new ParseFilePipe({
        fileIsRequired: true,
        validators: [new ImageTypeValidator()],
      }),
    )
    file: Express.Multer.File,
  ): Promise<ProducerDto> {
    return this.producers.setImage(user, id, file);
  }
}
