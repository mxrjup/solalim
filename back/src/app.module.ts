import * as path from 'node:path';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from '@nestjs/config';
import { NetworkModule } from './network/network.module';
import { configuration } from 'src/config/configuration';
import { MinioModule } from './minio/minio.module';
import validate from 'src/config/validation/env.validation';

@Module({
  imports: [
    ConfigModule.forRoot({
      validate,
      isGlobal: true,
      load: [configuration],
      envFilePath: [path.join(process.cwd(), '../.env')],
    }),
    NetworkModule,
    MinioModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
