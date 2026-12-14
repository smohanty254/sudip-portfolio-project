targetScope = 'resourceGroup'

@description('Name of the Static Web App. Must be unique within the resource group.')
param staticWebAppName string = 'sudip-portfolio-web'

@description('Azure region for Static Web Apps deployment.')
@allowed([
  'East US 2'
  'West US 2'
  'Central US'
  'West Europe'
  'East Asia'
])
param location string = 'East US 2'

@description('App Onboard session ID used for deployment tracking.')
param sessionId string = 'af6fc8c0-ccd7-4cce-957f-cfb1debdc0d4'

@description('Identity shown on the deployed-by resource tag.')
param deployedBy string = 'Sudip Mohanty'

resource staticWebApp 'Microsoft.Web/staticSites@2024-04-01' = {
  name: staticWebAppName
  location: location
  sku: {
    name: 'Free'
    tier: 'Free'
  }
  tags: {
    app: 'sudip-fullstack-showcase'
    environment: 'production'
    'deployed-by': deployedBy
    'session-id': sessionId
    'managed-by': 'bicep'
  }
  properties: {
    stagingEnvironmentPolicy: 'Enabled'
    allowConfigFileUpdates: true
  }
}

output staticWebAppName string = staticWebApp.name
output staticWebAppResourceId string = staticWebApp.id
output defaultHostname string = staticWebApp.properties.defaultHostname
