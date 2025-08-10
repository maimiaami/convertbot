import json
import boto3
import base64
import uuid
import os
import time
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any
import re
from decimal import Decimal

s3_client = boto3.client('s3')
dynamodb = boto3.resource('dynamodb')

BUCKET_NAME = os.environ.get('S3_BUCKET_NAME', 'csv2spring-files')
SESSIONS_TABLE = os.environ.get('SESSIONS_TABLE_NAME', 'csv2spring-sessions')
SESSION_DURATION = int(os.environ.get('SESSION_DURATION_MINUTES', '60'))
MAX_FILES_PER_SESSION = int(os.environ.get('MAX_FILES_PER_SESSION', '10'))

sessions_table = dynamodb.Table(SESSIONS_TABLE)

def decimal_to_json_serializable(obj):
    if isinstance(obj, Decimal):
        return int(obj) if obj % 1 == 0 else float(obj)
    elif isinstance(obj, dict):
        return {key: decimal_to_json_serializable(value) for key, value in obj.items()}
    elif isinstance(obj, list):
        return [decimal_to_json_serializable(item) for item in obj]
    else:
        return obj

def is_valid_session_id(session_id: str) -> bool:
    if not session_id or not isinstance(session_id, str):
        return False
    return bool(re.match(r'^sess_[a-f0-9]{32}$', session_id))

def is_valid_file_id(file_id: str) -> bool:
    if not file_id or not isinstance(file_id, str):
        return False
    try:
        uuid.UUID(file_id, version=4)
        return True
    except ValueError:
        return False

def lambda_handler(event: Dict[str, Any], context: Any) -> Dict[str, Any]:
    try:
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
            return create_error_response(400, "Invalid request format - missing HTTP method or path")

        session_id = path_params.get('sessionId')
        file_id = path_params.get('fileId')

        if session_id and not is_valid_session_id(session_id):
            return create_error_response(400, {
                'message': 'Invalid session ID format',
                'expected': 'sess_[32-character-hex]',
                'received': session_id
            })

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
            return create_error_response(404, f"Route not found: {http_method} {path}")

    except Exception as e:
        return create_error_response(500, f"Internal server error: {str(e)}")

def handle_upload_file(session_id: str, event: Dict[str, Any]) -> Dict[str, Any]:
    try:
        if not session_id:
            return create_error_response(400, "Session ID is required")

        session = get_session(session_id)
        if not session:
            return create_error_response(404, {
                'message': 'Session not found',
                'sessionId': session_id
            })

        if not is_session_valid(session):
            current_timestamp = int(datetime.utcnow().timestamp())
            expires_at = int(session.get('expiresAt', 0))
            expired_minutes_ago = (current_timestamp - expires_at) / 60

            return create_error_response(410, {
                'message': 'Session expired',
                'sessionId': session_id,
                'expiredMinutesAgo': round(expired_minutes_ago, 1)
            })

        current_file_count = int(session.get('fileCount', 0))
        if current_file_count >= MAX_FILES_PER_SESSION:
            return create_error_response(400, {
                'message': f"Maximum files limit ({MAX_FILES_PER_SESSION}) reached",
                'currentFileCount': current_file_count,
                'maxFiles': MAX_FILES_PER_SESSION
            })

        body_str = event.get('body')
        if event.get('isBase64Encoded', False) and body_str:
            body_str = base64.b64decode(body_str).decode('utf-8')

        if not body_str:
            return create_error_response(400, "Request body is required")

        try:
            body = json.loads(body_str)
        except json.JSONDecodeError as e:
            return create_error_response(400, f"Invalid JSON in request body: {str(e)}")

        filename = body.get('filename')
        content_base64 = body.get('content')

        if not filename or not content_base64:
            return create_error_response(400, {
                'message': "Missing filename or content in request body",
                'hasFilename': bool(filename),
                'hasContent': bool(content_base64)
            })

        if not filename.lower().endswith('.csv'):
            return create_error_response(400, {
                'message': "Only CSV files are allowed",
                'filename': filename,
                'allowedExtensions': ['.csv']
            })

        if len(filename) > 255 or any(char in filename for char in ['/', '\\', '..', '<', '>', ':', '"', '|', '?', '*']):
            return create_error_response(400, "Invalid filename")

        try:
            file_content = base64.b64decode(content_base64)
        except Exception as e:
            return create_error_response(400, f"Invalid base64 content: {str(e)}")

        file_size = len(file_content)
        max_size = 10 * 1024 * 1024
        if file_size > max_size:
            return create_error_response(400, {
                'message': "File size too large",
                'fileSize': file_size,
                'maxSize': max_size,
                'maxSizeMB': 10
            })

        file_id = str(uuid.uuid4())
        s3_key = f"sessions/{session_id}/files/{file_id}/{filename}"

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
        except Exception as e:
            return create_error_response(500, f"Failed to upload file to storage: {str(e)}")

        try:
            upload_time = datetime.utcnow().isoformat()
            new_file_count = current_file_count + 1
            uploaded_files = session.get('uploadedFiles', [])

            file_info = {
                'fileId': file_id,
                'filename': filename,
                's3Key': s3_key,
                'size': int(file_size),
                'contentType': 'text/csv',
                'uploadedAt': upload_time,
                'lastModified': upload_time
            }

            uploaded_files.append(file_info)

            sessions_table.update_item(
                Key={'sessionId': session_id},
                UpdateExpression='SET uploadedFiles = :files, fileCount = :count, updatedAt = :timestamp',
                ExpressionAttributeValues={
                    ':files': uploaded_files,
                    ':count': int(new_file_count),
                    ':timestamp': int(datetime.utcnow().timestamp())
                }
            )
        except Exception as e:
            try:
                s3_client.delete_object(Bucket=BUCKET_NAME, Key=s3_key)
            except:
                pass
            return create_error_response(500, f"Failed to save file metadata: {str(e)}")

        response_data = {
            'fileId': file_id,
            'filename': filename,
            's3Key': s3_key,
            'size': int(file_size),
            'contentType': 'text/csv',
            'uploadedAt': upload_time,
            'sessionId': session_id,
            'newFileCount': int(new_file_count)
        }

        return create_success_response(response_data)

    except Exception as e:
        return create_error_response(500, f"File upload failed: {str(e)}")

def handle_list_files(session_id: str) -> Dict[str, Any]:
    try:
        if not session_id:
            return create_error_response(400, "Session ID is required")

        session = get_session(session_id)
        if not session:
            return create_error_response(404, {
                'message': 'Session not found',
                'sessionId': session_id
            })

        if not is_session_valid(session):
            current_timestamp = int(datetime.utcnow().timestamp())
            expires_at = int(session.get('expiresAt', 0))
            expired_minutes_ago = (current_timestamp - expires_at) / 60

            return create_error_response(410, {
                'message': 'Session expired',
                'sessionId': session_id,
                'expiredMinutesAgo': round(expired_minutes_ago, 1)
            })

        uploaded_files = session.get('uploadedFiles', [])
        files = [decimal_to_json_serializable(file) for file in uploaded_files]
        files = sorted(files, key=lambda x: x.get('filename', ''))

        return create_success_response({
            'sessionId': session_id,
            'files': files,
            'totalFiles': len(files)
        })

    except Exception as e:
        return create_error_response(500, f"Failed to list files: {str(e)}")

def handle_delete_file(session_id: str, file_id: str) -> Dict[str, Any]:
    try:
        if not session_id or not file_id:
            return create_error_response(400, "Session ID and File ID are required")

        session = get_session(session_id)
        if not session:
            return create_error_response(404, {
                'message': 'Session not found',
                'sessionId': session_id
            })

        if not is_session_valid(session):
            current_timestamp = int(datetime.utcnow().timestamp())
            expires_at = int(session.get('expiresAt', 0))
            expired_minutes_ago = (current_timestamp - expires_at) / 60

            return create_error_response(410, {
                'message': 'Session expired',
                'sessionId': session_id,
                'expiredMinutesAgo': round(expired_minutes_ago, 1)
            })

        uploaded_files = session.get('uploadedFiles', [])
        file_to_delete = None
        remaining_files = []

        for file_info in uploaded_files:
            if file_info.get('fileId') == file_id:
                file_to_delete = file_info
            else:
                remaining_files.append(file_info)

        if not file_to_delete:
            return create_error_response(404, {
                'message': 'File not found',
                'fileId': file_id
            })

        try:
            s3_client.delete_object(
                Bucket=BUCKET_NAME,
                Key=file_to_delete['s3Key']
            )
        except Exception:
            pass

        try:
            new_file_count = len(remaining_files)
            sessions_table.update_item(
                Key={'sessionId': session_id},
                UpdateExpression='SET uploadedFiles = :files, fileCount = :count, updatedAt = :timestamp',
                ExpressionAttributeValues={
                    ':files': remaining_files,
                    ':count': int(new_file_count),
                    ':timestamp': int(datetime.utcnow().timestamp())
                }
            )
        except Exception as e:
            return create_error_response(500, "Failed to update session")

        return create_success_response({
            'message': 'File deleted successfully',
            'fileId': file_id,
            'filename': file_to_delete['filename'],
            'newFileCount': int(new_file_count)
        })

    except Exception as e:
        return create_error_response(500, f"Failed to delete file: {str(e)}")

def get_session(session_id: str) -> Optional[Dict[str, Any]]:
    try:
        response = sessions_table.get_item(
            Key={'sessionId': session_id},
            ConsistentRead=True
        )
        return response.get('Item')
    except Exception:
        return None

def is_session_valid(session: Dict[str, Any]) -> bool:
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
    except Exception:
        return False

def create_success_response(data: Any, status_code: int = 200) -> Dict[str, Any]:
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
    if isinstance(message, str):
        error_body = {
            'error': message,
            'timestamp': datetime.utcnow().isoformat()
        }
    else:
        error_body = message
        error_body['timestamp'] = datetime.utcnow().isoformat()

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
