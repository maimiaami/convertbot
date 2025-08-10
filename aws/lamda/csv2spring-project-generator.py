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

s3_client = boto3.client('s3')
lambda_client = boto3.client('lambda')
bedrock_agent_runtime = boto3.client('bedrock-agent-runtime', region_name=os.environ.get('AWS_REGION', 'ap-northeast-2'))
dynamodb = boto3.resource('dynamodb')

S3_BUCKET_FILES = 'csv2spring-files'
S3_BUCKET_PROJECTS = os.environ.get('S3_BUCKET_NAME', 'csv2spring-projects')
BEDROCK_AGENT_ID = os.environ.get('BEDROCK_AGENT_ID', 'VPPSFJ8VUF')
BEDROCK_AGENT_ALIAS_ID = os.environ.get('BEDROCK_AGENT_ALIAS_ID', 'VTSE72E3K0')
SESSIONS_TABLE = 'csv2spring-sessions'
LAMBDA_FUNCTION_NAME = 'csv2spring-generate-project'

sessions_table = dynamodb.Table(SESSIONS_TABLE)

def get_actual_function_name(context):
    try:
        if hasattr(context, 'invoked_function_arn') and context.invoked_function_arn:
            arn_parts = context.invoked_function_arn.split(':')
            if len(arn_parts) >= 6:
                return arn_parts[6].split('$')[0]
    except Exception:
        pass

    try:
        if hasattr(context, 'function_name') and context.function_name:
            return context.function_name
    except Exception:
        pass

    try:
        env_name = os.environ.get('AWS_LAMBDA_FUNCTION_NAME')
        if env_name:
            return env_name
    except Exception:
        pass

    return LAMBDA_FUNCTION_NAME

def lambda_handler(event, context):
    headers = {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token,X-Amz-User-Agent',
        'Access-Control-Allow-Methods': 'POST,OPTIONS'
    }

    try:
        if 'sessionId' in event and 'mode' in event and event['mode'] == 'worker':
            return handle_worker_generation(event, context)

        return handle_api_request(event, context, headers)

    except Exception as e:
        return {
            'statusCode': 500,
            'headers': headers,
            'body': json.dumps({'error': f'Internal Server Error: {str(e)}'})
        }

def handle_api_request(event, context, headers):
    try:
        if 'version' in event and event['version'] == '2.0':
            http_method = event['requestContext']['http']['method']
            path_parameters = event.get('pathParameters') or {}
        else:
            http_method = event['httpMethod']
            path_parameters = event.get('pathParameters') or {}

        if http_method == 'OPTIONS':
            return {'statusCode': 200, 'headers': headers, 'body': ''}

        if http_method != 'POST':
            return {'statusCode': 405, 'headers': headers, 'body': json.dumps({'error': 'Method Not Allowed'})}

        session_id = path_parameters.get('sessionId')
        if not session_id:
            return {'statusCode': 400, 'headers': headers, 'body': json.dumps({'error': 'Session ID is required'})}

        if not validate_session_and_files(session_id):
            return {'statusCode': 400, 'headers': headers, 'body': json.dumps({'error': 'Invalid session or no files found'})}

        update_session_to_generating(session_id)
        start_async_generation(session_id, context)

        return {
            'statusCode': 202,
            'headers': headers,
            'body': json.dumps({
                'message': 'Project generation started',
                'status': 'generating',
                'sessionId': session_id
            })
        }

    except Exception as e:
        return {'statusCode': 500, 'headers': headers, 'body': json.dumps({'error': str(e)})}

def handle_worker_generation(event, context):
    session_id = event.get('sessionId')

    try:
        result = generate_project(session_id)

        return {
            'statusCode': 200,
            'body': json.dumps({
                'status': 'completed',
                'result': result
            })
        }

    except Exception as e:
        update_session_failure(session_id, str(e))

        return {
            'statusCode': 500,
            'body': json.dumps({
                'status': 'failed',
                'error': str(e)
            })
        }

def validate_session_and_files(session_id: str) -> bool:
    try:
        session_data = get_session_data(session_id)
        if not session_data:
            return False

        uploaded_files = get_uploaded_files(session_id)
        if not uploaded_files:
            return False

        return True

    except Exception:
        return False

def update_session_to_generating(session_id: str):
    try:
        sessions_table.update_item(
            Key={'sessionId': session_id},
            UpdateExpression="SET projectState = :state, updatedAt = :time",
            ExpressionAttributeValues={
                ':state': 'generating',
                ':time': int(datetime.utcnow().timestamp())
            }
        )
    except Exception:
        pass

def start_async_generation(session_id: str, context):
    try:
        function_name = get_actual_function_name(context)

        invoke_payload = {
            'sessionId': session_id,
            'mode': 'worker'
        }

        response = lambda_client.invoke(
            FunctionName=function_name,
            InvocationType='Event',
            Payload=json.dumps(invoke_payload)
        )

    except Exception as e:
        update_session_failure(session_id, f'Failed to start generation: {str(e)}')

def generate_project(session_id: str) -> Dict[str, Any]:
    try:
        session_data = get_session_data(session_id)
        if not session_data:
            raise Exception("Session not found or expired")

        uploaded_files = get_uploaded_files(session_id)
        if not uploaded_files:
            raise Exception("No CSV files found for this session")

        csv_data = collect_csv_data(uploaded_files)
        project_metadata = prepare_project_metadata(session_data)
        generated_code = call_bedrock_agent(project_metadata, csv_data, session_id)
        zip_file_key = create_project_zip(session_id, generated_code, project_metadata)
        download_url = generate_download_url(zip_file_key)

        update_session_completion(session_id, download_url)

        result = {
            'message': 'Project generated successfully',
            'downloadUrl': download_url,
            'projectName': project_metadata['artifact']
        }

        return result

    except Exception as e:
        update_session_failure(session_id, str(e))
        raise e

def get_session_data(session_id: str) -> Optional[Dict[str, Any]]:
    try:
        response = sessions_table.get_item(Key={'sessionId': session_id})

        if 'Item' not in response:
            return None

        session = response['Item']
        current_timestamp = int(datetime.utcnow().timestamp())

        if current_timestamp > session['expiresAt']:
            return None

        return session

    except Exception:
        return None

def get_uploaded_files(session_id: str) -> List[Dict[str, str]]:
    try:
        prefix = f"sessions/{session_id}/"
        response = s3_client.list_objects_v2(Bucket=S3_BUCKET_FILES, Prefix=prefix)

        files = []
        if 'Contents' in response:
            for obj in response['Contents']:
                filename = obj['Key'].replace(prefix, '')
                if filename and filename.endswith('.csv'):
                    files.append({
                        'key': obj['Key'],
                        'filename': filename,
                        'size': obj['Size']
                    })

        return files

    except Exception:
        return []

def collect_csv_data(files: List[Dict[str, str]]) -> List[Dict[str, Any]]:
    csv_data = []

    for file_info in files:
        try:
            response = s3_client.get_object(Bucket=S3_BUCKET_FILES, Key=file_info['key'])
            content = response['Body'].read().decode('utf-8')

            csv_reader = csv.reader(io.StringIO(content))
            rows = list(csv_reader)

            if not rows:
                continue

            headers = rows[0]
            sample_data = rows[1:6]
            columns = analyze_columns(headers, sample_data)

            csv_file_data = {
                'filename': file_info['filename'],
                'tableName': filename_to_table_name(file_info['filename']),
                'columns': columns,
                'sampleData': sample_data,
                'totalRows': len(rows) - 1
            }

            csv_data.append(csv_file_data)

        except Exception:
            continue

    return csv_data

def analyze_columns(headers: List[str], sample_data: List[List[str]]) -> List[Dict[str, Any]]:
    columns = []

    for i, header in enumerate(headers):
        column_name = clean_column_name(header)
        java_type = infer_java_type(sample_data, i)

        columns.append({
            'name': column_name,
            'originalName': header,
            'type': java_type,
            'nullable': True
        })

    return columns

def clean_column_name(name: str) -> str:
    cleaned = re.sub(r'[^a-zA-Z0-9_]', '_', name.strip())
    words = cleaned.split('_')

    if not words or not words[0]:
        return 'field'

    camel_case = words[0].lower()
    for word in words[1:]:
        if word:
            camel_case += word.capitalize()

    return camel_case

def infer_java_type(sample_data: List[List[str]], column_index: int) -> str:
    if column_index >= len(sample_data[0]) if sample_data else True:
        return 'String'

    values = []
    for row in sample_data:
        if column_index < len(row) and row[column_index].strip():
            values.append(row[column_index].strip())

    if not values:
        return 'String'

    all_integers = True
    all_numbers = True
    all_dates = True

    for value in values:
        if all_integers:
            try:
                int(value)
            except ValueError:
                all_integers = False

        if all_numbers:
            try:
                float(value)
            except ValueError:
                all_numbers = False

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
    name = filename.replace('.csv', '').replace('.CSV', '')
    words = re.sub(r'[^a-zA-Z0-9]', ' ', name).split()

    if not words:
        return 'Data'

    table_name = words[0].capitalize()
    for word in words[1:]:
        table_name += word.capitalize()

    return table_name

def prepare_project_metadata(session_data: Dict[str, Any]) -> Dict[str, Any]:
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
    try:
        prompt = create_bedrock_prompt(project_metadata, csv_data)

        response = bedrock_agent_runtime.invoke_agent(
            agentId=BEDROCK_AGENT_ID,
            agentAliasId=BEDROCK_AGENT_ALIAS_ID,
            sessionId=str(uuid.uuid4()),
            inputText=prompt
        )

        generated_text = ""
        event_stream = response['completion']

        for event in event_stream:
            if 'chunk' in event:
                chunk = event['chunk']
                if 'bytes' in chunk:
                    generated_text += chunk['bytes'].decode('utf-8')

        parsed_files = parse_generated_code(generated_text)

        return parsed_files

    except Exception as e:
        raise e

def create_bedrock_prompt(project_metadata: Dict[str, Any], csv_data: List[Dict[str, Any]]) -> str:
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
    files = {}
    file_pattern = r'=== (.+?) ===\n(.*?)(?=\n=== |$)'
    matches = re.findall(file_pattern, generated_text, re.DOTALL)

    for file_path, content in matches:
        clean_path = file_path.strip()
        clean_content = content.strip()

        if clean_content:
            files[clean_path] = clean_content

    return files

def create_project_zip(session_id: str, generated_files: Dict[str, str], project_metadata: Dict[str, Any]) -> str:
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix='.zip') as temp_zip:
            with zipfile.ZipFile(temp_zip, 'w', zipfile.ZIP_DEFLATED) as zipf:
                for file_path, content in generated_files.items():
                    zipf.writestr(file_path, content)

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

            zip_file_key = f"projects/{session_id}/{project_metadata['artifact']}-{datetime.now().strftime('%Y%m%d%H%M%S')}.zip"

            with open(temp_zip.name, 'rb') as zip_data:
                s3_client.put_object(
                    Bucket=S3_BUCKET_PROJECTS,
                    Key=zip_file_key,
                    Body=zip_data,
                    ContentType='application/zip'
                )

            return zip_file_key

    except Exception as e:
        raise e

def generate_download_url(zip_file_key: str) -> str:
    try:
        url = s3_client.generate_presigned_url(
            'get_object',
            Params={'Bucket': S3_BUCKET_PROJECTS, 'Key': zip_file_key},
            ExpiresIn=3600
        )

        return url

    except Exception as e:
        raise e

def update_session_completion(session_id: str, download_url: str):
    try:
        sessions_table.update_item(
            Key={'sessionId': session_id},
            UpdateExpression="SET projectState = :state, downloadUrl = :url, updatedAt = :time",
            ExpressionAttributeValues={
                ':state': 'completed',
                ':url': download_url,
                ':time': int(datetime.utcnow().timestamp())
            }
        )
    except Exception:
        pass

def update_session_failure(session_id: str, error_message: str):
    try:
        sessions_table.update_item(
            Key={'sessionId': session_id},
            UpdateExpression="SET projectState = :state, errorMessage = :error, updatedAt = :time",
            ExpressionAttributeValues={
                ':state': 'failed',
                ':error': error_message,
                ':time': int(datetime.utcnow().timestamp())
            }
        )
    except Exception:
        pass
