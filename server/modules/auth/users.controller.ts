import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { CanRole, NeedLogin } from './auth.decorators';
import { AuthService, type ManagedUser } from './auth.service';
import { CreateUserDto, UpdateUserDto } from './users.dto';

@NeedLogin()
@CanRole(['admin'])
@Controller('api/users')
export class UsersController {
  constructor(private readonly authService: AuthService) {}

  @Get()
  list(): ManagedUser[] {
    return this.authService.listManagedUsers();
  }

  @Post()
  create(@Body() dto: CreateUserDto): Promise<{ user: ManagedUser; initialPassword: string }> {
    return this.authService.createManagedUser(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateUserDto): ManagedUser {
    return this.authService.updateManagedUser(id, dto);
  }

  @Post(':id/reset-password')
  resetPassword(@Param('id') id: string): Promise<{ initialPassword: string }> {
    return this.authService.resetPassword(id);
  }
}
