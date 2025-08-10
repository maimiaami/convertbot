import React, { useState, useEffect } from 'react';
import { usePopup } from './PopupContext';

interface PopupData {
  id: string;
  message: string;
  type: 'error' | 'warning' | 'info';
  timestamp: number;
}

interface PopupItemProps {
  popup: PopupData;
  onRemove: (id: string) => void;
}

const PopupItem: React.FC<PopupItemProps> = ({ popup, onRemove }) => {
  const [animationState, setAnimationState] = useState<'entering' | 'visible' | 'exiting'>('entering');

  useEffect(() => {
    // 팝업이 마운트되면 entering -> visible로 전환
    const enterTimer = setTimeout(() => {
      setAnimationState('visible');
    }, 50);

    // 4초 후에 자동으로 사라지기 시작
    const exitTimer = setTimeout(() => {
      handleRemove();
    }, 4000);

    return () => {
      clearTimeout(enterTimer);
      clearTimeout(exitTimer);
    };
  }, [popup.id]);

  const handleRemove = () => {
    setAnimationState('exiting');
    // 애니메이션이 완료된 후 실제로 제거
    setTimeout(() => {
      onRemove(popup.id);
    }, 300);
  };

  const formatMessage = (message: string): string => {
    return message.replace(/\\.\\s+/g, '.\\n');
  };

  const getTransform = (): string => {
    switch (animationState) {
      case 'entering':
        return 'translateX(120%)';
      case 'visible':
        return 'translateX(0)';
      case 'exiting':
        return 'translateX(120%)';
      default:
        return 'translateX(120%)';
    }
  };

  const getOpacity = (): number => {
    switch (animationState) {
      case 'entering':
        return 0;
      case 'visible':
        return 1;
      case 'exiting':
        return 0;
      default:
        return 0;
    }
  };

  const getPopupStyle = (): React.CSSProperties => {
    const baseStyle: React.CSSProperties = {
      position: 'relative',
      width: '400px',
      marginBottom: '12px',
      padding: '16px 20px',
      borderRadius: '12px',
      border: 'none',
      // 더 자연스러운 그림자
      boxShadow: animationState === 'visible' 
        ? '0 4px 12px rgba(0, 0, 0, 0.15), 0 2px 4px rgba(0, 0, 0, 0.1)' 
        : '0 2px 8px rgba(0, 0, 0, 0.1)',
      fontWeight: 500,
      fontSize: '14px',
      transform: getTransform(),
      opacity: getOpacity(),
      transition: 'all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1)',
      fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
      cursor: 'pointer',
      // 그림자 애니메이션도 추가
      transitionProperty: 'transform, opacity, box-shadow'
    };

    switch (popup.type) {
      case 'error':
        return {
          ...baseStyle,
          background: 'linear-gradient(135deg, #ff4757 0%, #ff3742 100%)',
          color: '#ffffff',
          boxShadow: animationState === 'visible' 
            ? '0 4px 12px rgba(255, 71, 87, 0.3), 0 2px 4px rgba(255, 71, 87, 0.2)' 
            : '0 2px 8px rgba(255, 71, 87, 0.2)',
        };
      case 'warning':
        return {
          ...baseStyle,
          background: 'linear-gradient(135deg, #ffa502 0%, #ff9500 100%)',
          color: '#ffffff',
          boxShadow: animationState === 'visible' 
            ? '0 4px 12px rgba(255, 165, 2, 0.3), 0 2px 4px rgba(255, 165, 2, 0.2)' 
            : '0 2px 8px rgba(255, 165, 2, 0.2)',
        };
      case 'info':
        return {
          ...baseStyle,
          background: 'linear-gradient(135deg, #3742fa 0%, #2f3542 100%)',
          color: '#ffffff',
          boxShadow: animationState === 'visible' 
            ? '0 4px 12px rgba(55, 66, 250, 0.3), 0 2px 4px rgba(55, 66, 250, 0.2)' 
            : '0 2px 8px rgba(55, 66, 250, 0.2)',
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
    <div 
      style={getPopupStyle()}
      onClick={handleRemove}
      title="Click to dismiss"
    >
      <div style={{ 
        display: 'flex', 
        alignItems: 'center',
        gap: '12px'
      }}>
        <span style={{ 
          fontSize: '18px',
          flexShrink: 0,
          lineHeight: 1.4,
          display: 'flex',
          alignItems: 'center'
        }}>
          {getIcon()}
        </span>
        <span style={{
          flex: 1,
          whiteSpace: 'pre-line' as const,
          lineHeight: 1.4,
          fontSize: '14px',
          fontWeight: 500
        }}>
          {formatMessage(popup.message)}
        </span>
        <span style={{
          fontSize: '16px',
          opacity: 0.8,
          marginLeft: '8px',
          flexShrink: 0,
          width: '16px',
          height: '16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}>
          ×
        </span>
      </div>
    </div>
  );
};

const PopupManager: React.FC = () => {
  const { popups, removePopup } = usePopup();

  // 팝업이 없을 때는 아무것도 렌더링하지 않음
  if (popups.length === 0) {
    return null;
  }

  return (
    <div style={{
      position: 'fixed',
      top: '24px',
      right: '24px',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-end',
      pointerEvents: 'none',
      zIndex: 999999,
      // 스크롤바 방지를 위해 overflow 제거
      maxWidth: '420px', // 팝업 width + 여유공간
    }}>
      {popups.map((popup) => (
        <div 
          key={popup.id}
          style={{
            pointerEvents: 'auto',
            width: 'auto', // 100%에서 auto로 변경
            display: 'flex',
            justifyContent: 'flex-end'
          }}
        >
          <PopupItem
            popup={popup}
            onRemove={removePopup}
          />
        </div>
      ))}
    </div>
  );
};

export default PopupManager;
