import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { UsersController } from './users.controller';
import { AuthService } from './auth.service';
import { LocalAuthGuard } from './auth.guard';
import { LocalRolesGuard } from './roles.guard';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.DCINSPECT_JWT_SECRET ?? 'change-me-in-local-environment',
      signOptions: { expiresIn: '8h' },
    }),
  ],
  controllers: [AuthController, UsersController],
  providers: [AuthService, LocalAuthGuard, LocalRolesGuard],
  exports: [AuthService, LocalAuthGuard, LocalRolesGuard, JwtModule],
})
export class AuthModule {}
