// API 에러 응답 타입
export interface ApiErrorResponse {
  error: string;
  method?: string;
  path?: string;
  details?: string;
}

// Axios 에러 타입
export interface AxiosError {
  message: string;
  response?: {
    status: number;
    data?: ApiErrorResponse;
  };
  request?: unknown;
  code?: string;
}

// 일반적인 에러 타입 (Error 객체를 확장)
export interface AppError extends Error {
  message: string;
  code?: string;
  details?: string;
}

// 에러가 특정 타입인지 확인하는 타입 가드
export function isAxiosError(error: unknown): error is AxiosError {
  return (
      typeof error === 'object' &&
      error !== null &&
      'message' in error &&
      typeof (error as AxiosError).message === 'string'
  );
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof Error;
}

// 에러에서 안전하게 메시지를 추출하는 유틸리티
export function getErrorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    return error.response?.data?.error || error.message;
  }
  if (isAppError(error)) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  return 'Unknown error occurred';
}
