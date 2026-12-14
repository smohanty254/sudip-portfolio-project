import { BadRequestException } from '@nestjs/common'

export type AppSettings = { queryTimeoutMs: number }
export const defaultSettings: AppSettings = { queryTimeoutMs: 10000 }

export function parseAppSettings(input: unknown): AppSettings {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Invalid settings')
  const value = input as Record<string, unknown>
  if (Object.keys(value).length !== 1 || typeof value.queryTimeoutMs !== 'number' ||
      !Number.isInteger(value.queryTimeoutMs) || value.queryTimeoutMs < 1000 || value.queryTimeoutMs > 60000) {
    throw new BadRequestException('Query timeout must be a whole number between 1000 and 60000 ms')
  }
  return { queryTimeoutMs: value.queryTimeoutMs }
}
