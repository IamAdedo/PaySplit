import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { SplitRulesController } from './split-rules.controller';
import { SplitRulesService } from './split-rules.service';

@Module({
  imports: [AuthModule],
  controllers: [SplitRulesController],
  providers: [SplitRulesService],
  exports: [SplitRulesService],
})
export class SplitRulesModule {}
