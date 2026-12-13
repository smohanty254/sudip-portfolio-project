import { app } from '@azure/functions'

app.http('skillsStatus', {
  route: 'skills/status',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: async () => ({
    status: 200,
    jsonBody: { status: 'ok', adapter: 'azure-functions', runtime: 'nodejs-v4' },
  }),
})
