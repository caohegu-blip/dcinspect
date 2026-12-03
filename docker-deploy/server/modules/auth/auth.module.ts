import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { UsersController } from './users.controller';
import { AuthService } from './auth.service';
import { LocalAuthGuard } from './auth.guard';
import { resolveJwtSecret } from './jwt-secret';
import { LocalRolesGuard } from './roles.guard';

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => ({ secret: resolveJwtSecret(), signOptions: { expiresIn: '8h' } }),
    }),
  ],
  controllers: [AuthController, UsersController],
  providers: [AuthService, LocalAuthGuard, LocalRolesGuard],
  exports: [AuthService, LocalAuthGuard, LocalRolesGuard, JwtModule],
})
export class AuthModule {}
