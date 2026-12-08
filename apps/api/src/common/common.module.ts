import { Global, Module } from '@nestjs/common';
import { FieldEncryption } from '@paysplit/shared';

@Global()
@Module({
  providers: [
    {
      provide: FieldEncryption,
      useFactory: (): FieldEncryption =>
        new FieldEncryption(process.env.FIELD_ENCRYPTION_KEY ?? ''),
    },
  ],
  exports: [FieldEncryption],
})
export class CommonModule {}
