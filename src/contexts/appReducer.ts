import type { AppState, AppAction } from '../types/app';

export const initialState: AppState = {
  session: {
    id: null,
    isValid: false,
    expiresAt: null,
    fileCount: 0,
    maxFiles: 20,
  },
  uploads: {
    files: [],
    isUploading: false,
    progress: {},
  },
  generation: {
    isGenerating: false,
    progress: '',
    downloadUrl: null,
    projectStructure: null,
  },
  errors: [],
};

export const appReducer = (state: AppState, action: AppAction): AppState => {
  switch (action.type) {
    case 'SET_SESSION':
      return {
        ...state,
        session: {
          ...action.payload,
          isValid: true,
        },
      };

    case 'CLEAR_SESSION':
      return {
        ...state,
        session: {
          id: null,
          isValid: false,
          expiresAt: null,
          fileCount: 0,
          maxFiles: 20,
        },
      };

    case 'UPDATE_SESSION_FILE_COUNT':
      return {
        ...state,
        session: {
          ...state.session,
          fileCount: action.payload,
        },
      };

    case 'ADD_UPLOAD_FILE':
      return {
        ...state,
        uploads: {
          ...state.uploads,
          files: [...state.uploads.files, action.payload],
        },
      };

    case 'UPDATE_UPLOAD_PROGRESS':
      return {
        ...state,
        uploads: {
          ...state.uploads,
          progress: {
            ...state.uploads.progress,
            [action.payload.filename]: action.payload.progress,
          },
        },
      };

    case 'SET_UPLOADING':
      return {
        ...state,
        uploads: {
          ...state.uploads,
          isUploading: action.payload,
        },
      };

    case 'REMOVE_UPLOAD_FILE':
      return {
        ...state,
        uploads: {
          ...state.uploads,
          files: state.uploads.files.filter(file => file.id !== action.payload),
          progress: Object.fromEntries(
              Object.entries(state.uploads.progress).filter(([key]) =>
                  state.uploads.files.find(file => file.name === key && file.id !== action.payload)
              )
          ),
        },
      };

    case 'CLEAR_UPLOAD_FILES':
      return {
        ...state,
        uploads: {
          files: [],
          isUploading: false,
          progress: {},
        },
      };

    case 'SET_GENERATING':
      return {
        ...state,
        generation: {
          ...state.generation,
          isGenerating: action.payload,
        },
      };

    case 'SET_GENERATION_PROGRESS':
      return {
        ...state,
        generation: {
          ...state.generation,
          progress: action.payload,
        },
      };

    case 'SET_DOWNLOAD_URL':
      return {
        ...state,
        generation: {
          ...state.generation,
          downloadUrl: action.payload,
        },
      };

    case 'SET_PROJECT_STRUCTURE':
      return {
        ...state,
        generation: {
          ...state.generation,
          projectStructure: action.payload,
        },
      };

    case 'ADD_ERROR':
      return {
        ...state,
        errors: [...state.errors, action.payload],
      };

    case 'REMOVE_ERROR':
      return {
        ...state,
        errors: state.errors.filter(error => error.id !== action.payload),
      };

    case 'CLEAR_ERRORS':
      return {
        ...state,
        errors: [],
      };

    default:
      return state;
  }
};
