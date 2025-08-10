import json
import boto3
import uuid
import time
from datetime import datetime, timedelta
from decimal import Decimal
import re

# DynamoDB 클라이언트 초기화
dynamodb = boto3.resource('dynamodb')
table = dynamodb.Table('csv2spring-sessions')

def log_structured(level: str, message: str, session_id: str = None, operation: str = None, details: dict = None, duration: float = None):
"""구조화된 로그 출력"""
log_entry = {
'timestamp': datetime.utcnow().isoformat() + 'Z',
'level': level,
'message': message,
'service': 'csv2spring-session-handler',
}

if session_id:
log_entry['session_id'] = session_id

if operation:
log_entry['operation'] = operation

if details:
log_entry['details'] = details

if duration is not None:
log_entry['duration_ms'] = round(duration * 1000, 2)

print(json.dumps(log_entry))

def lambda_handler(event, context):
# CORS 헤더를 먼저 정의 (전역적으로 사용)
headers = {
'Content-Type': 'application/json',
'Access-Control-Allow-Origin': '*',
'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token,X-Amz-User-Agent',
'Access-Control-Allow-Methods': 'GET,POST,DELETE,PATCH,OPTIONS' # PATCH 메서드 추가
}

start_time = time.time()

try:
# 디버깅용 로그
log_structured('INFO', 'Lambda execution started', details={'event': event})

# API Gateway 버전 감지 및 HTTP 메서드와 경로 추출
if 'version' in event and event['version'] == '2.0':
# API Gateway v2.0 형식
http_method = event['requestContext']['http']['method']
path = event['rawPath']
path_parameters = event.get('pathParameters') or {}
body = event.get('body')
else:
# API Gateway v1.0 형식 (기존)
http_method = event['httpMethod']
path = event['path']
path_parameters = event.get('pathParameters') or {}
body = event.get('body')

log_structured('INFO', 'Request parsed', details={
'method': http_method,
'path': path,
'parameters': path_parameters,
'has_body': bool(body)
})

# OPTIONS 요청 처리 (CORS preflight)
if http_method == 'OPTIONS':
log_structured('INFO', 'CORS preflight request handled')
return {
'statusCode': 200,
'headers': headers,
'body': ''
}

# 라우팅 개선
if http_method == 'POST' and path == '/api/session':
return create_session(headers)
elif http_method == 'GET' and path.startswith('/api/session/'):
# 경로에서 sessionId 추출
session_id = path.split('/')[-1] if path_parameters.get('sessionId') is None else path_parameters['sessionId']
return get_session(session_id, headers)
elif http_method == 'DELETE' and path.startswith('/api/session/'):
# 경로에서 sessionId 추출
session_id = path.split('/')[-1] if path_parameters.get('sessionId') is None else path_parameters['sessionId']
return delete_session(session_id, headers)
elif http_method == 'PATCH' and path.endswith('/state'):
# PATCH /api/session/{sessionId}/state 처리
# 경로에서 sessionId 추출 (state 전의 부분)
path_parts = path.split('/')
if len(path_parts) >= 4:
session_id = path_parts[-2] # /api/session/{sessionId}/state에서 sessionId 추출
else:
session_id = path_parameters.get('sessionId')
return update_session_state(session_id, body, headers)
else:
log_structured('WARNING', 'Route not found', details={
'method': http_method,
'path': path,
'available_routes': [
'POST /api/session',
'GET /api/session/{sessionId}',
'DELETE /api/session/{sessionId}',
'PATCH /api/session/{sessionId}/state'
]
})
return {
'statusCode': 404,
'headers': headers,
'body': json.dumps({
'error': 'Not Found',
'method': http_method,
'path': path
})
}

except Exception as e:
duration = time.time() - start_time
log_structured('ERROR', 'Lambda execution failed',
duration=duration,
details={'error': str(e), 'error_type': type(e).__name__})
return {
'statusCode': 500,
'headers': headers,
'body': json.dumps({'error': f'Internal Server Error: {str(e)}'})
}

def generate_session_id():
"""세션 ID 생성 (sess_ + 32자리 hex)"""
return f"sess_{uuid.uuid4().hex}"

def is_valid_session_id(session_id):
"""세션 ID 형식 검증"""
if not session_id or not isinstance(session_id, str):
return False
pattern = r'^sess_[a-f0-9]{32}$'
return bool(re.match(pattern, session_id))

def is_valid_project_state(state):
"""프로젝트 상태 검증"""
valid_states = ['setup', 'generating', 'completed', 'failed']
return state in valid_states

def create_session(headers):
"""새 세션 생성 (개선된 버전)"""
start_time = time.time()

try:
log_structured('INFO', 'Creating new session', operation='CREATE_SESSION')

# 새 세션 ID 생성
session_id = generate_session_id()

# 현재 시간과 만료 시간 (60분으로 연장)
now = datetime.utcnow()
expires_at = now + timedelta(minutes=60) # 20분 -> 60분으로 변경

# Unix timestamp로 변환
created_timestamp = int(now.timestamp())
expires_timestamp = int(expires_at.timestamp())

# DynamoDB에 세션 저장
session_data = {
'sessionId': session_id,
'createdAt': created_timestamp,
'expiresAt': expires_timestamp, # TTL로 사용
'isValid': True,
'fileCount': 0,
'maxFiles': 20,
'projectState': 'setup', # 기본 프로젝트 상태
'updatedAt': created_timestamp, # 업데이트 시간 추가
'projectData': {
'name': 'demo',
'springBootVersion': '4.0.0 (SNAPSHOT)',
'description': 'Demo project for Spring Boot',
'group': 'com.example',
'artifact': 'demo'
}
}

# 세션 생성
table.put_item(Item=session_data)

# 세션 생성 직후 검증 (일관성 확인)
try:
verification = table.get_item(
Key={'sessionId': session_id},
ConsistentRead=True # 강한 일관성으로 읽기
)
if 'Item' not in verification:
raise Exception("Session creation verification failed")
log_structured('DEBUG', 'Session creation verified',
session_id=session_id,
operation='CREATE_SESSION')
except Exception as verify_error:
log_structured('WARNING', 'Session creation verification failed, retrying',
session_id=session_id,
operation='CREATE_SESSION',
details={'verify_error': str(verify_error)})
# 재시도 로직
time.sleep(0.1) # 100ms 대기
verification = table.get_item(Key={'sessionId': session_id})
if 'Item' not in verification:
raise Exception("Session creation failed - not found after creation")
log_structured('INFO', 'Session creation verified after retry',
session_id=session_id,
operation='CREATE_SESSION')

# 응답 데이터
response_data = {
'sessionId': session_id,
'expiresAt': expires_timestamp,
'createdAt': created_timestamp,
'maxFiles': 20
}

duration = time.time() - start_time
log_structured('INFO', 'Session created and verified successfully',
session_id=session_id,
operation='CREATE_SESSION',
duration=duration,
details={'expires_at': expires_timestamp, 'max_files': 20, 'duration_minutes': 60})

return {
'statusCode': 201,
'headers': headers,
'body': json.dumps(response_data)
}

except Exception as e:
duration = time.time() - start_time
log_structured('ERROR', 'Failed to create session',
operation='CREATE_SESSION',
duration=duration,
details={'error': str(e), 'error_type': type(e).__name__})
return {
'statusCode': 500,
'headers': headers,
'body': json.dumps({
'error': 'Failed to create session',
'details': str(e)
})
}

def get_session(session_id, headers):
"""세션 조회 및 검증 (개선된 버전)"""
start_time = time.time()

try:
log_structured('INFO', 'Getting session',
session_id=session_id,
operation='GET_SESSION')

if not session_id or not is_valid_session_id(session_id):
log_structured('WARNING', 'Invalid session ID format',
session_id=session_id,
operation='GET_SESSION')
return {
'statusCode': 400,
'headers': headers,
'body': json.dumps({
'error': 'Invalid session ID format',
'valid_format': 'sess_[32-character-hex]',
'provided': session_id if session_id else 'null'
})
}

# DynamoDB에서 세션 조회 (강한 일관성)
response = table.get_item(
Key={'sessionId': session_id},
ConsistentRead=True # 강한 일관성으로 읽기
)

if 'Item' not in response:
log_structured('WARNING', 'Session not found in database',
session_id=session_id,
operation='GET_SESSION')
return {
'statusCode': 404,
'headers': headers,
'body': json.dumps({
'error': 'Session not found',
'sessionId': session_id,
'suggestion': 'Session may have been deleted or never created'
})
}

session = response['Item']

# 만료 시간 확인 (더 자세한 정보 제공)
current_timestamp = int(datetime.utcnow().timestamp())
expires_at = int(session['expiresAt'])

if current_timestamp > expires_at:
# 만료된 세션에 대한 자세한 정보 제공
expired_minutes_ago = (current_timestamp - expires_at) / 60

log_structured('WARNING', 'Session expired, deleting',
session_id=session_id,
operation='GET_SESSION',
details={
'current_time': current_timestamp,
'expires_at': expires_at,
'expired_minutes_ago': round(expired_minutes_ago, 1)
})

# 만료된 세션 삭제
table.delete_item(Key={'sessionId': session_id})

return {
'statusCode': 410, # Gone
'headers': headers,
'body': json.dumps({
'error': 'Session expired',
'sessionId': session_id,
'expiredAt': expires_at,
'currentTime': current_timestamp,
'expiredMinutesAgo': round(expired_minutes_ago, 1),
'suggestion': 'Please create a new session'
})
}

# 세션이 유효한 경우 응답 데이터
response_data = {
'sessionId': session['sessionId'],
'valid': session['isValid'],
'expiresAt': expires_at,
'fileCount': int(session['fileCount']),
'maxFiles': int(session['maxFiles']),
'projectState': session.get('projectState', 'setup'),
'downloadUrl': session.get('downloadUrl'),
'projectStructureUrl': session.get('projectStructureUrl'),
'errorMessage': session.get('errorMessage'),
'projectData': session.get('projectData', {}),
# 추가 정보
'createdAt': int(session['createdAt']),
'updatedAt': int(session.get('updatedAt', session['createdAt'])),
'remainingMinutes': round((expires_at - current_timestamp) / 60, 1)
}

duration = time.time() - start_time
log_structured('INFO', 'Session retrieved successfully',
session_id=session_id,
operation='GET_SESSION',
duration=duration,
details={
'project_state': response_data['projectState'],
'file_count': response_data['fileCount'],
'remaining_minutes': response_data['remainingMinutes'],
'has_download_url': bool(response_data['downloadUrl']),
'has_structure_url': bool(response_data['projectStructureUrl']),
'has_error_message': bool(response_data['errorMessage'])
})

return {
'statusCode': 200,
'headers': headers,
'body': json.dumps(response_data)
}

except Exception as e:
duration = time.time() - start_time
log_structured('ERROR', 'Failed to get session',
session_id=session_id,
operation='GET_SESSION',
duration=duration,
details={'error': str(e), 'error_type': type(e).__name__})
return {
'statusCode': 500,
'headers': headers,
'body': json.dumps({
'error': 'Failed to get session',
'sessionId': session_id,
'details': str(e)
})
}

def update_session_state(session_id, body, headers):
"""세션 상태 업데이트 (개선된 버전)"""
start_time = time.time()

try:
log_structured('INFO', 'Updating session state',
session_id=session_id,
operation='UPDATE_SESSION')

if not session_id or not is_valid_session_id(session_id):
log_structured('WARNING', 'Invalid session ID format',
session_id=session_id,
operation='UPDATE_SESSION')
return {
'statusCode': 400,
'headers': headers,
'body': json.dumps({
'error': 'Invalid session ID format',
'valid_format': 'sess_[32-character-hex]',
'provided': session_id if session_id else 'null'
})
}

# 요청 바디 파싱
if not body:
log_structured('WARNING', 'Request body missing',
session_id=session_id,
operation='UPDATE_SESSION')
return {
'statusCode': 400,
'headers': headers,
'body': json.dumps({'error': 'Request body is required'})
}

try:
request_data = json.loads(body)
except json.JSONDecodeError as e:
log_structured('WARNING', 'Invalid JSON in request body',
session_id=session_id,
operation='UPDATE_SESSION',
details={'json_error': str(e)})
return {
'statusCode': 400,
'headers': headers,
'body': json.dumps({
'error': 'Invalid JSON in request body',
'details': str(e)
})
}

# 필수 필드 검증
project_state = request_data.get('projectState')
if not project_state:
log_structured('WARNING', 'Project state missing',
session_id=session_id,
operation='UPDATE_SESSION')
return {
'statusCode': 400,
'headers': headers,
'body': json.dumps({'error': 'projectState is required'})
}

if not is_valid_project_state(project_state):
log_structured('WARNING', 'Invalid project state',
session_id=session_id,
operation='UPDATE_SESSION',
details={'provided_state': project_state, 'valid_states': ['setup', 'generating', 'completed', 'failed']})
return {
'statusCode': 400,
'headers': headers,
'body': json.dumps({
'error': 'Invalid project state',
'validStates': ['setup', 'generating', 'completed', 'failed'],
'provided': project_state
})
}

# 세션 존재 및 유효성 확인 (강한 일관성)
response = table.get_item(
Key={'sessionId': session_id},
ConsistentRead=True
)
if 'Item' not in response:
log_structured('WARNING', 'Session not found for update',
session_id=session_id,
operation='UPDATE_SESSION')
return {
'statusCode': 404,
'headers': headers,
'body': json.dumps({
'error': 'Session not found',
'sessionId': session_id
})
}

session = response['Item']

# 만료 시간 확인
current_timestamp = int(datetime.utcnow().timestamp())
expires_at = int(session['expiresAt'])
if current_timestamp > expires_at:
expired_minutes_ago = (current_timestamp - expires_at) / 60
log_structured('WARNING', 'Cannot update expired session',
session_id=session_id,
operation='UPDATE_SESSION',
details={
'current_time': current_timestamp,
'expires_at': expires_at,
'expired_minutes_ago': round(expired_minutes_ago, 1)
})
return {
'statusCode': 410,
'headers': headers,
'body': json.dumps({
'error': 'Session expired',
'sessionId': session_id,
'expiredMinutesAgo': round(expired_minutes_ago, 1)
})
}

# 업데이트할 데이터 준비
update_expression = "SET projectState = :projectState, updatedAt = :updatedAt"
expression_attribute_values = {
':projectState': project_state,
':updatedAt': current_timestamp
}

# projectData가 있으면 함께 업데이트
project_data = request_data.get('projectData')
if project_data:
update_expression += ", projectData = :projectData"
expression_attribute_values[':projectData'] = project_data

# DynamoDB 업데이트
table.update_item(
Key={'sessionId': session_id},
UpdateExpression=update_expression,
ExpressionAttributeValues=expression_attribute_values
)

duration = time.time() - start_time
log_structured('INFO', 'Session state updated successfully',
session_id=session_id,
operation='UPDATE_SESSION',
duration=duration,
details={
'new_state': project_state,
'has_project_data': bool(project_data),
'updated_at': current_timestamp
})

return {
'statusCode': 200,
'headers': headers,
'body': json.dumps({
'message': 'Session state updated successfully',
'sessionId': session_id,
'newState': project_state,
'updatedAt': current_timestamp
})
}

except Exception as e:
duration = time.time() - start_time
log_structured('ERROR', 'Failed to update session state',
session_id=session_id,
operation='UPDATE_SESSION',
duration=duration,
details={'error': str(e), 'error_type': type(e).__name__})
return {
'statusCode': 500,
'headers': headers,
'body': json.dumps({
'error': 'Failed to update session state',
'sessionId': session_id,
'details': str(e)
})
}

def delete_session(session_id, headers):
"""세션 삭제 (개선된 버전)"""
start_time = time.time()

try:
log_structured('INFO', 'Deleting session',
session_id=session_id,
operation='DELETE_SESSION')

if not session_id or not is_valid_session_id(session_id):
log_structured('WARNING', 'Invalid session ID format for deletion',
session_id=session_id,
operation='DELETE_SESSION')
return {
'statusCode': 400,
'headers': headers,
'body': json.dumps({
'error': 'Invalid session ID format',
'valid_format': 'sess_[32-character-hex]',
'provided': session_id if session_id else 'null'
})
}

# 세션 존재 확인 (선택적)
try:
response = table.get_item(Key={'sessionId': session_id})
session_existed = 'Item' in response
except Exception as e:
log_structured('WARNING', 'Could not verify session existence before deletion',
session_id=session_id,
operation='DELETE_SESSION',
details={'error': str(e)})
session_existed = None # 불확실

# DynamoDB에서 세션 삭제
table.delete_item(Key={'sessionId': session_id})

duration = time.time() - start_time
log_structured('INFO', 'Session deleted successfully',
session_id=session_id,
operation='DELETE_SESSION',
duration=duration,
details={'session_existed': session_existed})

return {
'statusCode': 204, # No Content
'headers': headers,
'body': ''
}

except Exception as e:
duration = time.time() - start_time
log_structured('ERROR', 'Failed to delete session',
session_id=session_id,
operation='DELETE_SESSION',
duration=duration,
details={'error': str(e), 'error_type': type(e).__name__})
return {
'statusCode': 500,
'headers': headers,
'body': json.dumps({
'error': 'Failed to delete session',
'sessionId': session_id,
'details': str(e)
})
}
