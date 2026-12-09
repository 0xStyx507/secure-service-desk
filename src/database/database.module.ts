import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import * as os from 'node:os';

@Global()
@Module({
  imports: [
    ConfigModule,
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.get<string>('mongodbUri'),
        serverSelectionTimeoutMS: 5_000,
        // The Node driver cannot dynamically import its OS adapter in the Jest VM (NODE-7832).
        runtimeAdapters: { os },
      }),
    }),
  ],
  exports: [MongooseModule],
})
export class DatabaseModule {}
