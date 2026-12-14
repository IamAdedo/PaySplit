import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AuthRateLimitGuard } from '../../common/rate-limit.guard';
import { RateLimiter } from '../../common/rate-limiter';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import { StepUpGuard } from '../../common/step-up.guard';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthCookieGuard } from './auth-cookie.guard';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { BREACHED_PASSWORD_CHECKER, OTP_CODE_GENERATOR } from './auth.constants';
import { StaticBreachedPasswordChecker } from './breached-password';
import { defaultOtpCodeGenerator } from './otp-code.generator';
import { OtpService } from './otp.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';
import { MeController } from './me.controller';

@Module({
  imports: [
    NotificationsModule,
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-me',
        signOptions: { expiresIn: 15 * 60 },
      }),
    }),
  ],
  controllers: [AuthController, MeController],
  providers: [
    AuthService,
    OtpService,
    PasswordService,
    TokenService,
    RateLimiter,
    AuthRateLimitGuard,
    AuthCookieGuard,
    JwtAuthGuard,
    StepUpGuard,
    { provide: OTP_CODE_GENERATOR, useValue: defaultOtpCodeGenerator },
    { provide: BREACHED_PASSWORD_CHECKER, useClass: StaticBreachedPasswordChecker },
  ],
  exports: [
    AuthService,
    JwtAuthGuard,
    StepUpGuard,
    PasswordService,
    JwtModule,
    RateLimiter,
    AuthRateLimitGuard,
  ],
})
export class AuthModule {}
