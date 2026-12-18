targetScope = 'resourceGroup'

@description('Azure region.')
param location string = 'eastus2'

@description('Existing Container Apps environment name.')
param containerEnvironmentName string = 'cae-sudipfullstack-dev-af6f'

@description('Container image used for the Fastify API.')
param containerImage string = 'mcr.microsoft.com/k8se/quickstart:latest'

@description('Container image used for the Express compatibility API.')
param expressContainerImage string = 'mcr.microsoft.com/k8se/quickstart:latest'

@secure()
@description('External PostgreSQL connection URL for form and inventory persistence.')
param databaseUrl string = ''

@description('App Onboard session ID.')
param sessionId string = 'af6fc8c0-ccd7-4cce-957f-cfb1debdc0d4'

@description('Identity shown on resource tags.')
param deployedBy string = 'Sudip Mohanty'

@description('Microsoft Entra tenant ID.')
param entraTenantId string = ''

@description('Microsoft Entra API application client ID.')
param entraApiClientId string = ''

@description('Microsoft Entra SPA application client ID.')
param entraSpaClientId string = ''

var tags = {
  app: 'sudip-fullstack-showcase'
  environment: 'production'
  'deployed-by': deployedBy
  'session-id': sessionId
  'managed-by': 'bicep'
  'app-onboard-skill': 'true'
}

resource cosmosAccount 'Microsoft.DocumentDB/databaseAccounts@2024-11-15' = {
  name: 'cosmos-sudipfullstack-dev-af6f04'
  location: location
  tags: tags
  kind: 'GlobalDocumentDB'
  properties: {
    databaseAccountOfferType: 'Standard'
    enableFreeTier: true
    consistencyPolicy: {
      defaultConsistencyLevel: 'Session'
    }
    locations: [
      {
        locationName: location
        failoverPriority: 0
        isZoneRedundant: false
      }
    ]
  }
}

resource cosmosDatabase 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases@2024-11-15' = {
  parent: cosmosAccount
  name: 'portfolio'
  properties: {
    resource: {
      id: 'portfolio'
    }
    options: {
      throughput: 1000
    }
  }
}

resource formsContainer 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-11-15' = {
  parent: cosmosDatabase
  name: 'forms'
  properties: {
    resource: {
      id: 'forms'
      partitionKey: {
        paths: ['/formId']
        kind: 'Hash'
      }
    }
  }
}

resource formSubmissionsContainer 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-11-15' = {
  parent: cosmosDatabase
  name: 'form_submissions'
  properties: {
    resource: {
      id: 'form_submissions'
      partitionKey: {
        paths: ['/formId']
        kind: 'Hash'
      }
    }
  }
}

resource managedIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2024-11-30' = {
  name: 'id-sudipfullstack-dev-af6f04'
  location: location
  tags: tags
}

resource cosmosRoleAssignment 'Microsoft.DocumentDB/databaseAccounts/sqlRoleAssignments@2024-11-15' = {
  parent: cosmosAccount
  name: guid(cosmosAccount.id, managedIdentity.id, '00000000-0000-0000-0000-000000000002')
  properties: {
    principalId: managedIdentity.properties.principalId
    roleDefinitionId: '${cosmosAccount.id}/sqlRoleDefinitions/00000000-0000-0000-0000-000000000002'
    scope: cosmosAccount.id
  }
}

resource existingContainerEnvironment 'Microsoft.App/managedEnvironments@2025-01-01' existing = {
  name: containerEnvironmentName
}

resource containerApp 'Microsoft.App/containerApps@2025-01-01' = {
  name: 'ca-sudipfullstack-dev-af6f04'
  location: location
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${managedIdentity.id}': {}
    }
  }
  properties: {
    managedEnvironmentId: existingContainerEnvironment.id
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: true
        targetPort: 4000
        transport: 'auto'
      }
    }
    template: {
      containers: [
        {
          name: 'api-fastify'
          image: containerImage
          resources: {
            cpu: json('0.25')
            memory: '0.5Gi'
          }
          env: [
            { name: 'HOST', value: '0.0.0.0' }
            { name: 'PORT', value: '4000' }
            { name: 'INVENTORY_WRITES_ENABLED', value: 'false' }
            { name: 'ALLOWED_ORIGINS', value: 'https://gray-pond-02974550f.8.azurestaticapps.net' }
            { name: 'DATABASE_URL', value: databaseUrl }
            { name: 'COSMOS_ENDPOINT', value: cosmosAccount.properties.documentEndpoint }
            { name: 'AZURE_CLIENT_ID', value: managedIdentity.properties.clientId }
            { name: 'ENTRA_TENANT_ID', value: entraTenantId }
            { name: 'ENTRA_API_CLIENT_ID', value: entraApiClientId }
            { name: 'ENTRA_SPA_CLIENT_ID', value: entraSpaClientId }
          ]
          probes: [
            {
              type: 'Liveness'
              httpGet: {
                path: '/api/health'
                port: 4000
              }
              periodSeconds: 30
              timeoutSeconds: 5
            }
          ]
        }
      ]
      scale: {
        minReplicas: 0
        maxReplicas: 1
      }
    }
  }
}

resource expressContainerApp 'Microsoft.App/containerApps@2025-01-01' = {
  name: 'ca-express-af6f04'
  location: location
  tags: tags
  properties: {
    managedEnvironmentId: existingContainerEnvironment.id
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: true
        targetPort: 4001
        transport: 'auto'
      }
    }
    template: {
      containers: [
        {
          name: 'api-express'
          image: expressContainerImage
          resources: {
            cpu: json('0.25')
            memory: '0.5Gi'
          }
          env: [
            { name: 'NODE_ENV', value: 'production' }
            { name: 'EXPRESS_PORT', value: '4001' }
          ]
          probes: [
            {
              type: 'Liveness'
              httpGet: {
                path: '/health'
                port: 4001
              }
              periodSeconds: 30
              timeoutSeconds: 5
            }
          ]
        }
      ]
      scale: {
        minReplicas: 0
        maxReplicas: 1
      }
    }
  }
}

output containerAppName string = containerApp.name
output containerAppFqdn string = containerApp.properties.configuration.ingress.fqdn
output managedIdentityId string = managedIdentity.id
output expressContainerAppName string = expressContainerApp.name
output expressContainerAppFqdn string = expressContainerApp.properties.configuration.ingress.fqdn
output cosmosEndpoint string = cosmosAccount.properties.documentEndpoint
