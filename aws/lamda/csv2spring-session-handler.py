import json
import boto3
import uuid
import time
from datetime import datetime, timedelta
import re

dynamodb = boto3.resource('dynamodb')
table = dynamodb.Table('csv2spring-sessions')

def lambda_handler(event, context):
    headers = {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token,X-Amz-User-Agent',
        'Access-Control-Allow-Methods': 'GET,POST,DELETE,PATCH,OPTIONS'
    }

    try:
        if 'version' in event and event['version'] == '2.0':
            http_method = event['requestContext']['http']['method']
            path = event['rawPath']
            path_parameters = event.get('pathParameters') or {}
            body = event.get('body')
        else:
            http_method = event['httpMethod']
            path = event['path']
            path_parameters = event.get('pathParameters') or {}
            body = event.get('body')

        if http_method == 'OPTIONS':
            return {'statusCode': 200, 'headers': headers, 'body': ''}

        if http_method == 'POST' and path == '/api/session':
            return create_session(headers)
        elif http_method == 'GET' and path.startswith('/api/session/'):
            session_id = path.split('/')[-1] if not path_parameters.get('sessionId') else path_parameters['sessionId']
            return get_session(session_id, headers)
        elif http_method == 'DELETE' and path.startswith('/api/session/'):
            session_id = path.split('/')[-1] if not path_parameters.get('sessionId') else path_parameters['sessionId']
            return delete_session(session_id, headers)
        elif http_method == 'PATCH' and path.endswith('/state'):
            path_parts = path.split('/')
            session_id = path_parts[-2] if len(path_parts) >= 4 else path_parameters.get('sessionId')
            return update_session_state(session_id, body, headers)
        else:
            return {
                'statusCode': 404,
                'headers': headers,
                'body': json.dumps({'error': 'Not Found', 'method': http_method, 'path': path})
            }

    except Exception as e:
        return {
            'statusCode': 500,
            'headers': headers,
            'body': json.dumps({'error': f'Internal Server Error: {str(e)}'})
        }

def generate_session_id():
    return f"sess_{uuid.uuid4().hex}"

def is_valid_session_id(session_id):
    if not session_id or not isinstance(session_id, str):
        return False
    return bool(re.match(r'^sess_[a-f0-9]{32}$', session_id))

def is_valid_project_state(state):
    return state in ['setup', 'generating', 'completed', 'failed']

def create_session(headers):
    try:
        session_id = generate_session_id()
        now = datetime.utcnow()
        expires_at = now + timedelta(minutes=60)
        created_timestamp = int(now.timestamp())
        expires_timestamp = int(expires_at.timestamp())

        session_data = {
            'sessionId': session_id,
            'createdAt': created_timestamp,
            'expiresAt': expires_timestamp,
            'isValid': True,
            'fileCount': 0,
            'maxFiles': 20,
            'projectState': 'setup',
            'updatedAt': created_timestamp,
            'projectData': {
                'name': 'demo',
                'springBootVersion': '4.0.0 (SNAPSHOT)',
                'description': 'Demo project for Spring Boot',
                'group': 'com.example',
                'artifact': 'demo'
            }
        }

        table.put_item(Item=session_data)

        try:
            verification = table.get_item(Key={'sessionId': session_id}, ConsistentRead=True)
            if 'Item' not in verification:
                raise Exception("Session creation verification failed")
        except Exception:
            time.sleep(0.1)
            verification = table.get_item(Key={'sessionId': session_id})
            if 'Item' not in verification:
                raise Exception("Session creation failed - not found after creation")

        response_data = {
            'sessionId': session_id,
            'expiresAt': expires_timestamp,
            'createdAt': created_timestamp,
            'maxFiles': 20
        }

        return {
            'statusCode': 201,
            'headers': headers,
            'body': json.dumps(response_data)
        }

    except Exception as e:
        return {
            'statusCode': 500,
            'headers': headers,
            'body': json.dumps({'error': 'Failed to create session', 'details': str(e)})
        }

def get_session(session_id, headers):
    try:
        if not session_id or not is_valid_session_id(session_id):
            return {
                'statusCode': 400,
                'headers': headers,
                'body': json.dumps({
                    'error': 'Invalid session ID format',
                    'valid_format': 'sess_[32-character-hex]',
                    'provided': session_id if session_id else 'null'
                })
            }

        response = table.get_item(Key={'sessionId': session_id}, ConsistentRead=True)

        if 'Item' not in response:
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
        current_timestamp = int(datetime.utcnow().timestamp())
        expires_at = int(session['expiresAt'])

        if current_timestamp > expires_at:
            expired_minutes_ago = (current_timestamp - expires_at) / 60
            table.delete_item(Key={'sessionId': session_id})

            return {
                'statusCode': 410,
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
            'createdAt': int(session['createdAt']),
            'updatedAt': int(session.get('updatedAt', session['createdAt'])),
            'remainingMinutes': round((expires_at - current_timestamp) / 60, 1)
        }

        return {
            'statusCode': 200,
            'headers': headers,
            'body': json.dumps(response_data)
        }

    except Exception as e:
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
    try:
        if not session_id or not is_valid_session_id(session_id):
            return {
                'statusCode': 400,
                'headers': headers,
                'body': json.dumps({
                    'error': 'Invalid session ID format',
                    'valid_format': 'sess_[32-character-hex]',
                    'provided': session_id if session_id else 'null'
                })
            }

        if not body:
            return {
                'statusCode': 400,
                'headers': headers,
                'body': json.dumps({'error': 'Request body is required'})
            }

        try:
            request_data = json.loads(body)
        except json.JSONDecodeError as e:
            return {
                'statusCode': 400,
                'headers': headers,
                'body': json.dumps({'error': 'Invalid JSON in request body', 'details': str(e)})
            }

        project_state = request_data.get('projectState')
        if not project_state:
            return {
                'statusCode': 400,
                'headers': headers,
                'body': json.dumps({'error': 'projectState is required'})
            }

        if not is_valid_project_state(project_state):
            return {
                'statusCode': 400,
                'headers': headers,
                'body': json.dumps({
                    'error': 'Invalid project state',
                    'validStates': ['setup', 'generating', 'completed', 'failed'],
                    'provided': project_state
                })
            }

        response = table.get_item(Key={'sessionId': session_id}, ConsistentRead=True)
        if 'Item' not in response:
            return {
                'statusCode': 404,
                'headers': headers,
                'body': json.dumps({'error': 'Session not found', 'sessionId': session_id})
            }

        session = response['Item']
        current_timestamp = int(datetime.utcnow().timestamp())
        expires_at = int(session['expiresAt'])

        if current_timestamp > expires_at:
            expired_minutes_ago = (current_timestamp - expires_at) / 60
            return {
                'statusCode': 410,
                'headers': headers,
                'body': json.dumps({
                    'error': 'Session expired',
                    'sessionId': session_id,
                    'expiredMinutesAgo': round(expired_minutes_ago, 1)
                })
            }

        update_expression = "SET projectState = :projectState, updatedAt = :updatedAt"
        expression_attribute_values = {
            ':projectState': project_state,
            ':updatedAt': current_timestamp
        }

        project_data = request_data.get('projectData')
        if project_data:
            update_expression += ", projectData = :projectData"
            expression_attribute_values[':projectData'] = project_data

        table.update_item(
            Key={'sessionId': session_id},
            UpdateExpression=update_expression,
            ExpressionAttributeValues=expression_attribute_values
        )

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
    try:
        if not session_id or not is_valid_session_id(session_id):
            return {
                'statusCode': 400,
                'headers': headers,
                'body': json.dumps({
                    'error': 'Invalid session ID format',
                    'valid_format': 'sess_[32-character-hex]',
                    'provided': session_id if session_id else 'null'
                })
            }

        table.delete_item(Key={'sessionId': session_id})

        return {'statusCode': 204, 'headers': headers, 'body': ''}

    except Exception as e:
        return {
            'statusCode': 500,
            'headers': headers,
            'body': json.dumps({
                'error': 'Failed to delete session',
                'sessionId': session_id,
                'details': str(e)
            })
        }
