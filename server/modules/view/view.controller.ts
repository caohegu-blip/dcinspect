import { Controller, Get, Render } from '@nestjs/common';
import { Public } from '../auth/auth.decorators';

@Controller()
export class ViewController {
  @Public()
  @Get(['/', '*'])
  @Render('index')
  render(): Record<string, never> {
    return {};
  }
}
