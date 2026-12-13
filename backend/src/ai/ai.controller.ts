import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AiService } from './ai.service';
import { DraftTaskDto } from './dto/draft-task.dto';

// Endpoint AI diproteksi oleh JwtAuthGuard (wajib Bearer token valid)
// dan ThrottlerGuard (membatasi maksimal 10 request AI per menit per klien).
@Controller('ai')
@UseGuards(JwtAuthGuard, ThrottlerGuard)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('draft-task')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  generateDraft(@Body() draftTaskDto: DraftTaskDto) {
    return this.aiService.generateTaskDraft(draftTaskDto.prompt);
  }
}
