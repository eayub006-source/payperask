export class HttpError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;
  public readonly responseHeaders?: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>,
    responseHeaders?: Record<string, string>
  ) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.responseHeaders = responseHeaders;
  }
}

export class UnconfiguredProviderError extends HttpError {
  constructor(providerName: string, missingCapability: string) {
    super(
      503,
      'PROVIDER_NOT_CONFIGURED',
      `${providerName} is not active (${missingCapability}). Real live settlement remains isolated until production vault & facilitator configuration are explicitly enabled.`
    );
    this.name = 'UnconfiguredProviderError';
  }
}

export class PaymentRequiredError extends HttpError {
  constructor(
    message: string,
    requirements: Record<string, unknown>,
    paymentRequiredHeader?: string
  ) {
    const headers: Record<string, string> | undefined = paymentRequiredHeader
      ? {
          'PAYMENT-REQUIRED': paymentRequiredHeader,
          'Access-Control-Expose-Headers': 'PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-Request-Id',
        }
      : undefined;
    super(402, 'PAYMENT_REQUIRED', message, { paymentRequirements: requirements }, headers);
    this.name = 'PaymentRequiredError';
  }
}
