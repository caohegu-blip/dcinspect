import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Public } from './auth.decorators';
import { AuthService, type LocalUser, type LoginResult } from './auth.service';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  login(@Body() body: { username?: string; password?: string }): Promise<LoginResult> {
    return this.authService.login(body.username ?? '', body.password ?? '');
  }

  @Get('users')
  users(): Promise<LocalUser[]> {
    return this.authService.listUsers();
  }

  @Get('me')
  me(@Req() request: Request): LocalUser {
    return request.userContext;
  }
}
