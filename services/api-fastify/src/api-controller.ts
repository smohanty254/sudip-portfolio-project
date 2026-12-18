import { Body, Controller, Get, Headers, Inject, Post, Put } from '@nestjs/common'
import type { createAdminAuthorizer } from './admin-auth.js'
import { InventoryService } from './inventory-service.js'
import { FormService } from './form-service.js'
import { BadRequestException } from '@nestjs/common'

export const skills = [
  { area: 'Frontend', technologies: ['React', 'TypeScript', 'TanStack Router', 'Microfrontends', 'React Hook Form', 'AG Grid'] },
  { area: 'Backend', technologies: ['Node.js', 'NestJS', 'Fastify', 'Express.js', 'REST', 'GraphQL'] },
  { area: 'Data & cloud', technologies: ['PostgreSQL', 'SQL Server', 'MongoDB', 'AWS Lambda', 'Azure Functions'] },
  { area: 'Delivery', technologies: ['Docker', 'GitHub Actions', 'Azure DevOps', 'CI/CD', 'Oxlint'] },
]

@Controller('api')
export class ApiController {
  constructor(
    @Inject(InventoryService) private readonly inventory: InventoryService,
    @Inject('ADMIN_AUTHORIZER') private readonly authorizeAdmin: ReturnType<typeof createAdminAuthorizer>,
    @Inject(FormService) private readonly forms: FormService,
  ) {}

  @Get('health')
  health() {
    return { status: 'ok', service: 'nestjs-fastify-api' }
  }

  @Get('skills')
  getSkills() {
    return skills
  }

  @Get('inventory')
  getInventory() {
    return this.inventory.list()
  }

  @Get('inventory/settings')
  getInventorySettings() {
    return { writesEnabled: this.inventory.writesEnabled }
  }

  @Post('inventory')
  async createInventory(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    await this.authorizeAdmin(authorization)
    return this.inventory.create(body)
  }

  @Get('settings')
  getSettings() {
    return this.inventory.getSettings()
  }

  @Get('forms')
  getForms() {
    return this.forms.listForms()
  }

  @Get('forms/active')
  getActiveForm() {
    return this.forms.getActiveForm()
  }

  @Post('forms')
  async saveForm(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    await this.authorizeAdmin(authorization)
    try {
      return await this.forms.saveForm(body)
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : 'Invalid form definition')
    }
  }

  @Post('forms/submissions')
  async submitForm(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    await this.authorizeAdmin(authorization)
    try {
      return await this.forms.submitForm(body)
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : 'Invalid form submission')
    }
  }

  @Put('settings')
  async updateSettings(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    await this.authorizeAdmin(authorization)
    return this.inventory.saveSettings(body)
  }
}
