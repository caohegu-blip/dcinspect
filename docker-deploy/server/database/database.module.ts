import { Global, Module } from '@nestjs/common';
import {
  LOCAL_DATABASE,
  createLocalDatabase,
  defaultDatabasePath,
  defaultDataDirectory,
} from './database';
import { ensurePrivateDataDirectory } from './private-directory';

@Global()
@Module({
  providers: [
    {
      provide: LOCAL_DATABASE,
      useFactory: () => { ensurePrivateDataDirectory(defaultDataDirectory()); return createLocalDatabase(defaultDatabasePath()).db; },
    },
  ],
  exports: [LOCAL_DATABASE],
})
export class LocalDatabaseModule {}
