import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { SplitController } from './split.controller';
import { SplitService } from './split.service';

@Module({
  imports: [AuthModule],
  controllers: [SplitController],
  providers: [SplitService],
  exports: [SplitService],
})
export class SplitModule {}
