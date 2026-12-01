interface ErrorLikeResponse {
  response?: {
    data?: {
      message?: unknown;
    };
  };
}

export function getErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'object' && err !== null) {
    const response = (err as ErrorLikeResponse).response;
    const message = response?.data?.message;
    if (typeof message === 'string' && message.length > 0) {
      return message;
    }
  }
  return fallback;
}
