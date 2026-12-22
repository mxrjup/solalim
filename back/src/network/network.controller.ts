import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseFilePipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChecksRights, Public } from '../auth/public.decorator';
import { MAX_INT, PositiveIntPipe } from '../common/positive-int.pipe';
import { ImageTypeValidator } from '../minio/image-type';
import {
  NetworkListQueryDto,
  NetworkOptionsQueryDto,
  NetworkRequestDto,
} from './dto/NetworkRequestDto';
import type {
  NetworkMapPointDto,
  NetworkOptionDto,
  NetworkPageDto,
  NetworkResponseDto,
} from './dto/NetworkResponseDto';
import { NetworkService, PAGE_SIZE } from './network.service';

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

  @Public()
  @Get('page/:page')
  list(
    // The row offset (page - 1) * PAGE_SIZE must stay an integer too.
    @Param('page', new PositiveIntPipe(Math.floor(MAX_INT / PAGE_SIZE)))
    page: number,
    @Query() query: NetworkListQueryDto,
    @CurrentUser() user: AuthUser | undefined,
  ): Promise<NetworkPageDto> {
    return this.networkService.list(
      page,
      user,
      query.region,
      query.q,
      query.scope,
    );
  }

  // Before ':id', or "map" would go through the id pipe and answer 400.
  @Public()
  @Get('map')
  map(): Promise<NetworkMapPointDto[]> {
    return this.networkService.map();
  }

  // Before ':id' too. Needs a session (no @Public): the service answers 403 without the right.
  @Get('options')
  options(
    @CurrentUser() user: AuthUser,
    @Query() query: NetworkOptionsQueryDto,
  ): Promise<NetworkOptionDto[]> {
    return this.networkService.options(user, query.q, query.limit);
  }

  @Public()
  @Get(':id')
  get(
    @Param('id', PositiveIntPipe) id: number,
    @CurrentUser() user: AuthUser | undefined,
  ): Promise<NetworkResponseDto> {
    return this.networkService.get(id, user);
  }

  @Post()
  @ChecksRights()
  @UseInterceptors(imageUpload)
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: NetworkRequestDto,
    @UploadedFile(image(true)) file: Express.Multer.File,
  ): Promise<NetworkResponseDto> {
    return this.networkService.create(user, dto, file);
  }

  @Put(':id')
  @ChecksRights()
  @UseInterceptors(imageUpload)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: NetworkRequestDto,
    @UploadedFile(image(false)) file: Express.Multer.File | undefined,
  ): Promise<NetworkResponseDto> {
    return this.networkService.update(user, id, dto, file);
  }

  @Delete(':id')
  @ChecksRights()
  @HttpCode(204)
  delete(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<void> {
    return this.networkService.delete(user, id);
  }
}
