import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  forgotPasswordSchema,
  loginSchema,
  refreshTokenSchema,
  resendOtpSchema,
  resetPasswordSchema,
  setPasswordSchema,
  signupSchema,
  stepUpVerifySchema,
  verifyEmailLinkSchema,
  verifyOtpSchema,
} from '@paysplit/shared';
import type {
  ForgotPasswordInput,
  LoginInput,
  RefreshTokenInput,
  ResendOtpInput,
  ResetPasswordInput,
  SetPasswordInput,
  SignupInput,
  StepUpVerifyInput,
  VerifyEmailLinkInput,
  VerifyOtpInput,
} from '@paysplit/shared';

import { CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import type { AccessTokenPayload } from '../../common/jwt-auth.guard';
import { AuthRateLimitGuard } from '../../common/rate-limit.guard';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { AuthService } from './auth.service';

@Controller('auth')
@UseGuards(AuthRateLimitGuard)
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Post('signup')
  @HttpCode(HttpStatus.CREATED)
  async signup(@Body(new ZodValidationPipe(signupSchema)) body: SignupInput) {
    return { data: await this.auth.signup(body) };
  }

  @Post('resend-otp')
  @HttpCode(HttpStatus.OK)
  async resendOtp(@Body(new ZodValidationPipe(resendOtpSchema)) body: ResendOtpInput) {
    return { data: await this.auth.resendOtp(body.email) };
  }

  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  async verifyOtp(@Body(new ZodValidationPipe(verifyOtpSchema)) body: VerifyOtpInput) {
    return { data: await this.auth.verifyOtp(body) };
  }

  @Post('verify-email-link')
  @HttpCode(HttpStatus.OK)
  async verifyEmailLink(
    @Body(new ZodValidationPipe(verifyEmailLinkSchema)) body: VerifyEmailLinkInput,
  ) {
    return { data: await this.auth.verifyEmailLink(body.token) };
  }

  @Post('set-password')
  @HttpCode(HttpStatus.OK)
  async setPassword(
    @Headers('authorization') authorization: string | undefined,
    @Body(new ZodValidationPipe(setPasswordSchema)) body: SetPasswordInput,
  ) {
    const setupToken = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
    return { data: await this.auth.setPassword(setupToken, body) };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body(new ZodValidationPipe(loginSchema)) body: LoginInput) {
    return { data: await this.auth.login(body) };
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) body: ForgotPasswordInput,
  ) {
    return { data: await this.auth.forgotPassword(body.email) };
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema)) body: ResetPasswordInput,
  ): Promise<void> {
    await this.auth.resetPassword(body);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Body(new ZodValidationPipe(refreshTokenSchema)) body: RefreshTokenInput) {
    return { data: await this.auth.refresh(body.refreshToken) };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Body(new ZodValidationPipe(refreshTokenSchema)) body: RefreshTokenInput,
  ): Promise<void> {
    await this.auth.logout(body.refreshToken);
  }

  @Post('step-up/request')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async requestStepUp(@CurrentUser() user: AccessTokenPayload) {
    return { data: await this.auth.requestStepUp(user.sub) };
  }

  @Post('step-up/verify')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async verifyStepUp(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(stepUpVerifySchema)) body: StepUpVerifyInput,
  ) {
    return { data: await this.auth.verifyStepUp(user.sub, body.code) };
  }
}
