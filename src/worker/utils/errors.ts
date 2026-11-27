export class HttpError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class UnconfiguredProviderError extends HttpError {
  constructor(providerName: string, missingCapability: string) {
    super(
      503,
      'PROVIDER_NOT_CONFIGURED',
      `${providerName} is not active in Phase 2A (${missingCapability}). Real live execution is intentionally disabled until Phase 2B credentials and facilitator settlement are enabled.`
    );
    this.name = 'UnconfiguredProviderError';
  }
}

export class PaymentRequiredError extends HttpError {
  constructor(message: string, requirements: Record<string, unknown>) {
    super(402, 'PAYMENT_REQUIRED', message, { paymentRequirements: requirements });
    this.name = 'PaymentRequiredError';
  }
}
