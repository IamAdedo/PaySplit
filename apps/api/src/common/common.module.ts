import { Global, Module } from '@nestjs/common';
import { FieldEncryption } from '@paysplit/shared';

@Global()
@Module({
  providers: [
    {
      provide: FieldEncryption,
      useFactory: (): FieldEncryption =>
        new FieldEncryption(
          process.env.FIELD_ENCRYPTION_KEY ?? '',
          (process.env.FIELD_ENCRYPTION_PREVIOUS_KEYS ?? '')
            .split(',')
            .map((key) => key.trim())
            .filter(Boolean),
        ),
    },
  ],
  exports: [FieldEncryption],
})
export class CommonModule {}
