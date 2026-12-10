import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { NetworkController } from './network.controller';
import { NetworkService } from './network.service';

describe('NetworkController', () => {
  let controller: NetworkController;
  const networkService = { getNetwork: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [NetworkController],
      providers: [{ provide: NetworkService, useValue: networkService }],
    }).compile();

    controller = module.get<NetworkController>(NetworkController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should throw NotFoundException when the network does not exist', async () => {
    networkService.getNetwork.mockResolvedValue(null);
    await expect(controller.getNetwork(42)).rejects.toThrow(NotFoundException);
  });
});
