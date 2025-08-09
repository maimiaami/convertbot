import { v4 as uuidv4 } from 'uuid';

export const generateSessionId = (): string => {
  return `sess_${uuidv4().replace(/-/g, '')}`;
};

export const isValidSessionId = (sessionId: string): boolean => {
  // 세션 ID 형식 검증: sess_ + 32자리 hex
  const sessionIdRegex = /^sess_[a-f0-9]{32}$/;
  return sessionIdRegex.test(sessionId);
};

export const getSessionExpiryTime = (): Date => {
  const now = new Date();
  return new Date(now.getTime() + 20 * 60 * 1000); // 20분 후
};
