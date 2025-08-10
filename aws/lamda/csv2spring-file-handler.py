import json
import boto3
import base64
import uuid
import os
import time
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any
import logging
import re
from decimal import Decimal

# 로깅 설정
logger = logging.getLogger()
logger.setLevel(logging.INFO)

# AWS 클라이언트 초기화
s3_client = boto3.client('s3')
dynamodb = boto3.resource('dynamodb')

# 환경 변수 - 하나의 테이블만 사용
BUCKET_NAME = os.environ.get('S3_BUCKET_NAME', 'csv2spring-files')
SESSIONS_TABLE = os.environ.get('SESSIONS_TABLE_NAME', 'csv2spring-sessions')  # 단일 테이블
SESSION_DURATION = int(os.environ.get('SESSION_DURATION_MINUTES', '60'))  # 60분
MAX_FILES_PER_SESSION = int(os.environ.get('MAX_FILES_PER_SESSION', '10'))

# DynamoDB 테이블
sessions_table = dynamodb.Table(SESSIONS_TABLE)

def decimal_to_json_serializable(obj):
    """Decimal 타입을 JSON 직렬화 가능한 형태로 변환"""
    if isinstance(obj, Decimal):
        # 정수인 경우 int로, 소수인 경우 float로 변환
        return int(obj) if obj % 1 == 0 else float(obj)
    elif isinstance(obj, dict):
        return {key: decimal_to_json_serializable(value) for key, value in obj.items()}
    elif isinstance(obj, list):
        return [decimal_to_json_serializable(item) for item in obj]
    else:
        return obj

def log_structured(level: str, message: str, session_id: str = None, file_id: str = None, operation: str = None, details: dict = None, duration: float = None):
    """구조화된 로그 출력"""
    log_entry = {
        'timestamp': datetime.utcnow().isoformat() + 'Z',
        'level': level,
        'message': message,
        'service': 'csv2spring-file-handler',
    }

    if session_id:
        log_entry['session_id'] = session_id

    if file_id:
        log_entry['file_id'] = file_id

    if operation:
        log_entry['operation'] = operation

    if details:
        # details도 Decimal 변환 적용
        log_entry['details'] = decimal_to_json_serializable(details)

    if duration is not None:
        log_entry['duration_ms'] = round(duration * 1000, 2)

    print(json.dumps(log_entry))

def is_valid_session_id(session_id: str) -> bool:
    """세션 ID 형식 검증"""
    if not session_id or not isinstance(session_id, str):
        return False
    pattern = r'^sess_[a-f0-9]{32}$'
    return bool(re.match(pattern, session_id))

def is_valid_file_id(file_id: str) -> bool:
    """파일 ID 형식 검증 (UUID v4)"""
    if not file_id or not isinstance(file_id, str):
        return False
    try:
        uuid.UUID(file_id, version=4)
        return True
    except ValueError:
        return False

def lambda_handler(event: Dict[str, Any], context: Any) -> Dict[str, Any]:
    """Lambda 메인 핸들러"""
    start_time = time.time()

    try:
        log_structured('INFO', 'Lambda execution started', details={'event': event})

        # HTTP 메소드와 경로 추출
        http_method = None
        path = None
        path_params = {}

        if 'httpMethod' in event:
            http_method = event['httpMethod']
            path = event.get('path', '')
            path_params = event.get('pathParameters') or {}
        elif 'requestContext' in event and 'http' in event['requestContext']:
            http_context = event['requestContext']['http']
            http_method = http_context.get('method')
            path = http_context.get('path', '')
            path_params = event.get('pathParameters') or {}
        else:
            log_structured('ERROR', 'Could not extract HTTP method or path from event',
                          details={'event_keys': list(event.keys())})
            return create_error_response(400, "Invalid request format - missing HTTP method or path")

        session_id = path_params.get('sessionId')
        file_id = path_params.get('fileId')

        log_structured('INFO', 'Request parsed', details={
            'method': http_method,
            'path': path,
            'session_id': session_id,
            'file_id': file_id,
            'has_body': bool(event.get('body'))
        })

        # 기본 세션 ID 검증
        if session_id and not is_valid_session_id(session_id):
            log_structured('WARNING', 'Invalid session ID format',
                          session_id=session_id,
                          details={'valid_format': 'sess_[32-character-hex]'})
            return create_error_response(400, {
                'message': 'Invalid session ID format',
                'expected': 'sess_[32-character-hex]',
                'received': session_id
            })

        # 라우팅
        if http_method == 'POST' and '/files' in path and not file_id:
            return handle_upload_file(session_id, event)
        elif http_method == 'GET' and '/files' in path and not file_id:
            return handle_list_files(session_id)
        elif http_method == 'DELETE' and '/files' in path and file_id:
            if not is_valid_file_id(file_id):
                return create_error_response(400, "Invalid file ID format")
            return handle_delete_file(session_id, file_id)
        elif http_method == 'OPTIONS':
            return create_cors_response()
        else:
            log_structured('WARNING', 'Route not found', details={
                'method': http_method,
                'path': path,
                'available_routes': [
                    'POST /api/session/{sessionId}/files',
                    'GET /api/session/{sessionId}/files',
                    'DELETE /api/session/{sessionId}/files/{fileId}'
                ]
            })
            return create_error_response(404, f"Route not found: {http_method} {path}")

    except Exception as e:
        duration = time.time() - start_time
        log_structured('ERROR', 'Lambda execution failed',
                      duration=duration,
                      details={'error': str(e), 'error_type': type(e).__name__})
        return create_error_response(500, f"Internal server error: {str(e)}")

def handle_upload_file(session_id: str, event: Dict[str, Any]) -> Dict[str, Any]:
    """파일 업로드 처리"""
    start_time = time.time()

    try:
        log_structured('INFO', 'Starting file upload',
                      session_id=session_id,
                      operation='UPLOAD_FILE')

        if not session_id:
            return create_error_response(400, "Session ID is required")

        # 세션 유효성 검증 (강한 일관성)
        session = get_session(session_id)
        if not session:
            log_structured('WARNING', 'Session not found for upload',
                          session_id=session_id,
                          operation='UPLOAD_FILE')
            return create_error_response(404, {
                'message': 'Session not found',
                'sessionId': session_id
            })

        if not is_session_valid(session):
            current_timestamp = int(datetime.utcnow().timestamp())
            expires_at = int(session.get('expiresAt', 0))
            expired_minutes_ago = (current_timestamp - expires_at) / 60

            log_structured('WARNING', 'Session expired for upload',
                          session_id=session_id,
                          operation='UPLOAD_FILE',
                          details={'expired_minutes_ago': round(expired_minutes_ago, 1)})

            return create_error_response(410, {
                'message': 'Session expired',
                'sessionId': session_id,
                'expiredMinutesAgo': round(expired_minutes_ago, 1)
            })

        # 현재 파일 수 체크 (세션 테이블에서) - Decimal 변환 적용
        current_file_count = int(session.get('fileCount', 0))  # Decimal을 int로 변환
        if current_file_count >= MAX_FILES_PER_SESSION:
            log_structured('WARNING', 'File limit exceeded',
                          session_id=session_id,
                          operation='UPLOAD_FILE',
                          details={
                              'current_count': current_file_count,
                              'max_files': MAX_FILES_PER_SESSION
                          })
            return create_error_response(400, {
                'message': f"Maximum files limit ({MAX_FILES_PER_SESSION}) reached",
                'currentFileCount': current_file_count,
                'maxFiles': MAX_FILES_PER_SESSION
            })

        # 요청 바디 파싱
        body_str = event.get('body')
        if event.get('isBase64Encoded', False) and body_str:
            body_str = base64.b64decode(body_str).decode('utf-8')

        if not body_str:
            return create_error_response(400, "Request body is required")

        try:
            body = json.loads(body_str)
        except json.JSONDecodeError as e:
            log_structured('WARNING', 'Invalid JSON in upload request',
                          session_id=session_id,
                          operation='UPLOAD_FILE',
                          details={'json_error': str(e)})
            return create_error_response(400, f"Invalid JSON in request body: {str(e)}")

        filename = body.get('filename')
        content_base64 = body.get('content')

        if not filename or not content_base64:
            return create_error_response(400, {
                'message': "Missing filename or content in request body",
                'hasFilename': bool(filename),
                'hasContent': bool(content_base64)
            })

        # 파일 확장자 검증
        if not filename.lower().endswith('.csv'):
            return create_error_response(400, {
                'message': "Only CSV files are allowed",
                'filename': filename,
                'allowedExtensions': ['.csv']
            })

        # 파일명 안전성 검증
        if len(filename) > 255 or any(char in filename for char in ['/', '\\', '..', '<', '>', ':', '"', '|', '?', '*']):
            return create_error_response(400, "Invalid filename")

        # Base64 디코딩
        try:
            file_content = base64.b64decode(content_base64)
        except Exception as e:
            log_structured('WARNING', 'Base64 decode error',
                          session_id=session_id,
                          operation='UPLOAD_FILE',
                          details={'decode_error': str(e)})
            return create_error_response(400, f"Invalid base64 content: {str(e)}")

        # 파일 크기 체크
        file_size = len(file_content)
        max_size = 10 * 1024 * 1024  # 10MB
        if file_size > max_size:
            return create_error_response(400, {
                'message': "File size too large",
                'fileSize': file_size,
                'maxSize': max_size,
                'maxSizeMB': 10
            })

        # 파일 ID 생성
        file_id = str(uuid.uuid4())
        s3_key = f"sessions/{session_id}/files/{file_id}/{filename}"

        # S3에 파일 업로드
        try:
            s3_client.put_object(
                Bucket=BUCKET_NAME,
                Key=s3_key,
                Body=file_content,
                ContentType='text/csv',
                Metadata={
                    'session-id': session_id,
                    'file-id': file_id,
                    'original-filename': filename,
                    'upload-timestamp': datetime.utcnow().isoformat()
                }
            )
            log_structured('DEBUG', 'File uploaded to S3',
                          session_id=session_id,
                          file_id=file_id,
                          operation='UPLOAD_FILE',
                          details={'s3_key': s3_key, 'file_size': file_size})
        except Exception as e:
            log_structured('ERROR', 'S3 upload failed',
                          session_id=session_id,
                          file_id=file_id,
                          operation='UPLOAD_FILE',
                          details={'s3_error': str(e)})
            return create_error_response(500, f"Failed to upload file to storage: {str(e)}")

        # 세션 테이블에 파일 정보 추가 (파일 메타데이터를 세션에 저장)
        try:
            upload_time = datetime.utcnow().isoformat()
            new_file_count = current_file_count + 1

            # 기존 파일 목록 가져오기
            uploaded_files = session.get('uploadedFiles', [])

            # 새 파일 정보 추가 - 모든 숫자를 int로 명시적 변환
            file_info = {
                'fileId': file_id,
                'filename': filename,
                's3Key': s3_key,
                'size': int(file_size),  # 명시적으로 int로 변환
                'contentType': 'text/csv',
                'uploadedAt': upload_time,
                'lastModified': upload_time
            }

            uploaded_files.append(file_info)

            # 세션 업데이트 (파일 정보와 파일 수 모두 업데이트)
            sessions_table.update_item(
                Key={'sessionId': session_id},
                UpdateExpression='SET uploadedFiles = :files, fileCount = :count, updatedAt = :timestamp',
                ExpressionAttributeValues={
                    ':files': uploaded_files,
                    ':count': int(new_file_count),  # 명시적으로 int로 변환
                    ':timestamp': int(datetime.utcnow().timestamp())
                }
            )

            log_structured('DEBUG', 'File metadata saved to session',
                          session_id=session_id,
                          file_id=file_id,
                          operation='UPLOAD_FILE')
        except Exception as e:
            # 세션 업데이트 실패 시 S3에서 파일 정리
            try:
                s3_client.delete_object(Bucket=BUCKET_NAME, Key=s3_key)
                log_structured('DEBUG', 'Cleaned up S3 file after session update failure',
                              session_id=session_id,
                              file_id=file_id,
                              operation='UPLOAD_FILE')
            except:
                pass  # 정리 실패는 무시

            log_structured('ERROR', 'Session update failed',
                          session_id=session_id,
                          file_id=file_id,
                          operation='UPLOAD_FILE',
                          details={'db_error': str(e)})
            return create_error_response(500, f"Failed to save file metadata: {str(e)}")

        duration = time.time() - start_time
        log_structured('INFO', 'File uploaded successfully',
                      session_id=session_id,
                      file_id=file_id,
                      operation='UPLOAD_FILE',
                      duration=duration,
                      details={
                          'filename': filename,
                          'file_size': file_size,
                          'new_file_count': new_file_count
                      })

        # 응답 데이터도 Decimal 변환 적용
        response_data = {
            'fileId': file_id,
            'filename': filename,
            's3Key': s3_key,
            'size': int(file_size),  # 명시적으로 int로 변환
            'contentType': 'text/csv',
            'uploadedAt': upload_time,
            'sessionId': session_id,
            'newFileCount': int(new_file_count)  # 명시적으로 int로 변환
        }

        return create_success_response(response_data)

    except Exception as e:
        duration = time.time() - start_time
        log_structured('ERROR', 'File upload error',
                      session_id=session_id,
                      operation='UPLOAD_FILE',
                      duration=duration,
                      details={'error': str(e), 'error_type': type(e).__name__})
        return create_error_response(500, f"File upload failed: {str(e)}")

def handle_list_files(session_id: str) -> Dict[str, Any]:
    """파일 목록 조회 (세션 테이블에서)"""
    start_time = time.time()

    try:
        log_structured('INFO', 'Listing files',
                      session_id=session_id,
                      operation='LIST_FILES')

        if not session_id:
            return create_error_response(400, "Session ID is required")

        # 세션 유효성 검증
        session = get_session(session_id)
        if not session:
            log_structured('WARNING', 'Session not found for file listing',
                          session_id=session_id,
                          operation='LIST_FILES')
            return create_error_response(404, {
                'message': 'Session not found',
                'sessionId': session_id
            })

        if not is_session_valid(session):
            current_timestamp = int(datetime.utcnow().timestamp())
            expires_at = int(session.get('expiresAt', 0))
            expired_minutes_ago = (current_timestamp - expires_at) / 60

            log_structured('WARNING', 'Session expired for file listing',
                          session_id=session_id,
                          operation='LIST_FILES',
                          details={'expired_minutes_ago': round(expired_minutes_ago, 1)})

            return create_error_response(410, {
                'message': 'Session expired',
                'sessionId': session_id,
                'expiredMinutesAgo': round(expired_minutes_ago, 1)
            })

        # 세션에서 파일 목록 가져오기 - Decimal 변환 적용
        uploaded_files = session.get('uploadedFiles', [])

        # Decimal 변환을 적용한 파일 목록
        files = [decimal_to_json_serializable(file) for file in uploaded_files]

        # 파일명으로 정렬
        files = sorted(files, key=lambda x: x.get('filename', ''))

        duration = time.time() - start_time
        log_structured('INFO', 'Files listed successfully',
                      session_id=session_id,
                      operation='LIST_FILES',
                      duration=duration,
                      details={'file_count': len(files)})

        return create_success_response({
            'sessionId': session_id,
            'files': files,
            'totalFiles': len(files)
        })

    except Exception as e:
        duration = time.time() - start_time
        log_structured('ERROR', 'List files error',
                      session_id=session_id,
                      operation='LIST_FILES',
                      duration=duration,
                      details={'error': str(e), 'error_type': type(e).__name__})
        return create_error_response(500, f"Failed to list files: {str(e)}")

def handle_delete_file(session_id: str, file_id: str) -> Dict[str, Any]:
    """파일 삭제"""
    start_time = time.time()

    try:
        log_structured('INFO', 'Deleting file',
                      session_id=session_id,
                      file_id=file_id,
                      operation='DELETE_FILE')

        if not session_id or not file_id:
            return create_error_response(400, "Session ID and File ID are required")

        # 세션 유효성 검증
        session = get_session(session_id)
        if not session:
            log_structured('WARNING', 'Session not found for file deletion',
                          session_id=session_id,
                          file_id=file_id,
                          operation='DELETE_FILE')
            return create_error_response(404, {
                'message': 'Session not found',
                'sessionId': session_id
            })

        if not is_session_valid(session):
            current_timestamp = int(datetime.utcnow().timestamp())
            expires_at = int(session.get('expiresAt', 0))
            expired_minutes_ago = (current_timestamp - expires_at) / 60

            log_structured('WARNING', 'Session expired for file deletion',
                          session_id=session_id,
                          file_id=file_id,
                          operation='DELETE_FILE',
                          details={'expired_minutes_ago': round(expired_minutes_ago, 1)})

            return create_error_response(410, {
                'message': 'Session expired',
                'sessionId': session_id,
                'expiredMinutesAgo': round(expired_minutes_ago, 1)
            })

        # 파일 목록에서 해당 파일 찾기
        uploaded_files = session.get('uploadedFiles', [])
        file_to_delete = None
        remaining_files = []

        for file_info in uploaded_files:
            if file_info.get('fileId') == file_id:
                file_to_delete = file_info
            else:
                remaining_files.append(file_info)

        if not file_to_delete:
            log_structured('WARNING', 'File not found for deletion',
                          session_id=session_id,
                          file_id=file_id,
                          operation='DELETE_FILE')
            return create_error_response(404, {
                'message': 'File not found',
                'fileId': file_id
            })

        # S3에서 파일 삭제
        try:
            s3_client.delete_object(
                Bucket=BUCKET_NAME,
                Key=file_to_delete['s3Key']
            )
            log_structured('DEBUG', 'File deleted from S3',
                          session_id=session_id,
                          file_id=file_id,
                          operation='DELETE_FILE',
                          details={'s3_key': file_to_delete['s3Key']})
        except Exception as e:
            log_structured('WARNING', 'S3 delete warning (continuing)',
                          session_id=session_id,
                          file_id=file_id,
                          operation='DELETE_FILE',
                          details={'s3_error': str(e)})

        # 세션에서 파일 정보 제거
        try:
            new_file_count = len(remaining_files)
            sessions_table.update_item(
                Key={'sessionId': session_id},
                UpdateExpression='SET uploadedFiles = :files, fileCount = :count, updatedAt = :timestamp',
                ExpressionAttributeValues={
                    ':files': remaining_files,
                    ':count': int(new_file_count),  # 명시적으로 int로 변환
                    ':timestamp': int(datetime.utcnow().timestamp())
                }
            )
            log_structured('DEBUG', 'File removed from session',
                          session_id=session_id,
                          file_id=file_id,
                          operation='DELETE_FILE')
        except Exception as e:
            log_structured('ERROR', 'Session update error',
                          session_id=session_id,
                          file_id=file_id,
                          operation='DELETE_FILE',
                          details={'db_error': str(e)})
            return create_error_response(500, "Failed to update session")

        duration = time.time() - start_time
        log_structured('INFO', 'File deleted successfully',
                      session_id=session_id,
                      file_id=file_id,
                      operation='DELETE_FILE',
                      duration=duration,
                      details={
                          'filename': file_to_delete['filename'],
                          'new_file_count': new_file_count
                      })

        return create_success_response({
            'message': 'File deleted successfully',
            'fileId': file_id,
            'filename': file_to_delete['filename'],
            'newFileCount': int(new_file_count)  # 명시적으로 int로 변환
        })

    except Exception as e:
        duration = time.time() - start_time
        log_structured('ERROR', 'Delete file error',
                      session_id=session_id,
                      file_id=file_id,
                      operation='DELETE_FILE',
                      duration=duration,
                      details={'error': str(e), 'error_type': type(e).__name__})
        return create_error_response(500, f"Failed to delete file: {str(e)}")

def get_session(session_id: str) -> Optional[Dict[str, Any]]:
    """세션 정보 조회 (강한 일관성)"""
    try:
        response = sessions_table.get_item(
            Key={'sessionId': session_id},
            ConsistentRead=True  # 강한 일관성
        )
        return response.get('Item')
    except Exception as e:
        log_structured('ERROR', 'Get session error',
                      session_id=session_id,
                      details={'error': str(e)})
        return None

def is_session_valid(session: Dict[str, Any]) -> bool:
    """세션 유효성 검사"""
    if not session:
        return False

    expires_at = session.get('expiresAt')
    if not expires_at:
        return False

    try:
        current_timestamp = int(datetime.utcnow().timestamp())
        if isinstance(expires_at, str):
            expiry_time = datetime.fromisoformat(expires_at.replace('Z', '+00:00'))
            expires_timestamp = int(expiry_time.timestamp())
        else:
            expires_timestamp = int(expires_at)

        return current_timestamp < expires_timestamp
    except Exception as e:
        log_structured('ERROR', 'Session validation error',
                      details={'error': str(e), 'expires_at': expires_at})
        return False

def create_success_response(data: Any, status_code: int = 200) -> Dict[str, Any]:
    """성공 응답 생성"""
    # 응답 데이터에 Decimal 변환 적용
    serializable_data = decimal_to_json_serializable(data)

    return {
        'statusCode': status_code,
        'headers': {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        },
        'body': json.dumps(serializable_data, ensure_ascii=False, default=str)
    }

def create_error_response(status_code: int, message: Any) -> Dict[str, Any]:
    """에러 응답 생성"""
    if isinstance(message, str):
        error_body = {
            'error': message,
            'timestamp': datetime.utcnow().isoformat()
        }
    else:
        error_body = message
        error_body['timestamp'] = datetime.utcnow().isoformat()

    # 에러 응답 데이터에도 Decimal 변환 적용
    serializable_error_body = decimal_to_json_serializable(error_body)

    return {
        'statusCode': status_code,
        'headers': {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        },
        'body': json.dumps(serializable_error_body, ensure_ascii=False, default=str)
    }

def create_cors_response() -> Dict[str, Any]:
    """CORS preflight 응답 생성"""
    return {
        'statusCode': 200,
        'headers': {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
            'Access-Control-Max-Age': '86400'
        },
        'body': ''
    }
