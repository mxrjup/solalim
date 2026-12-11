import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseFilePipe,
  ParseIntPipe,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ImageTypeValidator } from '../minio/image-type';
import { NetworkRequestDto } from './dto/NetworkRequestDto';
import type { NetworkResponseDto } from './dto/NetworkResponseDto';
import { NetworkService } from './network.service';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// multer rejects bigger files with 413 before they are fully buffered in memory.
const imageUpload = FileInterceptor('file', {
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
});

const image = (required: boolean) =>
  new ParseFilePipe({
    fileIsRequired: required,
    validators: [new ImageTypeValidator()],
  });

@Controller('network')
export class NetworkController {
  constructor(private readonly networkService: NetworkService) {}

  @Get('page/:page')
  list(
    @Param('page', ParseIntPipe) page: number,
  ): Promise<NetworkResponseDto[]> {
    if (page < 1)
      throw new BadRequestException('Page number must be greater than 0');
    return this.networkService.list(page);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number): Promise<NetworkResponseDto> {
    return this.networkService.get(id);
  }

  @Post()
  @UseInterceptors(imageUpload)
  create(
    @Body() dto: NetworkRequestDto,
    @UploadedFile(image(true)) file: Express.Multer.File,
  ): Promise<NetworkResponseDto> {
    return this.networkService.create(dto, file);
  }

  @Put(':id')
  @UseInterceptors(imageUpload)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: NetworkRequestDto,
    @UploadedFile(image(false)) file: Express.Multer.File | undefined,
  ): Promise<NetworkResponseDto> {
    return this.networkService.update(id, dto, file);
  }

  @Delete(':id')
  @HttpCode(204)
  delete(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.networkService.delete(id);
  }
}
