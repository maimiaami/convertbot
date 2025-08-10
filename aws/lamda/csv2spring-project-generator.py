import json
import boto3
import os
import csv
import io
import zipfile
import tempfile
import uuid
import time
import threading
from datetime import datetime, timedelta
from typing import Dict, List, Any, Optional
import re
from urllib.parse import unquote

# AWS 클라이언트 초기화
s3_client = boto3.client('s3')
lambda_client = boto3.client('lambda')
bedrock_agent_runtime = boto3.client('bedrock-agent-runtime', region_name=os.environ.get('AWS_REGION', 'ap-northeast-2'))
dynamodb = boto3.resource('dynamodb')

# 환경 변수
S3_BUCKET_FILES = 'csv2spring-files'  # 업로드된 CSV 파일들
S3_BUCKET_PROJECTS = os.environ.get('S3_BUCKET_NAME', 'csv2spring-projects')  # 생성된 프로젝트들
BEDROCK_AGENT_ID = os.environ.get('BEDROCK_AGENT_ID', 'VPPSFJ8VUF')
BEDROCK_AGENT_ALIAS_ID = os.environ.get('BEDROCK_AGENT_ALIAS_ID', 'VTSE72E3K0')
SESSIONS_TABLE = 'csv2spring-sessions'

# Lambda 함수 이름 (여기서 직접 정의)
LAMBDA_FUNCTION_NAME = 'csv2spring-generate-project'  # 실제 Lambda 함수 이름으로 변경하세요

# DynamoDB 테이블
sessions_table = dynamodb.Table(SESSIONS_TABLE)

# 진행 상황 추적을 위한 전역 변수
progress_tracker = {
    'session_id': None,
    'current_step': None,
    'step_details': None,
    'start_time': None,
    'stop_flag': False
}

def log_structured(level: str, message: str, session_id: str = None, step: str = None, details: Dict = None, duration: float = None):
    """구조화된 로그 출력"""
    log_entry = {
        'timestamp': datetime.utcnow().isoformat() + 'Z',
        'level': level,
        'message': message,
        'service': 'csv2spring-generate-project',
    }

    if session_id:
        log_entry['session_id'] = session_id

    if step:
        log_entry['step'] = step

    if details:
        log_entry['details'] = details

    if duration is not None:
        log_entry['duration_ms'] = round(duration * 1000, 2)

    print(json.dumps(log_entry))

def get_actual_function_name(context):
    """실제 Lambda 함수 이름을 가져오는 함수"""
    # 1. Context에서 ARN 파싱하여 함수 이름 추출
    try:
        if hasattr(context, 'invoked_function_arn') and context.invoked_function_arn:
            # ARN 형식: arn:aws:lambda:region:account-id:function:function-name
            arn_parts = context.invoked_function_arn.split(':')
            if len(arn_parts) >= 6:
                return arn_parts[6].split('$')[0]  # 버전/별칭 제거
    except Exception as e:
        log_structured('WARNING', f'Failed to parse function ARN: {str(e)}')

    # 2. Context의 function_name 사용
    try:
        if hasattr(context, 'function_name') and context.function_name:
            return context.function_name
    except Exception as e:
        log_structured('WARNING', f'Failed to get function_name from context: {str(e)}')

    # 3. 환경 변수에서 가져오기
    try:
        env_name = os.environ.get('AWS_LAMBDA_FUNCTION_NAME')
        if env_name:
            return env_name
    except Exception as e:
        log_structured('WARNING', f'Failed to get function name from env: {str(e)}')

    # 4. 마지막 대안으로 상수 사용
    log_structured('INFO', f'Using predefined function name: {LAMBDA_FUNCTION_NAME}')
    return LAMBDA_FUNCTION_NAME

def lambda_handler(event, context):
    """Lambda 함수 진입점"""
    headers = {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token,X-Amz-User-Agent',
        'Access-Control-Allow-Methods': 'POST,OPTIONS'
    }

    start_time = time.time()
    session_id = None

    try:
        log_structured('INFO', 'Lambda execution started', details={'event': event})

        # Worker 모드 체크 (직접 호출된 경우)
        if 'sessionId' in event and 'mode' in event and event['mode'] == 'worker':
            # Worker 모드: 실제 프로젝트 생성 수행
            return handle_worker_generation(event, context)

        # API Gateway 모드: 즉시 응답 반환
        return handle_api_request(event, context, headers, start_time)

    except Exception as e:
        duration = time.time() - start_time
        error_message = str(e)

        log_structured('ERROR', 'Lambda execution failed',
                      session_id=session_id, duration=duration,
                      details={'error': error_message, 'error_type': type(e).__name__})

        return {
            'statusCode': 500,
            'headers': headers,
            'body': json.dumps({'error': f'Internal Server Error: {error_message}'})
        }

def handle_api_request(event, context, headers, start_time):
    """API Gateway 요청 처리 - 즉시 응답"""
    try:
        # HTTP 메서드 추출
        if 'version' in event and event['version'] == '2.0':
            http_method = event['requestContext']['http']['method']
            path = event['rawPath']
            path_parameters = event.get('pathParameters') or {}
        else:
            http_method = event['httpMethod']
            path = event['path']
            path_parameters = event.get('pathParameters') or {}

        # OPTIONS 요청 처리
        if http_method == 'OPTIONS':
            log_structured('INFO', 'OPTIONS request handled')
            return {
                'statusCode': 200,
                'headers': headers,
                'body': ''
            }

        # POST 요청만 처리
        if http_method != 'POST':
            log_structured('WARNING', f'Method not allowed: {http_method}')
            return {
                'statusCode': 405,
                'headers': headers,
                'body': json.dumps({'error': 'Method Not Allowed'})
            }

        # 세션 ID 추출
        session_id = path_parameters.get('sessionId')
        if not session_id:
            log_structured('ERROR', 'Session ID is missing from path parameters', details={'path_parameters': path_parameters})
            return {
                'statusCode': 400,
                'headers': headers,
                'body': json.dumps({'error': 'Session ID is required'})
            }

        log_structured('INFO', 'Processing API request', session_id=session_id)

        # 1. 기본 검증 수행
        if not validate_session_and_files(session_id):
            return {
                'statusCode': 400,
                'headers': headers,
                'body': json.dumps({'error': 'Invalid session or no files found'})
            }

        # 2. 세션 상태를 generating으로 즉시 업데이트
        update_session_to_generating(session_id)

        # 3. 비동기로 실제 프로젝트 생성 시작
        start_async_generation(session_id, context)

        duration = time.time() - start_time
        log_structured('INFO', 'API request processed - async generation started',
                      session_id=session_id, duration=duration)

        # 4. 즉시 202 응답 반환
        return {
            'statusCode': 202,  # Accepted
            'headers': headers,
            'body': json.dumps({
                'message': 'Project generation started',
                'status': 'generating',
                'sessionId': session_id
            })
        }

    except Exception as e:
        log_structured('ERROR', f'Error processing API request: {str(e)}')
        return {
            'statusCode': 500,
            'headers': headers,
            'body': json.dumps({'error': str(e)})
        }

def handle_worker_generation(event, context):
    """Worker 모드: 실제 프로젝트 생성 수행"""
    session_id = event.get('sessionId')

    try:
        log_structured('INFO', 'Worker generation started', session_id=session_id)

        # 진행상황 추적 시작 (Worker에서만)
        progress_tracker['stop_flag'] = False
        progress_thread = threading.Thread(target=log_progress_periodically, daemon=True)
        progress_thread.start()

        # 실제 프로젝트 생성 수행
        result = generate_project(session_id)

        # 진행상황 추적 중지
        progress_tracker['stop_flag'] = True

        log_structured('INFO', 'Worker generation completed successfully',
                      session_id=session_id, details={'result': result})

        return {
            'statusCode': 200,
            'body': json.dumps({
                'status': 'completed',
                'result': result
            })
        }

    except Exception as e:
        # 진행상황 추적 중지
        progress_tracker['stop_flag'] = True

        error_message = str(e)
        log_structured('ERROR', 'Worker generation failed',
                      session_id=session_id, details={'error': error_message})

        # 실패 시 세션 상태 업데이트
        update_session_failure(session_id, error_message)

        return {
            'statusCode': 500,
            'body': json.dumps({
                'status': 'failed',
                'error': error_message
            })
        }

def validate_session_and_files(session_id: str) -> bool:
    """세션과 파일 존재 여부 간단 검증"""
    try:
        # 세션 검증
        session_data = get_session_data(session_id)
        if not session_data:
            log_structured('WARNING', 'Session validation failed', session_id=session_id)
            return False

        # 파일 존재 검증
        uploaded_files = get_uploaded_files(session_id)
        if not uploaded_files:
            log_structured('WARNING', 'No files found for session', session_id=session_id)
            return False

        log_structured('INFO', 'Session and files validation passed', session_id=session_id,
                      details={'file_count': len(uploaded_files)})
        return True

    except Exception as e:
        log_structured('ERROR', f'Validation error: {str(e)}', session_id=session_id)
        return False

def update_session_to_generating(session_id: str):
    """세션 상태를 generating으로 업데이트"""
    try:
        sessions_table.update_item(
            Key={'sessionId': session_id},
            UpdateExpression="SET projectState = :state, updatedAt = :time",
            ExpressionAttributeValues={
                ':state': 'generating',
                ':time': int(datetime.utcnow().timestamp())
            }
        )
        log_structured('INFO', 'Session updated to generating state', session_id=session_id)

    except Exception as e:
        log_structured('ERROR', f'Failed to update session to generating: {str(e)}', session_id=session_id)

def start_async_generation(session_id: str, context):
    """비동기로 프로젝트 생성 시작"""
    try:
        # 실제 함수 이름 가져오기
        function_name = get_actual_function_name(context)

        # 디버깅을 위한 상세 로그
        log_structured('DEBUG', 'Lambda context information', session_id=session_id,
                      details={
                          'context_function_name': getattr(context, 'function_name', 'not_available'),
                          'context_arn': getattr(context, 'invoked_function_arn', 'not_available'),
                          'resolved_function_name': function_name,
                          'predefined_name': LAMBDA_FUNCTION_NAME
                      })

        # 같은 Lambda 함수를 Worker 모드로 비동기 호출
        invoke_payload = {
            'sessionId': session_id,
            'mode': 'worker'
        }

        log_structured('INFO', 'Invoking Lambda function asynchronously',
                      session_id=session_id,
                      details={
                          'function_name': function_name,
                          'payload': invoke_payload
                      })

        response = lambda_client.invoke(
            FunctionName=function_name,
            InvocationType='Event',  # 비동기 호출
            Payload=json.dumps(invoke_payload)
        )

        log_structured('INFO', 'Async generation started successfully',
                      session_id=session_id,
                      details={
                          'function_name': function_name,
                          'response_status': response.get('StatusCode'),
                          'request_id': response.get('ResponseMetadata', {}).get('RequestId')
                      })

    except Exception as e:
        error_message = str(e)
        log_structured('ERROR', f'Failed to start async generation: {error_message}',
                      session_id=session_id,
                      details={
                          'error_type': type(e).__name__,
                          'attempted_function_name': get_actual_function_name(context) if context else 'unknown'
                      })

        # 실패 시 세션 상태를 다시 setup으로 변경
        update_session_failure(session_id, f'Failed to start generation: {error_message}')

def log_progress_periodically():
    """5초마다 진행상황을 로그로 남기는 함수 (Worker에서만 실행)"""
    while not progress_tracker['stop_flag']:
        if progress_tracker['session_id'] and progress_tracker['current_step']:
            elapsed = time.time() - progress_tracker['start_time'] if progress_tracker['start_time'] else 0

            log_structured(
                level='INFO',
                message=f'Progress Update: {progress_tracker["current_step"]}',
                session_id=progress_tracker['session_id'],
                step=progress_tracker['current_step'],
                details={
                    'step_details': progress_tracker['step_details'],
                    'elapsed_seconds': round(elapsed, 1),
                    'status': 'IN_PROGRESS'
                }
            )

        # 5초 대기 (단, stop_flag 체크)
        for _ in range(50):  # 0.1초씩 50번 = 5초
            if progress_tracker['stop_flag']:
                break
            time.sleep(0.1)

def update_progress(session_id: str, step: str, details: str = None):
    """진행상황 업데이트"""
    progress_tracker['session_id'] = session_id
    progress_tracker['current_step'] = step
    progress_tracker['step_details'] = details
    if not progress_tracker['start_time']:
        progress_tracker['start_time'] = time.time()

    log_structured(
        level='INFO',
        message=f'Step Started: {step}',
        session_id=session_id,
        step=step,
        details={'step_details': details} if details else None
    )

# =========================
# 프로젝트 생성 로직들
# =========================

def generate_project(session_id: str) -> Dict[str, Any]:
    """프로젝트 생성 메인 함수"""
    try:
        update_progress(session_id, 'VALIDATION', 'Validating session and retrieving data')

        # 1. 세션 검증 및 데이터 조회
        session_data = get_session_data(session_id)
        if not session_data:
            raise Exception("Session not found or expired")

        log_structured('INFO', 'Session validation completed', session_id=session_id,
                      step='VALIDATION', details={'session_valid': True})

        update_progress(session_id, 'FILE_DISCOVERY', 'Searching for uploaded CSV files')

        # 2. 업로드된 파일 목록 조회
        uploaded_files = get_uploaded_files(session_id)
        if not uploaded_files:
            raise Exception("No CSV files found for this session")

        log_structured('INFO', 'Files discovered', session_id=session_id,
                      step='FILE_DISCOVERY', details={'file_count': len(uploaded_files), 'files': [f['filename'] for f in uploaded_files]})

        update_progress(session_id, 'CSV_ANALYSIS', f'Analyzing {len(uploaded_files)} CSV files')

        # 3. CSV 데이터 수집 및 분석
        csv_data = collect_csv_data(uploaded_files)

        log_structured('INFO', 'CSV analysis completed', session_id=session_id,
                      step='CSV_ANALYSIS', details={'processed_files': len(csv_data), 'total_tables': len(csv_data)})

        update_progress(session_id, 'METADATA_PREP', 'Preparing project metadata')

        # 4. 프로젝트 메타데이터 준비
        project_metadata = prepare_project_metadata(session_data)

        log_structured('INFO', 'Project metadata prepared', session_id=session_id,
                      step='METADATA_PREP', details={'project_name': project_metadata['name'], 'package': project_metadata['packageName']})

        update_progress(session_id, 'BEDROCK_GENERATION', 'Generating code using Bedrock AI')

        # 5. Bedrock 에이전트 호출
        generated_code = call_bedrock_agent(project_metadata, csv_data, session_id)

        update_progress(session_id, 'PROJECT_PACKAGING', 'Creating ZIP package')

        # 6. 프로젝트 파일 생성 및 ZIP 압축
        zip_file_key = create_project_zip(session_id, generated_code, project_metadata)

        update_progress(session_id, 'URL_GENERATION', 'Generating download URL')

        # 7. 다운로드 URL 생성
        download_url = generate_download_url(zip_file_key)

        update_progress(session_id, 'SESSION_UPDATE', 'Updating session status')

        # 8. 세션 업데이트
        update_session_completion(session_id, download_url)

        result = {
            'message': 'Project generated successfully',
            'downloadUrl': download_url,
            'projectName': project_metadata['artifact']
        }

        log_structured('INFO', 'Project generation workflow completed', session_id=session_id,
                      step='COMPLETED', details=result)

        return result

    except Exception as e:
        log_structured('ERROR', f'Project generation failed: {str(e)}', session_id=session_id,
                      step=progress_tracker.get('current_step', 'UNKNOWN'),
                      details={'error_type': type(e).__name__})

        # 실패 시 세션 상태 업데이트
        update_session_failure(session_id, str(e))
        raise e

def get_session_data(session_id: str) -> Optional[Dict[str, Any]]:
    """세션 데이터 조회"""
    try:
        step_start = time.time()
        response = sessions_table.get_item(Key={'sessionId': session_id})

        if 'Item' not in response:
            log_structured('WARNING', 'Session not found in DynamoDB', session_id=session_id,
                          step='SESSION_LOOKUP', duration=time.time() - step_start)
            return None

        session = response['Item']

        # 만료 시간 확인
        current_timestamp = int(datetime.utcnow().timestamp())
        if current_timestamp > session['expiresAt']:
            log_structured('WARNING', 'Session expired', session_id=session_id,
                          step='SESSION_LOOKUP', duration=time.time() - step_start,
                          details={'expires_at': session['expiresAt'], 'current_time': current_timestamp})
            return None

        log_structured('INFO', 'Session data retrieved successfully', session_id=session_id,
                      step='SESSION_LOOKUP', duration=time.time() - step_start)

        return session

    except Exception as e:
        log_structured('ERROR', f'Error getting session data: {str(e)}', session_id=session_id,
                      step='SESSION_LOOKUP')
        return None

def get_uploaded_files(session_id: str) -> List[Dict[str, str]]:
    """업로드된 파일 목록 조회"""
    try:
        step_start = time.time()
        # S3에서 세션별 파일 목록 조회 - sessions/ 프리픽스 추가
        prefix = f"sessions/{session_id}/"

        log_structured('INFO', f'Searching S3 for files', session_id=session_id,
                      step='FILE_SEARCH', details={'bucket': S3_BUCKET_FILES, 'prefix': prefix})

        response = s3_client.list_objects_v2(
            Bucket=S3_BUCKET_FILES,
            Prefix=prefix
        )

        files = []
        if 'Contents' in response:
            log_structured('INFO', f'Found S3 objects', session_id=session_id,
                          step='FILE_SEARCH', details={'object_count': len(response['Contents'])})

            for obj in response['Contents']:
                # 파일명에서 sessions/세션ID/ 제거
                filename = obj['Key'].replace(prefix, '')
                if filename and filename.endswith('.csv'):
                    files.append({
                        'key': obj['Key'],
                        'filename': filename,
                        'size': obj['Size']
                    })
                    log_structured('DEBUG', f'Added CSV file', session_id=session_id,
                                  step='FILE_SEARCH', details={'filename': filename, 'size': obj['Size']})
        else:
            log_structured('WARNING', 'No files found in S3', session_id=session_id,
                          step='FILE_SEARCH', details={'bucket': S3_BUCKET_FILES, 'prefix': prefix})

        duration = time.time() - step_start
        log_structured('INFO', f'File search completed', session_id=session_id,
                      step='FILE_SEARCH', duration=duration, details={'csv_file_count': len(files)})

        return files

    except Exception as e:
        log_structured('ERROR', f'Error getting uploaded files: {str(e)}', session_id=session_id,
                      step='FILE_SEARCH', details={'bucket': S3_BUCKET_FILES, 'prefix': f'sessions/{session_id}/'})
        return []

def collect_csv_data(files: List[Dict[str, str]]) -> List[Dict[str, Any]]:
    """CSV 파일들의 데이터 수집 및 분석"""
    csv_data = []

    for i, file_info in enumerate(files):
        try:
            file_start = time.time()
            session_id = progress_tracker.get('session_id')

            log_structured('INFO', f'Processing CSV file ({i+1}/{len(files)})', session_id=session_id,
                          step='CSV_PROCESSING', details={'filename': file_info['filename'], 'key': file_info['key']})

            # S3에서 파일 읽기
            response = s3_client.get_object(Bucket=S3_BUCKET_FILES, Key=file_info['key'])
            content = response['Body'].read().decode('utf-8')

            # CSV 파싱
            csv_reader = csv.reader(io.StringIO(content))
            rows = list(csv_reader)

            if not rows:
                log_structured('WARNING', 'Empty CSV file', session_id=session_id,
                              step='CSV_PROCESSING', details={'filename': file_info['filename']})
                continue

            # 헤더와 샘플 데이터 분리
            headers = rows[0]
            sample_data = rows[1:6]  # 최대 5행의 샘플 데이터

            # 컬럼 타입 추론
            columns = analyze_columns(headers, sample_data)

            csv_file_data = {
                'filename': file_info['filename'],
                'tableName': filename_to_table_name(file_info['filename']),
                'columns': columns,
                'sampleData': sample_data,
                'totalRows': len(rows) - 1
            }

            csv_data.append(csv_file_data)

            duration = time.time() - file_start
            log_structured('INFO', f'CSV file processed successfully', session_id=session_id,
                          step='CSV_PROCESSING', duration=duration,
                          details={'filename': file_info['filename'], 'columns': len(columns), 'rows': len(rows) - 1})

        except Exception as e:
            log_structured('ERROR', f'Error processing CSV file', session_id=session_id,
                          step='CSV_PROCESSING', details={'filename': file_info['filename'], 'error': str(e)})
            continue

    session_id = progress_tracker.get('session_id')
    log_structured('INFO', f'CSV data collection completed', session_id=session_id,
                  step='CSV_PROCESSING', details={'total_processed': len(csv_data), 'total_files': len(files)})

    return csv_data

def analyze_columns(headers: List[str], sample_data: List[List[str]]) -> List[Dict[str, Any]]:
    """컬럼 타입 분석"""
    columns = []

    for i, header in enumerate(headers):
        column_name = clean_column_name(header)
        java_type = infer_java_type(sample_data, i)

        columns.append({
            'name': column_name,
            'originalName': header,
            'type': java_type,
            'nullable': True  # 기본적으로 nullable로 설정
        })

    return columns

def clean_column_name(name: str) -> str:
    """컬럼명을 Java 필드명으로 변환"""
    # 특수문자 제거 및 camelCase 변환
    cleaned = re.sub(r'[^a-zA-Z0-9_]', '_', name.strip())
    words = cleaned.split('_')

    if not words or not words[0]:
        return 'field'

    # camelCase로 변환
    camel_case = words[0].lower()
    for word in words[1:]:
        if word:
            camel_case += word.capitalize()

    return camel_case

def infer_java_type(sample_data: List[List[str]], column_index: int) -> str:
    """샘플 데이터를 기반으로 Java 타입 추론"""
    if column_index >= len(sample_data[0]) if sample_data else True:
        return 'String'

    # 해당 컬럼의 모든 값 수집
    values = []
    for row in sample_data:
        if column_index < len(row) and row[column_index].strip():
            values.append(row[column_index].strip())

    if not values:
        return 'String'

    # 타입 추론 로직
    all_integers = True
    all_numbers = True
    all_dates = True

    for value in values:
        # 정수 체크
        if all_integers:
            try:
                int(value)
            except ValueError:
                all_integers = False

        # 숫자 체크
        if all_numbers:
            try:
                float(value)
            except ValueError:
                all_numbers = False

        # 날짜 체크 (간단한 패턴만)
        if all_dates:
            if not re.match(r'\d{4}-\d{2}-\d{2}', value):
                all_dates = False

    if all_integers:
        return 'Long'
    elif all_numbers:
        return 'Double'
    elif all_dates:
        return 'LocalDate'
    else:
        return 'String'

def filename_to_table_name(filename: str) -> str:
    """파일명을 테이블명으로 변환"""
    name = filename.replace('.csv', '').replace('.CSV', '')
    # camelCase로 변환
    words = re.sub(r'[^a-zA-Z0-9]', ' ', name).split()
    if not words:
        return 'Data'

    table_name = words[0].capitalize()
    for word in words[1:]:
        table_name += word.capitalize()

    return table_name

def prepare_project_metadata(session_data: Dict[str, Any]) -> Dict[str, Any]:
    """프로젝트 메타데이터 준비"""
    project_data = session_data.get('projectData', {})

    return {
        'name': project_data.get('name', 'demo'),
        'group': project_data.get('group', 'com.example'),
        'artifact': project_data.get('artifact', 'demo'),
        'description': project_data.get('description', 'Demo project for Spring Boot'),
        'springBootVersion': project_data.get('springBootVersion', '3.2.0'),
        'packageName': f"{project_data.get('group', 'com.example')}.{project_data.get('artifact', 'demo')}"
    }

def call_bedrock_agent(project_metadata: Dict[str, Any], csv_data: List[Dict[str, Any]], session_id: str) -> Dict[str, str]:
    """Bedrock 에이전트 호출"""
    try:
        step_start = time.time()

        log_structured('INFO', 'Starting Bedrock agent call', session_id=session_id,
                      step='BEDROCK_CALL', details={'csv_files': len(csv_data)})

        # 프롬프트 생성
        prompt = create_bedrock_prompt(project_metadata, csv_data)

        log_structured('INFO', 'Bedrock prompt generated', session_id=session_id,
                      step='BEDROCK_CALL', details={'prompt_length': len(prompt)})

        # Bedrock 에이전트 호출
        bedrock_start = time.time()
        response = bedrock_agent_runtime.invoke_agent(
            agentId=BEDROCK_AGENT_ID,
            agentAliasId=BEDROCK_AGENT_ALIAS_ID,
            sessionId=str(uuid.uuid4()),
            inputText=prompt
        )

        log_structured('INFO', 'Bedrock agent invoked', session_id=session_id,
                      step='BEDROCK_CALL', duration=time.time() - bedrock_start)

        # 응답 파싱
        parse_start = time.time()
        generated_text = ""
        event_stream = response['completion']

        for event in event_stream:
            if 'chunk' in event:
                chunk = event['chunk']
                if 'bytes' in chunk:
                    generated_text += chunk['bytes'].decode('utf-8')

        log_structured('INFO', 'Bedrock response received', session_id=session_id,
                      step='BEDROCK_CALL', duration=time.time() - parse_start,
                      details={'response_length': len(generated_text)})

        # 생성된 코드를 파일별로 분리
        parsed_files = parse_generated_code(generated_text)

        total_duration = time.time() - step_start
        log_structured('INFO', 'Bedrock agent call completed', session_id=session_id,
                      step='BEDROCK_CALL', duration=total_duration,
                      details={'generated_files': len(parsed_files)})

        return parsed_files

    except Exception as e:
        log_structured('ERROR', f'Bedrock agent call failed: {str(e)}', session_id=session_id,
                      step='BEDROCK_CALL', details={'error_type': type(e).__name__})
        raise e

def create_bedrock_prompt(project_metadata: Dict[str, Any], csv_data: List[Dict[str, Any]]) -> str:
    """Bedrock 에이전트용 프롬프트 생성"""
    prompt = f"""
다음 정보를 기반으로 완전한 Spring Boot 프로젝트를 생성해주세요.

프로젝트 정보:
- Name: {project_metadata['name']}
- Group: {project_metadata['group']}
- Artifact: {project_metadata['artifact']}
- Description: {project_metadata['description']}
- Spring Boot Version: {project_metadata['springBootVersion']}
- Package Name: {project_metadata['packageName']}

CSV 데이터 정보:
"""

    for csv_info in csv_data:
        prompt += f"\n테이블: {csv_info['tableName']}\n"
        prompt += "컬럼:\n"
        for col in csv_info['columns']:
            prompt += f"  - {col['name']}: {col['type']}\n"
        prompt += f"총 {csv_info['totalRows']}행의 데이터\n"

    prompt += """
요구사항:
1. Spring Boot 애플리케이션 메인 클래스
2. 각 CSV 파일에 대한 JPA Entity 클래스
3. Repository 인터페이스
4. Service 클래스 (CRUD 기능)
5. REST Controller (GET, POST, PUT, DELETE 엔드포인트)
6. pom.xml (Maven 설정)
7. application.properties
8. README.md

출력 형식을 다음과 같이 맞춰주세요:

=== src/main/java/패키지경로/Application.java ===
[코드 내용]

=== src/main/java/패키지경로/model/EntityName.java ===
[코드 내용]

이런 식으로 각 파일을 구분해서 출력해주세요.
"""

    return prompt

def parse_generated_code(generated_text: str) -> Dict[str, str]:
    """생성된 코드를 파일별로 분리"""
    files = {}

    # === 파일경로 === 패턴으로 파일 분리
    file_pattern = r'=== (.+?) ===\n(.*?)(?=\n=== |$)'
    matches = re.findall(file_pattern, generated_text, re.DOTALL)

    session_id = progress_tracker.get('session_id')
    log_structured('INFO', f'Parsing generated code', session_id=session_id,
                  step='CODE_PARSING', details={'pattern_matches': len(matches)})

    for file_path, content in matches:
        # 파일 경로 정리
        clean_path = file_path.strip()
        clean_content = content.strip()

        if clean_content:
            files[clean_path] = clean_content
            log_structured('DEBUG', f'Parsed file', session_id=session_id,
                          step='CODE_PARSING', details={'file_path': clean_path, 'content_length': len(clean_content)})

    return files

def create_project_zip(session_id: str, generated_files: Dict[str, str], project_metadata: Dict[str, Any]) -> str:
    """프로젝트 파일들을 ZIP으로 압축하여 S3에 업로드"""
    try:
        step_start = time.time()

        log_structured('INFO', f'Creating project ZIP', session_id=session_id,
                      step='ZIP_CREATION', details={'file_count': len(generated_files)})

        # 임시 파일 생성
        with tempfile.NamedTemporaryFile(delete=False, suffix='.zip') as temp_zip:
            with zipfile.ZipFile(temp_zip, 'w', zipfile.ZIP_DEFLATED) as zipf:

                # 생성된 파일들 추가
                for file_path, content in generated_files.items():
                    zipf.writestr(file_path, content)

                # 기본 .gitignore 추가
                gitignore_content = """target/
*.jar
*.war
*.ear
*.class
.DS_Store
.idea/
*.iml
.vscode/
"""
                zipf.writestr('.gitignore', gitignore_content)

            # S3에 업로드
            zip_file_key = f"projects/{session_id}/{project_metadata['artifact']}-{datetime.now().strftime('%Y%m%d%H%M%S')}.zip"

            upload_start = time.time()
            with open(temp_zip.name, 'rb') as zip_data:
                s3_client.put_object(
                    Bucket=S3_BUCKET_PROJECTS,
                    Key=zip_file_key,
                    Body=zip_data,
                    ContentType='application/zip'
                )

            upload_duration = time.time() - upload_start
            total_duration = time.time() - step_start

            log_structured('INFO', f'Project ZIP created and uploaded', session_id=session_id,
                          step='ZIP_CREATION', duration=total_duration,
                          details={'zip_key': zip_file_key, 'upload_duration_ms': round(upload_duration * 1000, 2)})

            return zip_file_key

    except Exception as e:
        log_structured('ERROR', f'Error creating project ZIP: {str(e)}', session_id=session_id,
                      step='ZIP_CREATION')
        raise e

def generate_download_url(zip_file_key: str) -> str:
    """다운로드용 Pre-signed URL 생성"""
    try:
        session_id = progress_tracker.get('session_id')
        step_start = time.time()

        url = s3_client.generate_presigned_url(
            'get_object',
            Params={'Bucket': S3_BUCKET_PROJECTS, 'Key': zip_file_key},
            ExpiresIn=3600  # 1시간 유효
        )

        duration = time.time() - step_start
        log_structured('INFO', f'Download URL generated', session_id=session_id,
                      step='URL_GENERATION', duration=duration,
                      details={'zip_key': zip_file_key, 'expires_in_seconds': 3600})

        return url

    except Exception as e:
        log_structured('ERROR', f'Error generating download URL: {str(e)}',
                      session_id=session_id, step='URL_GENERATION')
        raise e

def update_session_completion(session_id: str, download_url: str):
    """세션 완료 상태 업데이트"""
    try:
        step_start = time.time()

        sessions_table.update_item(
            Key={'sessionId': session_id},
            UpdateExpression="SET projectState = :state, downloadUrl = :url, updatedAt = :time",
            ExpressionAttributeValues={
                ':state': 'completed',
                ':url': download_url,
                ':time': int(datetime.utcnow().timestamp())
            }
        )

        duration = time.time() - step_start
        log_structured('INFO', f'Session updated to completed', session_id=session_id,
                      step='SESSION_UPDATE', duration=duration)

    except Exception as e:
        log_structured('ERROR', f'Error updating session completion: {str(e)}',
                      session_id=session_id, step='SESSION_UPDATE')

def update_session_failure(session_id: str, error_message: str):
    """세션 실패 상태 업데이트"""
    try:
        step_start = time.time()

        sessions_table.update_item(
            Key={'sessionId': session_id},
            UpdateExpression="SET projectState = :state, errorMessage = :error, updatedAt = :time",
            ExpressionAttributeValues={
                ':state': 'failed',
                ':error': error_message,
                ':time': int(datetime.utcnow().timestamp())
            }
        )

        duration = time.time() - step_start
        log_structured('INFO', f'Session updated to failed', session_id=session_id,
                      step='SESSION_UPDATE', duration=duration,
                      details={'error_message': error_message})

    except Exception as e:
        log_structured('ERROR', f'Error updating session failure: {str(e)}',
                      session_id=session_id, step='SESSION_UPDATE')
