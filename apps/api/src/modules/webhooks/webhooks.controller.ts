import { Body, Controller, Headers, HttpCode, HttpStatus, Inject, Post, Req } from '@nestjs/common';

import type { RawBodyRequest } from '../../common/raw-body';
import { WebhooksService } from './webhooks.service';

@Controller('webhooks')
export class WebhooksController {
  constructor(@Inject(WebhooksService) private readonly webhooks: WebhooksService) {}

  @Post('paystack')
  @HttpCode(HttpStatus.OK)
  async paystack(
    @Req() request: RawBodyRequest,
    @Headers('paystack-signature') signature?: string,
    @Headers('x-paystack-signature') legacySignature?: string,
  ) {
    return {
      data: await this.webhooks.handlePaystack({
        rawBody: request.rawBody,
        signature,
        legacySignature,
      }),
    };
  }

  @Post('dojah')
  @HttpCode(HttpStatus.OK)
  async dojah(
    @Req() request: RawBodyRequest,
    @Headers('x-dojah-signature') signature?: string,
    @Headers('x-dojah-signature-v2') signatureV2?: string,
  ) {
    return {
      data: await this.webhooks.handleDojah({ rawBody: request.rawBody, signature, signatureV2 }),
    };
  }

  @Post('mono')
  @HttpCode(HttpStatus.OK)
  async mono(
    @Req() request: RawBodyRequest,
    @Headers('mono-webhook-secret') secret?: string,
    @Body() body?: unknown,
  ) {
    return {
      data: await this.webhooks.handleMono({ rawBody: request.rawBody, secret, payload: body }),
    };
  }
}
