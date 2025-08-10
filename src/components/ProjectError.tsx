import React from 'react';
import { useNavigate } from 'react-router-dom';

interface ProjectErrorProps {
  errorMessage?: string;
  onNewProject: () => void;
}

const ProjectError: React.FC<ProjectErrorProps> = ({
  errorMessage = "An unknown error occurred during project generation."
}) => {
  const navigate = useNavigate();

  const handleNewProject = () => {
    navigate('/', { replace: true });
  };

  return (
      <div className="project-result-section">
        <div className="result-header">
          <h3>Generated Spring Boot Project</h3>
          <div className="result-actions">
            <button className="reset-btn" onClick={handleNewProject}>
              🔄 New Project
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
                <h4 className="error-title">Project Generation Failed</h4>
                <p className="error-message">{errorMessage}</p>
              </div>
            </div>
            
            <div className="error-suggestions">
              <h5>Troubleshooting Steps:</h5>
              <div className="suggestion-list">
                <div className="suggestion-item">
                  <span className="suggestion-icon">📋</span>
                  <span>Please verify your CSV file format is correct</span>
                </div>
                <div className="suggestion-item">
                  <span className="suggestion-icon">⚙️</span>
                  <span>Please check your project configuration settings</span>
                </div>
                <div className="suggestion-item">
                  <span className="suggestion-icon">🌐</span>
                  <span>Please check your network connection</span>
                </div>
                <div className="suggestion-item">
                  <span className="suggestion-icon">🔄</span>
                  <span>Please try again with a new project</span>
                </div>
              </div>
              
              <div className="error-action-container">
                <button className="new-project-action-btn" onClick={handleNewProject}>
                  Start New Project
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
  );
};

export default ProjectError;
