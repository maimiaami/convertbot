// components/PopupManager.tsx
import React, { useState } from 'react';

interface PopupData {
  id: string;
  message: string;
  type: 'error' | 'warning' | 'info';
  timestamp: number;
}

interface PopupItemProps {
  popup: PopupData;
  index: number;
  onRemove: (id: string) => void;
}

const PopupItem: React.FC<PopupItemProps> = ({ popup, index, onRemove }) => {
  const [isVisible, setIsVisible] = useState(true);

  React.useEffect(() => {
    // 2초 후 자동 제거
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(() => onRemove(popup.id), 300); // 페이드아웃 애니메이션 후 제거
    }, 2000);

    return () => clearTimeout(timer);
  }, [popup.id, onRemove]);

  const getPopupStyle = () => {
    const baseStyle = {
      position: 'fixed' as const,
      top: `${20 + index * 70}px`, // 높이를 70px로 줄임 (기존 80px)
      right: '20px',
      padding: '0.75rem 1.25rem', // 패딩 줄임 (기존 1rem 1.5rem)
      borderRadius: '8px', // 보더 반경 줄임 (기존 12px)
      border: '2px solid #2d3748', // 보더 두께 줄임 (기존 3px)
      boxShadow: '0 4px 16px rgba(0, 0, 0, 0.15)', // 그림자 줄임
      zIndex: 9999 - index,
      maxWidth: '350px', // 최대 너비 줄임 (기존 400px)
      minWidth: '250px', // 최소 너비 줄임 (기존 300px)
      fontWeight: 500, // 폰트 두께 줄임 (기존 600)
      fontSize: '0.85rem', // 폰트 크기 추가
      transform: isVisible ? 'translateX(0)' : 'translateX(100%)',
      opacity: isVisible ? 1 : 0,
      transition: 'all 0.3s ease-in-out',
    };

    switch (popup.type) {
      case 'error':
        return {
          ...baseStyle,
          background: 'linear-gradient(135deg, #fed7d7, #feb2b2)',
          color: '#c53030',
          borderColor: '#e53e3e'
        };
      case 'warning':
        return {
          ...baseStyle,
          background: 'linear-gradient(135deg, #fefcbf, #faf089)',
          color: '#d69e2e',
          borderColor: '#ecc94b'
        };
      case 'info':
        return {
          ...baseStyle,
          background: 'linear-gradient(135deg, #bee3f8, #90cdf4)',
          color: '#2b6cb0',
          borderColor: '#4299e1'
        };
      default:
        return baseStyle;
    }
  };

  const getIcon = () => {
    switch (popup.type) {
      case 'error':
        return '❌';
      case 'warning':
        return '⚠️';
      case 'info':
        return 'ℹ️';
      default:
        return '❌';
    }
  };

  return (
      <div style={getPopupStyle()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '1rem' }}>{getIcon()}</span> {/* 아이콘 크기 줄임 (기존 1.2rem) */}
          <span style={{
            flex: 1,
            whiteSpace: 'pre-line',
            fontSize: '0.8rem', // 메시지 텍스트 크기
            lineHeight: 1.3 // 줄 간격
          }}>
          {popup.message}
        </span>
        </div>
      </div>
  );
};

interface PopupManagerProps {
  popups: PopupData[];
  onRemovePopup: (id: string) => void;
}

const PopupManager: React.FC<PopupManagerProps> = ({ popups, onRemovePopup }) => {
  return (
      <>
        {popups.map((popup, index) => (
            <PopupItem
                key={popup.id}
                popup={popup}
                index={index}
                onRemove={onRemovePopup}
            />
        ))}
      </>
  );
};

export default PopupManager;
