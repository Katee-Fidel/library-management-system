import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/jwt.strategy';

@Controller('users')
export class UsersController {
  // Any signed-in user may read their own profile, so no role is required
  @Get('profile')
  @UseGuards(JwtAuthGuard)
  getProfile(@Req() req: { user: AuthenticatedUser }) {
    return req.user;
  }
}
