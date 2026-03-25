export class AtsError extends Error {
  constructor(
    message: string,
    public statusCode: number = 500,
    public code: string = 'ATS_ERROR',
  ) {
    super(message);
    this.name = 'AtsError';
  }
}

export class NotSupportedError extends AtsError {
  constructor(provider: string, operation: string) {
    super(`${provider} does not support ${operation}`, 501, 'NOT_SUPPORTED');
    this.name = 'NotSupportedError';
  }
}

export class AuthenticationError extends AtsError {
  constructor(provider: string, message?: string) {
    super(message || `Authentication failed for ${provider}`, 401, 'AUTH_FAILED');
    this.name = 'AuthenticationError';
  }
}

export class RateLimitError extends AtsError {
  constructor(provider: string, retryAfter?: number) {
    super(`Rate limit exceeded for ${provider}. Retry after ${retryAfter || 60}s`, 429, 'RATE_LIMITED');
    this.name = 'RateLimitError';
  }
}

export class ProviderError extends AtsError {
  constructor(provider: string, message: string, statusCode: number = 502) {
    super(`${provider}: ${message}`, statusCode, 'PROVIDER_ERROR');
    this.name = 'ProviderError';
  }
}

export class ConnectionNotFoundError extends AtsError {
  constructor(connectionId: string) {
    super(`Connection ${connectionId} not found`, 404, 'CONNECTION_NOT_FOUND');
    this.name = 'ConnectionNotFoundError';
  }
}
