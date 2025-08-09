import React, { useState } from 'react';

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
  // setPackageName은 제거 - 자동 생성되므로 불필요
  group: string;
  setGroup: (value: string) => void;
  artifact: string;
  setArtifact: (value: string) => void;

  // Generate button props
  onGenerate: () => void;
  isGenerating: boolean;
  isUploading: boolean;
}

interface TooltipProps {
  content: string;
  children: React.ReactNode;
}

const Tooltip: React.FC<TooltipProps> = ({ content, children }) => {
  const [isVisible, setIsVisible] = useState(false);

  return (
      <div
          className="tooltip-container"
          onMouseEnter={() => setIsVisible(true)}
          onMouseLeave={() => setIsVisible(false)}
      >
        {children}
        {isVisible && (
            <div className="tooltip">
              <div
                  className="tooltip-content"
                  dangerouslySetInnerHTML={{ __html: content }}
              />
            </div>
        )}
      </div>
  );
};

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
                                                     group,
                                                     setGroup,
                                                     artifact,
                                                     setArtifact,
                                                     onGenerate,
                                                     isGenerating,
                                                     isUploading
                                                   }) => {

  const tooltipContents = {
    name: `
      <div class="tooltip-header">Name</div>
      <ul class="tooltip-list">
        <li>프로젝트의 <strong>이름</strong>입니다</li>
        <li>IDE에서 표시되는 프로젝트명으로 사용됩니다</li>
        <li>예: "My Spring Boot App", "E-commerce API"</li>
      </ul>
    `,
    springBoot: `
      <div class="tooltip-header">Spring Boot</div>
      <ul class="tooltip-list">
        <li>사용할 <strong>Spring Boot 버전</strong>을 선택하는 필드입니다</li>
        <li>안정적인 릴리스 버전(GA)이나 스냅샷/마일스톤 버전 중 선택할 수 있습니다</li>
        <li>예: "3.2.0", "3.1.5"</li>
      </ul>
    `,
    description: `
      <div class="tooltip-header">Description</div>
      <ul class="tooltip-list">
        <li>프로젝트에 대한 <strong>간단한 설명</strong>입니다</li>
        <li><code>pom.xml</code>(Maven) 또는 <code>build.gradle</code>(Gradle)의 description 필드에 사용됩니다</li>
        <li>예: "Demo project for Spring Boot"</li>
      </ul>
    `,
    packageName: `
      <div class="tooltip-header">Package name</div>
      <ul class="tooltip-list">
        <li>생성될 Java 패키지의 <strong>루트 패키지명</strong>입니다</li>
        <li>Group ID와 Artifact ID를 조합하여 <strong>자동 생성</strong>됩니다</li>
        <li>예: <code>com.example.myapp</code></li>
        <li><em>이 값은 수정할 수 없으며 자동으로 계산됩니다</em></li>
      </ul>
    `,
    group: `
      <div class="tooltip-header">Group</div>
      <ul class="tooltip-list">
        <li>Maven/Gradle의 <strong>Group ID</strong>입니다</li>
        <li>일반적으로 회사나 조직의 도메인을 역순으로 작성합니다</li>
        <li>패키지 네이밍의 기준이 되며, 프로젝트의 조직적 소속을 나타냅니다</li>
        <li>예: <code>com.company</code>, <code>org.springframework</code></li>
      </ul>
    `,
    artifact: `
      <div class="tooltip-header">Artifact</div>
      <ul class="tooltip-list">
        <li>Maven/Gradle의 <strong>Artifact ID</strong>입니다</li>
        <li>프로젝트의 <strong>고유 식별자</strong>로, JAR/WAR 파일명의 기준이 됩니다</li>
        <li>일반적으로 프로젝트명을 kebab-case나 lowercase로 작성합니다</li>
        <li>예: <code>my-spring-app</code>, <code>ecommerce-api</code></li>
      </ul>
    `
  };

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
              disabled={uploadedFiles.length === 0 || isGenerating || isUploading}
          >
            {isUploading ? '업로드중...' : isGenerating ? '생성중...' : 'Generate Project'}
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
                  <Tooltip content={tooltipContents.name}>
                    <label>Name:</label>
                  </Tooltip>
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)}/>
                </div>
                <div className="metadata-row">
                  <Tooltip content={tooltipContents.springBoot}>
                    <label>Spring Boot:</label>
                  </Tooltip>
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
                  <Tooltip content={tooltipContents.description}>
                    <label>Description:</label>
                  </Tooltip>
                  <input type="text" value={description} onChange={(e) => setDescription(e.target.value)}/>
                </div>
                <div className="metadata-row">
                  <Tooltip content={tooltipContents.packageName}>
                    <label>Package name:</label>
                  </Tooltip>
                  <input
                      type="text"
                      value={packageName}
                      disabled
                      className="disabled-input"
                      placeholder="자동 생성됨 (Group + Artifact)"
                  />
                </div>
              </div>

              {/* Third Row: Group / Artifact */}
              <div className="metadata-row-pair">
                <div className="metadata-row">
                  <Tooltip content={tooltipContents.group}>
                    <label>Group:</label>
                  </Tooltip>
                  <input type="text" value={group} onChange={(e) => setGroup(e.target.value)}/>
                </div>
                <div className="metadata-row">
                  <Tooltip content={tooltipContents.artifact}>
                    <label>Artifact:</label>
                  </Tooltip>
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
