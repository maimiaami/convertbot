import React from 'react';
import { useNavigate } from 'react-router-dom';

interface ProjectErrorProps {
  errorMessage?: string;
  onNewProject: () => void;
}

const ProjectError: React.FC<ProjectErrorProps> = ({
  errorMessage = "프로젝트 생성 중 알 수 없는 오류가 발생했습니다."
}) => {
  const navigate = useNavigate();

  const handleNewProject = () => {
    // 완전히 새로운 세션으로 이동
    navigate('/', { replace: true });
  };

  return (
      <div className="project-result-section">
        <div className="result-header">
          <h3>Generated Spring Boot Project</h3>
          <div className="result-actions">
            <button className="reset-btn" onClick={handleNewProject}>
              🔄 새 프로젝트
            </button>
          </div>
        </div>
        
        <div className="project-structure">
          <div className="error-display">
            <div className="error-status">
              <div className="error-icon-large">
                ⚠️
              </div>
              <div className="error-content">
                <h4 className="error-title">프로젝트 생성 실패</h4>
                <p className="error-message">{errorMessage}</p>
              </div>
            </div>
            
            <div className="error-suggestions">
              <h5>문제 해결 방법:</h5>
              <div className="suggestion-list">
                <div className="suggestion-item">
                  <span className="suggestion-icon">📋</span>
                  <span>CSV 파일 형식이 올바른지 확인해주세요</span>
                </div>
                <div className="suggestion-item">
                  <span className="suggestion-icon">⚙️</span>
                  <span>프로젝트 설정 정보가 정확한지 확인해주세요</span>
                </div>
                <div className="suggestion-item">
                  <span className="suggestion-icon">🌐</span>
                  <span>네트워크 연결 상태를 확인해주세요</span>
                </div>
                <div className="suggestion-item">
                  <span className="suggestion-icon">🔄</span>
                  <span>새 프로젝트로 다시 시도해주세요</span>
                </div>
              </div>
              
              <div className="error-action-container">
                <button className="new-project-action-btn" onClick={handleNewProject}>
                  새 프로젝트 시작하기
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
  );
};

export default ProjectError;
