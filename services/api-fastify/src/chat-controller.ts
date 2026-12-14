import { Body, Controller, Inject, Post } from '@nestjs/common'
import { PortfolioChat } from './portfolio-chat.js'

@Controller('api')
export class ChatController {
  constructor(@Inject(PortfolioChat) private readonly chat: PortfolioChat) {}

  @Post('chat')
  ask(@Body() body: unknown) {
    return this.chat.ask(body)
  }
}
