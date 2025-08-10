import React, { useState } from 'react';
import type { FileInfo } from '../services/api';

interface ProjectSetupProps {
  uploadedFiles: FileInfo[];
  onFileUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveFile: (index: number) => void;
  name: string;
  setName: (value: string) => void;
  springBootVersion: string;
  setSpringBootVersion: (value: string) => void;
  description: string;
  setDescription: (value: string) => void;
  packageName: string;
  group: string;
  setGroup: (value: string) => void;
  artifact: string;
  setArtifact: (value: string) => void;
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
        <li>This is the <strong>project name</strong></li>
        <li>Used as the display name in your IDE</li>
        <li>Examples: "My Spring Boot App", "E-commerce API"</li>
      </ul>
    `,
    springBoot: `
      <div class="tooltip-header">Spring Boot</div>
      <ul class="tooltip-list">
        <li>Select the <strong>Spring Boot version</strong> to use</li>
        <li>Choose between stable release versions (GA) or snapshot/milestone versions</li>
        <li>Examples: "3.2.0", "3.1.5"</li>
      </ul>
    `,
    description: `
      <div class="tooltip-header">Description</div>
      <ul class="tooltip-list">
        <li>A <strong>brief description</strong> of your project</li>
        <li>Used in the description field of <code>pom.xml</code> (Maven) or <code>build.gradle</code> (Gradle)</li>
        <li>Example: "Demo project for Spring Boot"</li>
      </ul>
    `,
    packageName: `
      <div class="tooltip-header">Package name</div>
      <ul class="tooltip-list">
        <li>The <strong>root package name</strong> for generated Java classes</li>
        <li><strong>Automatically generated</strong> by combining Group ID and Artifact ID</li>
        <li>Example: <code>com.example.myapp</code></li>
        <li><em>This value cannot be modified and is automatically calculated</em></li>
      </ul>
    `,
    group: `
      <div class="tooltip-header">Group</div>
      <ul class="tooltip-list">
        <li>The Maven/Gradle <strong>Group ID</strong></li>
        <li>Typically written as your company or organization domain in reverse order</li>
        <li>Forms the basis for package naming and indicates organizational ownership</li>
        <li>Examples: <code>com.company</code>, <code>org.springframework</code></li>
      </ul>
    `,
    artifact: `
      <div class="tooltip-header">Artifact</div>
      <ul class="tooltip-list">
        <li>The Maven/Gradle <strong>Artifact ID</strong></li>
        <li>A <strong>unique identifier</strong> for your project, used as the basis for JAR/WAR file names</li>
        <li>Typically written in kebab-case or lowercase</li>
        <li>Examples: <code>my-spring-app</code>, <code>ecommerce-api</code></li>
      </ul>
    `
  };

  return (
    <>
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
                  ? `${uploadedFiles.length} CSV files selected`
                  : 'Upload CSV files (max 20)'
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
          {isUploading ? 'Uploading...' : isGenerating ? 'Generating...' : 'Generate Project'}
        </button>
      </div>

      {uploadedFiles.length > 0 && (
        <div className="uploaded-files-section">
          <h3>Uploaded CSV Files ({uploadedFiles.length}/20)</h3>
          <div className="files-list">
            {uploadedFiles.map((fileInfo, index) => (
              <div key={index} className="file-item">
                <div className="file-info">
                  <span className="file-icon">📄</span>
                  <span className="file-name">{fileInfo.filename}</span>
                  <span className="file-size">({(fileInfo.size / 1024).toFixed(1)} KB)</span>
                </div>
                <button
                  className="remove-file-btn"
                  onClick={() => onRemoveFile(index)}
                  title="Remove file"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="project-config-section">
        <div className="metadata-section">
          <h3>Project Metadata</h3>
          <div className="metadata-grid">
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
                  placeholder="Auto-generated (Group + Artifact)"
                />
              </div>
            </div>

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
