import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createOrigins } from './origins.factory.js';

@Global()
@Module({
  providers: [
    {
      provide: 'Origins',
      inject: [ConfigService],
      useFactory: createOrigins,
    },
  ],
  exports: ['Origins'],
})
export class OriginsModule {}
