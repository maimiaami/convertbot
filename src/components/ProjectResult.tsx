import React from 'react';
import { useNavigate } from 'react-router-dom';

interface ProjectResultProps {
  projectStructure: string;
  onDownload: () => void;
}

const ProjectResult: React.FC<ProjectResultProps> = ({
                                                       projectStructure,
                                                       onDownload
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
            <button className="download-btn" onClick={onDownload}>
              📥 Download Project
            </button>
          </div>
        </div>
        <div className="project-structure">
          <pre className="ascii-tree">{projectStructure}</pre>
        </div>
      </div>
  );
};

export default ProjectResult;
