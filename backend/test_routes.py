import os
import sys
# Add the current working directory to sys.path
sys.path.insert(0, os.getcwd())

from fastapi import FastAPI
from fastapi.testclient import TestClient
from backend.app.api.users_router import router as users_router

# Print the routes
print("Users router routes:")
for route in users_router.routes:
    methods = getattr(route, 'methods', ['UNKNOWN'])
    path = getattr(route, 'path', 'UNKNOWN')
    print(f"  {methods} {path}")

from fastapi import FastAPI
from fastapi.testclient import TestClient
app = FastAPI()
app.include_router(users_router)

# Test the routes
with TestClient(app) as client:
    # Test the routes
    resp = client.get('/api/v1/users')
    print('GET /api/v1/users:', resp.status_code)
    print('Response:', resp.json())
    
    resp2 = client.get('/api/v1/users/')
    print('GET /api/v1/users/:', resp2.status_code)
    print('Response:', resp2.json())
    
    resp3 = client.get('/api/v1/1')
    print('GET /api/v1/1:', resp3.status_code)
    print('Response:', resp3.json())
    
    resp4 = client.get('/api/v1/1/')
    print('GET /api/v1/1/:', resp4.status_code)
    print('Response:', resp4.json())
