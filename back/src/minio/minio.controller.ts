import { Controller, Get } from '@nestjs/common';
import { MinioService } from './minio.service';

@Controller('images')
export class MinioController {
  constructor(private readonly minioService: MinioService) {}

    @Get('buckets')
    async getBuckets() {
        const buckets = await this.minioService.getListOfBuckets();
        return { buckets };
    }
}