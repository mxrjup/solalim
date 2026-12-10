import { Test, TestingModule } from '@nestjs/testing';
import { MinioController } from './minio.controller';
import { MinioService } from './minio.service';

describe('MinioController', () => {
  let controller: MinioController;
  const minioService = { getListOfBuckets: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MinioController],
      providers: [{ provide: MinioService, useValue: minioService }],
    }).compile();

    controller = module.get<MinioController>(MinioController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should return the list of buckets', async () => {
    minioService.getListOfBuckets.mockResolvedValue(['network']);
    await expect(controller.getBuckets()).resolves.toEqual({
      buckets: ['network'],
    });
  });
});
