import React from 'react';

interface ProjectResultProps {
  projectStructure: string;
  onDownload: () => void;
  onReset: () => void;
}

const ProjectResult: React.FC<ProjectResultProps> = ({
                                                       projectStructure,
                                                       onDownload,
                                                       onReset
                                                     }) => {
  return (
      <div className="project-result-section">
        <div className="result-header">
          <h3>Generated Spring Boot Project</h3>
          <div className="result-actions">
            <button className="reset-btn" onClick={onReset}>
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
