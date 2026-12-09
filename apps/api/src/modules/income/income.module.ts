import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { IncomeEventsController } from './income-events.controller';
import { IncomeEventsService } from './income-events.service';

@Module({
  imports: [AuthModule],
  controllers: [IncomeEventsController],
  providers: [IncomeEventsService],
  exports: [IncomeEventsService],
})
export class IncomeModule {}
