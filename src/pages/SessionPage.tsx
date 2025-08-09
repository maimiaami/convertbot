import React from 'react';
import { useParams } from 'react-router-dom';
import { useSession } from '../hooks/useSession';
import Header from '../components/Header';
import MainContent from '../components/MainContent';
import Footer from '../components/Footer';

const SessionPage: React.FC = () => {
  const params = useParams();
  const sessionId = params.sessionId;

  const { session, isLoading, error } = useSession(sessionId);

  if (isLoading) {
    return (
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          height: '100vh',
          flexDirection: 'column',
          gap: '1rem'
        }}>
          <div style={{ fontSize: '1.2rem', color: '#8b7355' }}>
            Loading session...
          </div>
          <div style={{
            width: '50px',
            height: '50px',
            border: '3px solid #f3f3f3',
            borderTop: '3px solid #FCA847',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite'
          }} />
        </div>
    );
  }

  if (error) {
    return (
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          height: '100vh',
          flexDirection: 'column',
          gap: '1rem',
          color: '#e53e3e'
        }}>
          <h2>Session Error</h2>
          <p>{error}</p>
          <p style={{ color: '#8b7355', fontSize: '0.9rem' }}>
            Redirecting to new session...
          </p>
        </div>
    );
  }

  if (!session) {
    return (
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          height: '100vh',
          color: '#8b7355'
        }}>
          Session not found. Redirecting...
        </div>
    );
  }

  return (
      <div className="App">
        <Header />
        <MainContent />
        <Footer />

        {/* 개발용 세션 정보 표시 (나중에 제거) */}
        <div style={{
          position: 'fixed',
          bottom: '5px',
          right: '5px',
          background: 'rgba(0,0,0,0.8)',
          color: 'white',
          padding: '0.5rem',
          borderRadius: '4px',
          fontSize: '0.7rem',
          zIndex: 1000
        }}>
          Session: {session.id}<br />
          Expires: {new Date(session.expiresAt).toLocaleTimeString()}<br />
          Files: {session.fileCount}/{session.maxFiles}<br />
        </div>
      </div>
  );
};

export default SessionPage;
