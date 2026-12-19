import { Module } from '@nestjs/common';
import { CommunesController } from './communes.controller';
import { RegionController } from './region.controller';

@Module({ controllers: [CommunesController, RegionController] })
export class CommunesModule {}
