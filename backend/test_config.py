import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from backend.app.config import Settings
s = Settings()
print("BACKEND_CORS_ORIGINS:", s.BACKEND_CORS_ORIGINS)
print("type:", type(s.BACKEND_CORS_ORIGINS))
