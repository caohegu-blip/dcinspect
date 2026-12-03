import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { NeedLogin, Public } from './auth.decorators';
import { AuthService, type SelectableUser, type LocalUser, type LoginResult } from './auth.service';
import { ChangePasswordDto } from './users.dto';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  login(@Body() body: { username?: string; password?: string }): Promise<LoginResult> {
    return this.authService.login(body.username ?? '', body.password ?? '');
  }

  @NeedLogin()
  @Get('users')
  users(): SelectableUser[] {
    return this.authService.listUsers();
  }

  @NeedLogin()
  @Get('me')
  me(@Req() request: Request): LocalUser {
    return request.userContext;
  }

  @NeedLogin()
  @Post('change-password')
  changePassword(@Req() request: Request, @Body() body: ChangePasswordDto): Promise<LoginResult> {
    return this.authService.changePassword(request.userContext.id, body.currentPassword, body.newPassword);
  }
}
