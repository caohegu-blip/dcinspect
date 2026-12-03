import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { Module } from '@nestjs/common';
import { I18nModule, QueryResolver } from 'nestjs-i18n';
import { localePath, AcceptLanguageHeaderResolver } from './common/i18n';
import { GlobalExceptionFilter } from './common/filters/exception.filter';
import { LocalDatabaseModule } from './database/database.module';
import { AuthModule } from './modules/auth/auth.module';
import { LocalAuthGuard } from './modules/auth/auth.guard';
import { LocalRolesGuard } from './modules/auth/roles.guard';
import { ViewModule } from './modules/view/view.module';
import { InspectionModule } from './modules/patrol/patrol.module';

@Module({
  imports: [
    I18nModule.forRoot({
      fallbackLanguage: 'zh',
      loaderOptions: { path: localePath(), watch: false },
      resolvers: [AcceptLanguageHeaderResolver, QueryResolver],
    }),
    LocalDatabaseModule, AuthModule, InspectionModule, ViewModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_GUARD, useClass: LocalAuthGuard },
    { provide: APP_GUARD, useClass: LocalRolesGuard },
  ],
})
export class AppModule {}
