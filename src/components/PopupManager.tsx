import React, { useState } from 'react';
import { usePopup } from './PopupContext';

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
    // 4초 후 자동 제거
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(() => onRemove(popup.id), 300);
    }, 4000);

    return () => clearTimeout(timer);
  }, [popup.id, onRemove]);

  // 마침표 뒤에 줄바꿈 추가하는 함수
  const formatMessage = (message: string): string => {
    return message.replace(/\.\s+/g, '.\n');
  };

  const getPopupStyle = (): React.CSSProperties => {
    const baseStyle: React.CSSProperties = {
      position: 'fixed',
      top: `${24 + index * 85}px`, // 우측 상단에서 시작, 간격을 살짝 늘림
      right: '24px',
      padding: '16px 20px',
      borderRadius: '12px',
      border: 'none',
      boxShadow: '0 10px 25px rgba(0, 0, 0, 0.15), 0 4px 10px rgba(0, 0, 0, 0.1)',
      zIndex: 999999 + index, // 매우 높은 z-index
      maxWidth: '600px', // 400px → 600px로 늘림
      minWidth: '400px', // 280px → 400px로 늘림
      fontWeight: 500,
      fontSize: '14px',
      transform: isVisible ? 'translateX(0) scale(1)' : 'translateX(100%) scale(0.95)',
      opacity: isVisible ? 1 : 0,
      transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
      backdropFilter: 'blur(10px)',
      fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
      pointerEvents: 'none' // 클릭 불가능하도록 변경
    };

    switch (popup.type) {
      case 'error':
        return {
          ...baseStyle,
          background: 'linear-gradient(135deg, #ff6b6b, #ee5a5a)',
          color: '#ffffff',
        };
      case 'warning':
        return {
          ...baseStyle,
          background: 'linear-gradient(135deg, #ffd43b, #fab005)',
          color: '#ffffff',
        };
      case 'info':
        return {
          ...baseStyle,
          background: 'linear-gradient(135deg, #4ecdc4, #339af0)',
          color: '#ffffff',
        };
      default:
        return baseStyle;
    }
  };

  const getIcon = () => {
    switch (popup.type) {
      case 'error':
        return '⚠️';
      case 'warning':
        return '💡';
      case 'info':
        return '✅';
      default:
        return '⚠️';
    }
  };

  return (
    <div style={getPopupStyle()}>
      <div style={{ 
        display: 'flex', 
        alignItems: 'center', // flex-start → center로 변경하여 세로 중앙 정렬
        gap: '12px'
      }}>
        <span style={{ 
          fontSize: '18px',
          flexShrink: 0,
          lineHeight: 1.4, // 텍스트와 동일한 line-height 적용
          display: 'flex', // flex 추가하여 아이콘 자체도 중앙 정렬
          alignItems: 'center' // 아이콘 내부 정렬
        }}>
          {getIcon()}
        </span>
        <span style={{
          flex: 1,
          whiteSpace: 'pre-line' as const,
          lineHeight: 1.4, // 명시적으로 line-height 설정
          fontSize: '14px',
          fontWeight: 500
        }}>
          {formatMessage(popup.message)}
        </span>
      </div>
    </div>
  );
};

const PopupManager: React.FC = () => {
  const { popups, removePopup } = usePopup();

  return (
    <>
      {popups.map((popup, index) => (
        <PopupItem
          key={popup.id}
          popup={popup}
          index={index}
          onRemove={removePopup}
        />
      ))}
    </>
  );
};

export default PopupManager;
