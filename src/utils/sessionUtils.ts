export const generateSessionId = (): string => {
  return `sess_${crypto.randomUUID().replace(/-/g, '')}`;
};

export const isValidSessionId = (sessionId: string): boolean => {
  if (!sessionId) {
    console.log('[SessionUtils] SessionId is empty or null');
    return false;
  }

  // sess_ 접두사로 시작하고 32자의 hex 문자가 따라오는 형식
  const pattern = /^sess_[a-f0-9]{32}$/;
  const isValid = pattern.test(sessionId);

  console.log('[SessionUtils] SessionId validation:', {
    sessionId,
    pattern: pattern.toString(),
    isValid
  });

  return isValid;
};

export const getSessionIdFromUrl = (pathname: string): string | null => {
  const match = pathname.match(/\/CSV2Spring\/(.+)$/);
  const result = match ? match[1] : null;

  console.log('[SessionUtils] Extracting sessionId from URL:', {
    pathname,
    extracted: result
  });

  return result;
};
