import { Global, Module } from '@nestjs/common';
import { LecturasCacheService } from './lecturas-cache.service.js';

@Global()
@Module({
  providers: [LecturasCacheService],
  exports: [LecturasCacheService],
})
export class CacheModule {}
