import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import type { SessionData } from '../types/session';
import { isValidSessionId } from '../utils/sessionUtils';
import { useAppState } from './useAppHooks';
import { apiClient, type SessionResponse, type SessionValidationResponse } from '../services/api';
import { getErrorMessage } from '../types/error';

export const useSession = (sessionId?: string, appPrefix?: string) => {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const initializationRef = useRef(false);
  const currentSessionIdRef = useRef<string | undefined>(sessionId);

  const { state, setSession, clearSession, addError } = useAppState();
  const session = state.session;

  const logSessionOperation = (operation: string, details?: string | Record<string, unknown>) => {
    console.log(`[Session] ${operation}`, details || '');
  };

  const createDefaultProjectData = () => ({
    name: 'demo',
    springBootVersion: '4.0.0 (SNAPSHOT)',
    description: 'Demo project for Spring Boot',
    group: 'com.example',
    artifact: 'demo'
  });

  const convertTimestampToDate = (timestamp: number): Date => {
    return new Date(timestamp * 1000);
  };

  const handleSessionError = (err: unknown, operation: string, shouldAddError = true) => {
    const errorMessage = `Failed to ${operation}: ${getErrorMessage(err)}`;
    logSessionOperation(`❌ ${operation} failed`, errorMessage);
    setError(errorMessage);
    
    if (shouldAddError) {
      addError(errorMessage, 'network');
    }
    
    return errorMessage;
  };

  const isCurrentSessionValid = () => {
    return session.id && session.id === sessionId && session.isValid;
  };

  const redirectToSession = (targetSessionId: string) => {
    logSessionOperation('Redirecting to session', targetSessionId);
    navigate(`/${appPrefix}/${targetSessionId}`, { replace: true });
  };

  const setSessionFromResponse = (response: SessionResponse | SessionValidationResponse, fileCount = 0) => {
    const expiresAt = convertTimestampToDate(response.expiresAt);
    const projectState = 'projectState' in response ? response.projectState : 'setup';
    const projectData = 'projectData' in response ? 
      response.projectData || createDefaultProjectData() : 
      createDefaultProjectData();

    setSession(
      response.sessionId,
      expiresAt,
      fileCount,
      response.maxFiles,
      projectState,
      projectData,
      response.downloadUrl
    );
  };

  const logSessionValidationDetails = (response: SessionValidationResponse) => {
    logSessionOperation('API validation response', {
      sessionId: response.sessionId,
      valid: response.valid,
      fileCount: response.fileCount,
      maxFiles: response.maxFiles,
      expiresAt: response.expiresAt,
      projectState: response.projectState,
      projectData: response.projectData
    });
  };

  const logSessionRestoreSuccess = (response: SessionValidationResponse) => {
    logSessionOperation('✅ Session restored successfully', {
      sessionId: response.sessionId,
      fileCount: response.fileCount,
      maxFiles: response.maxFiles,
      expiresAt: convertTimestampToDate(response.expiresAt).toISOString(),
      projectState: response.projectState,
      hasProjectData: !!response.projectData
    });
  };

  const handleValidationError = (err: unknown): boolean => {
    const errorMessage = getErrorMessage(err);
    logSessionOperation('=== Session validation failed ===');
    console.error('[Session] Error details:', errorMessage);

    if (errorMessage.includes('expired')) {
      logSessionOperation('Reason: Session expired');
      clearSession();
    } else if (errorMessage.includes('not found')) {
      logSessionOperation('Reason: Session not found');
    } else {
      logSessionOperation('Reason: Other error', errorMessage);
    }

    return false;
  };

  const createNewSession = async (): Promise<string> => {
    try {
      logSessionOperation('Creating new session via API...');
      const response = await apiClient.createSession();
      
      setSessionFromResponse(response);
      logSessionOperation('New session created successfully', response.sessionId);
      
      return response.sessionId;
    } catch (err: unknown) {
      handleSessionError(err, 'create new session');
      throw err;
    }
  };

  const validateAndRestoreSession = async (sessionId: string): Promise<boolean> => {
    try {
      logSessionOperation('=== Starting session validation ===');
      logSessionOperation('Target sessionId', sessionId);
      logSessionOperation('SessionId format check...');

      if (!isValidSessionId(sessionId)) {
        logSessionOperation('❌ Invalid session ID format', sessionId);
        return false;
      }

      logSessionOperation('✅ SessionId format is valid');
      logSessionOperation('Sending API validation request...');

      const response = await apiClient.validateSession(sessionId);
      logSessionValidationDetails(response);

      if (!response.valid) {
        logSessionOperation('❌ Session is not valid according to API');
        return false;
      }

      logSessionOperation('✅ Session is valid according to API');
      logSessionOperation('Restoring session state...');

      setSessionFromResponse(response, response.fileCount);
      logSessionRestoreSuccess(response);

      return true;
    } catch (err: unknown) {
      return handleValidationError(err);
    }
  };

  const attemptFallbackSessionCreation = async () => {
    try {
      logSessionOperation('Attempting fallback session creation...');
      const newSessionId = await createNewSession();
      redirectToSession(newSessionId);
    } catch (createErr: unknown) {
      handleSessionError(createErr, 'fallback session creation', false);
      setError('Unable to create session. Please check your connection.');
    }
  };

  const handleSessionExpiry = () => {
    logSessionOperation('Session expired locally, creating new session');
    clearSession();
    setError('Session expired');
    addError('Session expired', 'network');

    createNewSession()
      .then(redirectToSession)
      .catch((err: unknown) => {
        console.error('Failed to create new session after expiry:', getErrorMessage(err));
      });
  };

  const checkSessionExpiry = () => {
    if (!session.id || !session.expiresAt) return;

    const now = new Date();
    const timeUntilExpiry = new Date(session.expiresAt).getTime() - now.getTime();

    if (timeUntilExpiry <= 10 * 60 * 1000 && timeUntilExpiry > 0) {
      logSessionOperation(`Warning: Session expires in ${Math.round(timeUntilExpiry / 1000 / 60)} minutes`);
    }

    if (timeUntilExpiry <= 0) {
      handleSessionExpiry();
    }
  };

  useEffect(() => {
    if (currentSessionIdRef.current !== sessionId) {
      logSessionOperation('SessionId changed', `${currentSessionIdRef.current} -> ${sessionId}`);
      currentSessionIdRef.current = sessionId;

      if (isCurrentSessionValid()) {
        logSessionOperation('URL sessionId matches current valid session, skipping initialization');
        setIsLoading(false);
        return;
      }

      initializationRef.current = false;
    }
  }, [sessionId, session.id, session.isValid]);

  useEffect(() => {
    if (initializationRef.current) {
      logSessionOperation('Initialization already in progress, skipping...');
      return;
    }

    if (isCurrentSessionValid()) {
      logSessionOperation('Current session matches URL sessionId and is valid, skipping initialization');
      setIsLoading(false);
      return;
    }

    initializationRef.current = true;

    const initializeSession = async () => {
      logSessionOperation('============ SESSION INITIALIZATION START ============');
      logSessionOperation('URL sessionId', sessionId);
      logSessionOperation('Current app session', session.id || 'None');

      setIsLoading(true);
      setError(null);

      try {
        if (sessionId) {
          logSessionOperation('URL contains sessionId, attempting restoration...');
          const isValid = await validateAndRestoreSession(sessionId);

          if (isValid) {
            logSessionOperation('✅ Successfully restored session from URL');
            return;
          } else {
            logSessionOperation('❌ Failed to restore session, creating new one');
            const newSessionId = await createNewSession();
            redirectToSession(newSessionId);
            return;
          }
        }

        if (session.id && session.isValid) {
          logSessionOperation('No URL sessionId but current session is valid, redirecting to current session');
          redirectToSession(session.id);
          return;
        }

        logSessionOperation('No sessionId in URL and no valid session, creating new session...');
        const newSessionId = await createNewSession();
        redirectToSession(newSessionId);

      } catch (err: unknown) {
        handleSessionError(err, 'session initialization', false);
        await attemptFallbackSessionCreation();
      } finally {
        logSessionOperation('============ SESSION INITIALIZATION END ============');
        setIsLoading(false);
      }
    };

    initializeSession();
  }, [sessionId, navigate]);

  useEffect(() => {
    if (!session.id || !session.expiresAt) return;

    const interval = setInterval(checkSessionExpiry, 30000);
    return () => clearInterval(interval);
  }, [session.id, session.expiresAt, navigate, clearSession, addError]);

  const sessionData: SessionData | null = session.id ? {
    id: session.id,
    createdAt: new Date(),
    expiresAt: session.expiresAt!,
    isValid: session.isValid,
    fileCount: session.fileCount,
    maxFiles: session.maxFiles,
    projectState: session.projectState || 'setup',
    projectData: session.projectData,
    downloadUrl: session.downloadUrl || ''
  } : null;

  return {
    session: sessionData,
    isLoading,
    error,
    createNewSession,
    validateSession: validateAndRestoreSession
  };
};
