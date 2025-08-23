import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSession } from '../hooks/useSession';
import { useFileUpload } from '../hooks/useFileUpload';
import { apiClient } from '../services/api';
import { getErrorMessage } from '../types/error';
import { usePopup } from './PopupContext';
import ProjectSetup from './ProjectSetup';
import GeneratingState from './GeneratingState';
import ProjectResult from './ProjectResult';
import ProjectError from './ProjectError';
import type { ProjectState } from '../types/session';
import { AppPrefix } from '../config/AppConsts';
import './MainContent.css';

interface MainContentProps {
  sessionId?: string;
}

interface ProjectData {
  name: string;
  springBootVersion: string;
  description: string;
  group: string;
  artifact: string;
  projectStructure?: string;
}

const DEFAULT_PROJECT_DATA: ProjectData = {
  name: 'demo',
  springBootVersion: '4.0.0 (SNAPSHOT)',
  description: 'Demo project for Spring Boot',
  group: 'com.example',
  artifact: 'demo'
};

const MainContent: React.FC<MainContentProps> = ({ sessionId }) => {
  const [projectState, setProjectState] = useState<ProjectState>('setup');
  const [projectData, setProjectData] = useState<ProjectData>(DEFAULT_PROJECT_DATA);
  const [projectStructure, setProjectStructure] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isStateLoaded, setIsStateLoaded] = useState(false);

  const { session, isLoading: isSessionLoading } = useSession(sessionId, AppPrefix.CSV2Spring);
  const { 
    uploadedFiles, 
    isUploading, 
    isLoadingFiles, 
    uploadFile, 
    deleteFile, 
    loadFiles, 
    resetFiles 
  } = useFileUpload();
  const { addPopup } = usePopup();

  const packageName = useMemo(() => {
    const { group, artifact } = projectData;
    if (!group.trim() || !artifact.trim()) return '';
    
    const cleanGroup = group.trim().toLowerCase();
    const cleanArtifact = artifact.trim().toLowerCase().replace(/[^a-zA-Z0-9]/g, '');
    return `${cleanGroup}.${cleanArtifact}`;
  }, [projectData.group, projectData.artifact]);

  const showPopup = useCallback((message: string, type: 'error' | 'warning' | 'info' = 'error') => {
    addPopup(message, type);
  }, [addPopup]);

  const updateProjectData = useCallback((updates: Partial<ProjectData>) => {
    setProjectData(prev => ({ ...prev, ...updates }));
  }, []);

  const clearPolling = useCallback(() => {
    if (session?.id) {
      apiClient.stopPolling(session.id);
    }
  }, [session?.id]);

  const updateSessionState = useCallback(async (newState: ProjectState, data?: ProjectData) => {
    if (!session?.id) return;

    const updateData = data || projectData;
    
    try {
      await apiClient.updateSessionState(session.id, {
        projectState: newState,
        projectData: updateData
      });
    } catch (error: unknown) {
      console.error('[MainContent] Failed to update session state:', error);
      showPopup('Failed to update session state.', 'warning');
    }
  }, [session?.id, projectData, showPopup]);

  const resetToDefaultState = useCallback(() => {
    clearPolling();
    setProjectState('setup');
    setProjectStructure('');
    setDownloadUrl('');
    setErrorMessage('');
    setProjectData(DEFAULT_PROJECT_DATA);
    resetFiles();
  }, [clearPolling, resetFiles]);

  const handleNewProject = useCallback(() => {
    resetToDefaultState();
    showPopup('Starting new project.', 'info');
  }, [resetToDefaultState, showPopup]);

  const validateProjectSettings = useCallback((): string[] => {
    const errors: string[] = [];

    if (uploadedFiles.length === 0) {
      errors.push('Please upload at least 1 CSV file.');
    }

    const { name, springBootVersion, description, group, artifact } = projectData;

    if (!name.trim()) errors.push('Please enter project Name.');
    if (!springBootVersion.trim()) errors.push('Please select Spring Boot version.');
    if (!description.trim()) errors.push('Please enter project Description.');

    if (!group.trim()) {
      errors.push('Please enter Group ID.');
    } else if (!/^[a-z0-9]+(\.+[a-z0-9]+)*$/.test(group.trim())) {
      errors.push('Group ID can only contain lowercase letters, numbers, and dots. (e.g., com.example)');
    }

    if (!artifact.trim()) {
      errors.push('Please enter Artifact ID.');
    } else if (!/^[a-z0-9-]+$/.test(artifact.trim())) {
      errors.push('Artifact ID can only contain lowercase letters, numbers, and hyphens. (e.g., demo-project)');
    }

    if (!packageName.trim()) {
      errors.push('Package Name was not generated. Please check Group and Artifact.');
    }

    return errors;
  }, [uploadedFiles.length, projectData, packageName]);

  const generateProjectStructure = useCallback((): string => {
    const { name, artifact } = projectData;
    const packagePath = packageName.replace(/\./g, '/');
    const appClassName = name.charAt(0).toUpperCase() + name.slice(1);

    return `${artifact}/
├── src/
│   ├── main/
│   │   ├── java/
│   │   │   └── ${packagePath}/
│   │   │       ├── ${appClassName}Application.java
│   │   │       ├── controller/
│   │   │       ├── service/
│   │   │       ├── repository/
│   │   │       └── model/
│   │   └── resources/
│   │       ├── application.properties
│   │       ├── static/
│   │       └── templates/
│   └── test/
│       └── java/
│           └── ${packagePath}/
│               └── ${appClassName}ApplicationTests.java
├── pom.xml
├── .gitignore
└── README.md`;
  }, [projectData, packageName]);

  const handleGenerate = useCallback(async () => {
    const validationErrors = validateProjectSettings();
    if (validationErrors.length > 0) {
      showPopup(validationErrors[0], 'warning');
      return;
    }

    if (!session?.id) {
      showPopup('Session is not ready. Please try again in a moment.', 'error');
      return;
    }

    try {
      clearPolling();
      setErrorMessage('');
      
      await updateSessionState('generating', projectData);
      setProjectState('generating');

      const result = await apiClient.generateProjectAndWait(session.id);

      if (result.status === 'completed' && result.downloadUrl) {
        setProjectState('completed');
        setDownloadUrl(result.downloadUrl);
        setProjectStructure(generateProjectStructure());
        showPopup('Project generation completed!', 'info');
      } else if (result.status === 'failed') {
        const errorMsg = result.error || 'Project generation failed.';
        setErrorMessage(errorMsg);
        setProjectState('failed');
        showPopup('Project generation failed.', 'error');
      }
    } catch (error: unknown) {
      console.error('[MainContent] Project generation failed:', error);
      const errorMsg = `Error occurred during project generation: ${getErrorMessage(error)}`;
      setErrorMessage(errorMsg);
      setProjectState('failed');
      showPopup(`Project generation failed: ${getErrorMessage(error)}`, 'error');
    }
  }, [
    validateProjectSettings,
    session?.id,
    projectData,
    clearPolling,
    updateSessionState,
    generateProjectStructure,
    showPopup
  ]);

  const handleFileUpload = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!session?.id) {
      showPopup('Session is not ready. Please try again in a moment.', 'error');
      return;
    }

    if (projectState !== 'setup') {
      showPopup('Cannot add files after project generation has started.', 'warning');
      return;
    }

    const files = Array.from(event.target.files || []);
    const csvFiles = files.filter(file => file.name.toLowerCase().endsWith('.csv'));

    if (csvFiles.length === 0) {
      showPopup('Only CSV files can be uploaded.', 'warning');
      return;
    }

    const totalFiles = uploadedFiles.length + csvFiles.length;
    if (totalFiles > (session.maxFiles || 20)) {
      showPopup(
        `Maximum ${session.maxFiles || 20} files can be uploaded.\nCurrent: ${uploadedFiles.length} files, Adding: ${csvFiles.length} files`,
        'error'
      );
      return;
    }

    for (const file of csvFiles) {
      try {
        await uploadFile(session.id, file);
        showPopup(`${file.name} file uploaded successfully.`, 'info');
      } catch (error: unknown) {
        console.error('Upload error:', error);
        showPopup(`Failed to upload ${file.name}: ${getErrorMessage(error)}`, 'error');
      }
    }

    event.target.value = '';
  }, [session, projectState, uploadedFiles.length, uploadFile, showPopup]);

  const handleRemoveFile = useCallback(async (indexToRemove: number) => {
    if (!session?.id) {
      showPopup('Session is not ready.', 'error');
      return;
    }

    if (projectState !== 'setup') {
      showPopup('Cannot delete files after project generation has started.', 'warning');
      return;
    }

    const fileToRemove = uploadedFiles[indexToRemove];
    if (!fileToRemove) {
      showPopup('File to delete not found.', 'error');
      return;
    }

    try {
      await deleteFile(session.id, fileToRemove.fileId);
      showPopup(`${fileToRemove.filename} file removed.`, 'info');
    } catch (error: unknown) {
      console.error('Delete error:', error);
      showPopup(`Failed to delete file: ${getErrorMessage(error)}`, 'error');
    }
  }, [session?.id, projectState, uploadedFiles, deleteFile, showPopup]);

  const handleDownload = useCallback(() => {
    if (!downloadUrl) {
      showPopup('Download URL is not ready.', 'error');
      return;
    }

    const link = document.createElement('a');
    link.href = downloadUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';

    try {
      const urlObj = new URL(downloadUrl);
      const pathParts = urlObj.pathname.split('/');
      const filename = pathParts[pathParts.length - 1] || `${projectData.artifact}-project.zip`;
      link.download = filename;
    } catch {
      link.download = `${projectData.artifact}-project.zip`;
    }

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showPopup('Starting project download.', 'info');
  }, [downloadUrl, projectData.artifact, showPopup]);

  useEffect(() => {
    return () => {
      apiClient.stopAllPolling();
    };
  }, []);

  useEffect(() => {
    if (!session?.id || isStateLoaded) return;

    const loadSessionState = () => {
      if (session.projectState) {
        setProjectState(session.projectState);

        if (session.projectData) {
          setProjectData(session.projectData);
          if (session.projectData.projectStructure) {
            setProjectStructure(session.projectData.projectStructure);
          }
        }

        if (session.projectState === 'failed') {
          setErrorMessage('Previous project generation failed.');
        }
      }

      setIsStateLoaded(true);
      loadFiles(session.id).catch(err => {
        console.error('[MainContent] Failed to load files:', getErrorMessage(err));
      });
    };

    loadSessionState();
  }, [session?.id, session?.projectState, session?.projectData, isStateLoaded, loadFiles]);

  useEffect(() => {
    if (!session?.id) {
      resetFiles();
      setIsStateLoaded(false);
      setProjectState('setup');
    }
  }, [session?.id, resetFiles]);

  useEffect(() => {
    if (session?.id && projectState !== 'generating') {
      clearPolling();
    }
  }, [session?.id, projectState, clearPolling]);

  if (isSessionLoading || !isStateLoaded) {
    return (
      <div className="main-content">
        <div className="loading-container">
          <div className="loading-spinner"></div>
          <p>Preparing session...</p>
        </div>
      </div>
    );
  }

  const renderContent = () => {
    switch (projectState) {
      case 'setup':
        return (
          <ProjectSetup
            uploadedFiles={uploadedFiles}
            onFileUpload={handleFileUpload}
            onRemoveFile={handleRemoveFile}
            name={projectData.name}
            setName={(name) => updateProjectData({ name })}
            springBootVersion={projectData.springBootVersion}
            setSpringBootVersion={(springBootVersion) => updateProjectData({ springBootVersion })}
            description={projectData.description}
            setDescription={(description) => updateProjectData({ description })}
            packageName={packageName}
            group={projectData.group}
            setGroup={(group) => updateProjectData({ group })}
            artifact={projectData.artifact}
            setArtifact={(artifact) => updateProjectData({ artifact })}
            onGenerate={handleGenerate}
            isGenerating={false}
            isUploading={isUploading || isLoadingFiles}
          />
        );

      case 'generating':
        return <GeneratingState />;

      case 'completed':
        return (
          <ProjectResult
            projectStructure={projectStructure || generateProjectStructure()}
            onDownload={handleDownload}
          />
        );

      case 'failed':
        return (
          <ProjectError
            errorMessage={errorMessage}
            onNewProject={handleNewProject}
          />
        );

      default:
        return null;
    }
  };

  return <div className="main-content">{renderContent()}</div>;
};

export default MainContent;
