import { Global, Module } from '@nestjs/common';
import {
  LOCAL_DATABASE,
  createLocalDatabase,
  defaultDatabasePath,
} from './database';

@Global()
@Module({
  providers: [
    {
      provide: LOCAL_DATABASE,
      useFactory: () => createLocalDatabase(defaultDatabasePath()).db,
    },
  ],
  exports: [LOCAL_DATABASE],
})
export class LocalDatabaseModule {}
