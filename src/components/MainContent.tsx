import React, { useState, useEffect } from 'react';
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
import './MainContent.css';

interface MainContentProps {
  sessionId?: string;
}

const MainContent: React.FC<MainContentProps> = ({ sessionId }) => {
  const [projectState, setProjectState] = useState<ProjectState>('setup');
  const [name, setName] = useState('demo');
  const [springBootVersion, setSpringBootVersion] = useState('4.0.0 (SNAPSHOT)');
  const [description, setDescription] = useState('Demo project for Spring Boot');
  const [group, setGroup] = useState('com.example');
  const [artifact, setArtifact] = useState('demo');
  const [projectStructure, setProjectStructure] = useState<string>('');
  const [downloadUrl, setDownloadUrl] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isStateLoaded, setIsStateLoaded] = useState(false);

  const { session, isLoading: isSessionLoading } = useSession(sessionId);
  const { uploadedFiles, isUploading, isLoadingFiles, uploadFile, deleteFile, loadFiles, resetFiles } = useFileUpload();
  const { addPopup } = usePopup();

  const packageName = React.useMemo(() => {
    if (!group.trim() || !artifact.trim()) {
      return '';
    }
    const cleanGroup = group.trim().toLowerCase();
    const cleanArtifact = artifact.trim().toLowerCase().replace(/[^a-zA-Z0-9]/g, '');
    return `${cleanGroup}.${cleanArtifact}`;
  }, [group, artifact]);

  const showPopup = (message: string, type: 'error' | 'warning' | 'info' = 'error') => {
    addPopup(message, type);
  };

  const updateSessionState = async (newState: ProjectState, projectData?: {
    name: string;
    springBootVersion: string;
    description: string;
    group: string;
    artifact: string;
    projectStructure?: string;
  }) => {
    if (!session?.id) return;

    try {
      const updateData = projectData || {
        name,
        springBootVersion,
        description,
        group,
        artifact,
        projectStructure
      };

      await apiClient.updateSessionState(session.id, {
        projectState: newState,
        projectData: updateData
      });

      console.log('[MainContent] Session state updated:', newState);
    } catch (error: unknown) {
      console.error('[MainContent] Failed to update session state:', error);
      showPopup('Failed to update session state.', 'warning');
    }
  };

  const handleNewProject = () => {
    setProjectState('setup');
    setProjectStructure('');
    setDownloadUrl('');
    setErrorMessage('');
    
    resetFiles();
    
    setName('demo');
    setSpringBootVersion('4.0.0 (SNAPSHOT)');
    setDescription('Demo project for Spring Boot');
    setGroup('com.example');
    setArtifact('demo');
    
    showPopup('Starting new project.', 'info');
  };

  useEffect(() => {
    if (session?.id && !isStateLoaded) {
      console.log('[MainContent] Session ready, loading session state and files:', session.id);

      if (session.projectState) {
        console.log('[MainContent] Restoring project state:', session.projectState);
        setProjectState(session.projectState);

        if (session.projectData) {
          setName(session.projectData.name);
          setSpringBootVersion(session.projectData.springBootVersion);
          setDescription(session.projectData.description);
          setGroup(session.projectData.group);
          setArtifact(session.projectData.artifact);
          if (session.projectData.projectStructure) {
            setProjectStructure(session.projectData.projectStructure);
          }
        }

        if (session.projectState === 'failed') {
          setErrorMessage('Previous project generation failed.');
        } else if (session.projectState === 'generating') {
          console.log('[MainContent] Restored generating state, polling will start');
        }
      }

      setIsStateLoaded(true);
      loadFiles(session.id).catch(err => {
        console.error('[MainContent] Failed to load files:', getErrorMessage(err));
      });
    } else if (!session?.id) {
      resetFiles();
      setIsStateLoaded(false);
      setProjectState('setup');
    }
  }, [session?.id, session?.projectState, session?.projectData, isStateLoaded, loadFiles, resetFiles]);

  const handleGenerate = async () => {
    console.log('[MainContent] Generate button clicked, running validation...');

    const validationErrors = validateProjectSettings();
    if (validationErrors.length > 0) {
      console.log('[MainContent] Validation failed:', validationErrors);
      showPopup(validationErrors[0], 'warning');
      return;
    }

    if (!session?.id) {
      showPopup('Session is not ready. Please try again in a moment.', 'error');
      return;
    }

    try {
      console.log('[MainContent] Starting project generation...');
      
      setErrorMessage('');
      
      await updateSessionState('generating', {
        name,
        springBootVersion,
        description,
        group,
        artifact
      });
      
      setProjectState('generating');
      
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      const response = await apiClient.generateProject(session.id);
      console.log('[MainContent] Project generation request sent:', response);

      if (response.status === 'generating') {
        showPopup('Project generation started. Please wait...', 'info');
      } else if (response.status === 'completed' && response.downloadUrl) {
        setProjectState('completed');
        setDownloadUrl(response.downloadUrl);
        setProjectStructure(generateProjectStructure());
        showPopup('Project generation completed!', 'info');
      } else if (response.status === 'failed') {
        const errorMsg = response.message || "Project generation request failed immediately.";
        setErrorMessage(errorMsg);
        setProjectState('failed');
        showPopup('Project generation failed.', 'error');
      } else {
        const errorMsg = "Project generation request responded with unexpected state.";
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
  };

  useEffect(() => {
    if (!session?.id || projectState !== 'generating') return;

    const pollProjectStatus = async () => {
      try {
        console.log('[MainContent] Polling project generation status...');
        const sessionData = await apiClient.validateSession(session.id);
        
        if (sessionData.projectState !== 'generating') {
          console.log('[MainContent] Project generation completed:', sessionData.projectState);
          
          if (sessionData.projectState === 'completed' && sessionData.downloadUrl) {
            setProjectState('completed');
            setDownloadUrl(sessionData.downloadUrl);
            setProjectStructure(generateProjectStructure());
            showPopup('Project generation completed!', 'info');
          } else if (sessionData.projectState === 'failed') {
            const errorMsg = "Server reported project generation failure. Please check CSV file format and project settings.";
            setErrorMessage(errorMsg);
            setProjectState('failed');
            showPopup('Project generation failed.', 'error');
          } else if (sessionData.projectState === 'setup') {
            const errorMsg = "Project generation was cancelled. Please try again.";
            setErrorMessage(errorMsg);
            setProjectState('failed');
            showPopup('Project generation was cancelled.', 'error');
          } else {
            const errorMsg = `Unexpected project state: ${sessionData.projectState}`;
            setErrorMessage(errorMsg);
            setProjectState('failed');
            showPopup('Project state error occurred.', 'error');
          }
        }
      } catch (error) {
        console.error('[MainContent] Failed to poll project status:', getErrorMessage(error));
        setErrorMessage(`Error occurred while checking project status: ${getErrorMessage(error)}`);
        setProjectState('failed');
        showPopup('Error occurred while checking project status.', 'error');
      }
    };

    const firstPollTimeout = setTimeout(() => {
      pollProjectStatus();
      const pollInterval = setInterval(pollProjectStatus, 5000);
      
      return () => {
        clearInterval(pollInterval);
      };
    }, 3000);

    return () => {
      clearTimeout(firstPollTimeout);
    };
  }, [session?.id, projectState]);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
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
  };

  const handleRemoveFile = async (indexToRemove: number) => {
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
  };

  const validateProjectSettings = (): string[] => {
    const errors: string[] = [];

    if (uploadedFiles.length === 0) {
      errors.push('Please upload at least 1 CSV file.');
    }

    if (!name.trim()) {
      errors.push('Please enter project Name.');
    }

    if (!springBootVersion.trim()) {
      errors.push('Please select Spring Boot version.');
    }

    if (!description.trim()) {
      errors.push('Please enter project Description.');
    }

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
  };

  const generateProjectStructure = (): string => {
    const packagePath = packageName.replace(/\./g, '/');

    return `${artifact}/
├── src/
│   ├── main/
│   │   ├── java/
│   │   │   └── ${packagePath}/
│   │   │       ├── ${name.charAt(0).toUpperCase() + name.slice(1)}Application.java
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
│               └── ${name.charAt(0).toUpperCase() + name.slice(1)}ApplicationTests.java
├── pom.xml
├── .gitignore
└── README.md`;
  };

  const handleDownload = () => {
    if (downloadUrl) {
      console.log('[MainContent] Downloading project from:', downloadUrl);
      
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      
      try {
        const urlObj = new URL(downloadUrl);
        const pathParts = urlObj.pathname.split('/');
        const filename = pathParts[pathParts.length - 1] || `${artifact}-project.zip`;
        link.download = filename;
      } catch {
        link.download = `${artifact}-project.zip`;
      }
      
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      showPopup('Starting project download.', 'info');
    } else {
      showPopup('Download URL is not ready.', 'error');
    }
  };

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

  return (
    <div className="main-content">
      {projectState === 'setup' && (
        <ProjectSetup
          uploadedFiles={uploadedFiles}
          onFileUpload={handleFileUpload}
          onRemoveFile={handleRemoveFile}
          name={name}
          setName={setName}
          springBootVersion={springBootVersion}
          setSpringBootVersion={setSpringBootVersion}
          description={description}
          setDescription={setDescription}
          packageName={packageName}
          group={group}
          setGroup={setGroup}
          artifact={artifact}
          setArtifact={setArtifact}
          onGenerate={handleGenerate}
          isGenerating={false}
          isUploading={isUploading || isLoadingFiles}
        />
      )}

      {projectState === 'generating' && (
        <GeneratingState />
      )}

      {projectState === 'completed' && (
        <ProjectResult
          projectStructure={projectStructure || generateProjectStructure()}
          onDownload={handleDownload}
        />
      )}

      {projectState === 'failed' && (
        <ProjectError
          errorMessage={errorMessage}
          onNewProject={handleNewProject}
        />
      )}
    </div>
  );
};

export default MainContent;
