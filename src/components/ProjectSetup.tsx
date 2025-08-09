import React from 'react';

interface ProjectSetupProps {
  // File upload props
  uploadedFiles: File[];
  onFileUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveFile: (index: number) => void;

  // Project metadata props
  name: string;
  setName: (value: string) => void;
  springBootVersion: string;
  setSpringBootVersion: (value: string) => void;
  description: string;
  setDescription: (value: string) => void;
  packageName: string;
  setPackageName: (value: string) => void;
  group: string;
  setGroup: (value: string) => void;
  artifact: string;
  setArtifact: (value: string) => void;

  // Generate button props
  onGenerate: () => void;
  isGenerating: boolean;
}

const ProjectSetup: React.FC<ProjectSetupProps> = ({
                                                     uploadedFiles,
                                                     onFileUpload,
                                                     onRemoveFile,
                                                     name,
                                                     setName,
                                                     springBootVersion,
                                                     setSpringBootVersion,
                                                     description,
                                                     setDescription,
                                                     packageName,
                                                     setPackageName,
                                                     group,
                                                     setGroup,
                                                     artifact,
                                                     setArtifact,
                                                     onGenerate,
                                                     isGenerating
                                                   }) => {
  return (
      <>
        {/* Upload and Generate Section */}
        <div className="top-section">
          <div className="upload-section">
            <div className={`upload-area ${uploadedFiles.length > 0 ? 'has-file' : ''}`}>
              <input
                  type="file"
                  accept=".csv"
                  multiple
                  onChange={onFileUpload}
                  className="file-input"
                  id="csv-upload"
              />
              <label htmlFor="csv-upload" className="upload-label">
                <div className="upload-icon">📁</div>
                <span>
                {uploadedFiles.length > 0
                    ? `${uploadedFiles.length}개 CSV 파일 선택됨`
                    : 'CSV 파일 업로드 (최대 20개)'
                }
              </span>
              </label>
            </div>
          </div>

          <button
              className="generate-btn"
              onClick={onGenerate}
              disabled={isGenerating || uploadedFiles.length === 0}
          >
            {isGenerating ? '생성 중...' : 'Generate Project'}
          </button>
        </div>

        {/* Uploaded Files Display */}
        {uploadedFiles.length > 0 && (
            <div className="uploaded-files-section">
              <h3>업로드된 CSV 파일들 ({uploadedFiles.length}/20)</h3>
              <div className="files-list">
                {uploadedFiles.map((file, index) => (
                    <div key={index} className="file-item">
                      <div className="file-info">
                        <span className="file-icon">📄</span>
                        <span className="file-name">{file.name}</span>
                        <span className="file-size">({(file.size / 1024).toFixed(1)} KB)</span>
                      </div>
                      <button
                          className="remove-file-btn"
                          onClick={() => onRemoveFile(index)}
                          title="파일 제거"
                      >
                        ✕
                      </button>
                    </div>
                ))}
              </div>
            </div>
        )}

        {/* Project Configuration */}
        <div className="project-config-section">
          <div className="metadata-section">
            <h3>Project Metadata</h3>
            <div className="metadata-grid">
              {/* First Row: Name / Spring Boot */}
              <div className="metadata-row-pair">
                <div className="metadata-row">
                  <label>Name:</label>
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)}/>
                </div>
                <div className="metadata-row">
                  <label>Spring Boot:</label>
                  <select value={springBootVersion} onChange={(e) => setSpringBootVersion(e.target.value)}>
                    <option value="4.0.0 (SNAPSHOT)">4.0.0 (SNAPSHOT)</option>
                    <option value="3.5.5 (SNAPSHOT)">3.5.5 (SNAPSHOT)</option>
                    <option value="3.4.9 (SNAPSHOT)">3.4.9 (SNAPSHOT)</option>
                  </select>
                </div>
              </div>

              {/* Second Row: Description / Package name */}
              <div className="metadata-row-pair">
                <div className="metadata-row">
                  <label>Description:</label>
                  <input type="text" value={description} onChange={(e) => setDescription(e.target.value)}/>
                </div>
                <div className="metadata-row">
                  <label>Package name:</label>
                  <input type="text" value={packageName} onChange={(e) => setPackageName(e.target.value)}/>
                </div>
              </div>

              {/* Third Row: Group / Artifact */}
              <div className="metadata-row-pair">
                <div className="metadata-row">
                  <label>Group:</label>
                  <input type="text" value={group} onChange={(e) => setGroup(e.target.value)}/>
                </div>
                <div className="metadata-row">
                  <label>Artifact:</label>
                  <input type="text" value={artifact} onChange={(e) => setArtifact(e.target.value)}/>
                </div>
              </div>
            </div>
          </div>
        </div>
      </>
  );
};

export default ProjectSetup;
