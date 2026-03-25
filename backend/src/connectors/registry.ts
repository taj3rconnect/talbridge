import type { AtsConnector } from '../core/connector.interface.js';
import { JobDivaApiConnector } from './jobdiva-api/connector.js';
import { JobDivaBrowserConnector } from './jobdiva-browser/connector.js';

const CONNECTOR_REGISTRY: Record<string, Record<string, () => AtsConnector>> = {
  jobdiva: {
    api: () => new JobDivaApiConnector(),
    browser: () => new JobDivaBrowserConnector(),
  },
};

export function getConnector(provider: string, accessMode: string = 'api'): AtsConnector {
  const providerConnectors = CONNECTOR_REGISTRY[provider];
  if (!providerConnectors) {
    throw new Error(`No connectors registered for provider: ${provider}`);
  }

  // Auto mode: prefer API, fall back to browser
  if (accessMode === 'auto') {
    const factory = providerConnectors.api || providerConnectors.browser;
    if (!factory) throw new Error(`No connectors available for ${provider}`);
    return factory();
  }

  const factory = providerConnectors[accessMode];
  if (!factory) {
    throw new Error(`No ${accessMode} connector for provider: ${provider}`);
  }
  return factory();
}

export function getAvailableProviders(): Array<{ id: string; tracks: string[] }> {
  return Object.entries(CONNECTOR_REGISTRY).map(([id, tracks]) => ({
    id,
    tracks: Object.keys(tracks),
  }));
}
