import React, { createContext, useContext, useReducer } from 'react';
import type { ReactNode } from 'react'; // type-only import로 변경
import { v4 as uuidv4 } from 'uuid';

interface PopupData {
  id: string;
  message: string;
  type: 'error' | 'warning' | 'info';
  timestamp: number;
}

interface PopupState {
  popups: PopupData[];
}

interface PopupContextType {
  popups: PopupData[];
  addPopup: (message: string, type: 'error' | 'warning' | 'info') => void;
  removePopup: (id: string) => void;
  clearPopups: () => void;
}

type PopupAction =
    | { type: 'ADD_POPUP'; payload: PopupData }
    | { type: 'REMOVE_POPUP'; payload: string }
    | { type: 'CLEAR_POPUPS' };

const initialState: PopupState = {
  popups: []
};

const popupReducer = (state: PopupState, action: PopupAction): PopupState => {
  switch (action.type) {
    case 'ADD_POPUP':
      return {
        ...state,
        popups: [...state.popups, action.payload]
      };
    case 'REMOVE_POPUP':
      return {
        ...state,
        popups: state.popups.filter(popup => popup.id !== action.payload)
      };
    case 'CLEAR_POPUPS':
      return {
        ...state,
        popups: []
      };
    default:
      return state;
  }
};

const PopupContext = createContext<PopupContextType | undefined>(undefined);

export const PopupProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(popupReducer, initialState);

  const addPopup = (message: string, type: 'error' | 'warning' | 'info') => {
    const popup: PopupData = {
      id: uuidv4(),
      message,
      type,
      timestamp: Date.now()
    };
    dispatch({ type: 'ADD_POPUP', payload: popup });
  };

  const removePopup = (id: string) => {
    dispatch({ type: 'REMOVE_POPUP', payload: id });
  };

  const clearPopups = () => {
    dispatch({ type: 'CLEAR_POPUPS' });
  };

  return (
      <PopupContext.Provider value={{
        popups: state.popups,
        addPopup,
        removePopup,
        clearPopups
      }}>
        {children}
      </PopupContext.Provider>
  );
};

// usePopup hook을 별도 파일로 분리하거나 // eslint-disable-next-line 사용
// eslint-disable-next-line react-refresh/only-export-components
export const usePopup = () => {
  const context = useContext(PopupContext);
  if (context === undefined) {
    throw new Error('usePopup must be used within a PopupProvider');
  }
  return context;
};
