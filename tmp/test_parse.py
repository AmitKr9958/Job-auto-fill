import sys
sys.path.insert(0, '/c/Users/amitk/work/Job-auto-fill/backend')

from backend.app.services.resume import parse_resume
import tempfile
import os

# Create a sample resume file
content = """Amit Kumar
amit.kr9958@gmail.com
+91 9958622764
Power BI Lead | Data Visualization | Dashboard Engineering

Professional Summary:
Results-driven Power BI professional with 8+ years of experience in data visualization,
dashboard engineering, and data modeling. Expert in Power BI, DAX, SQL, and datawarehousing.

Experience
Test Corp - Power BI Developer
2018-06 - Present
- Designed Power BI dashboards for 5 departments
- Built 20+ interactive dashboards used by 500+ users

Education
Delhi University - B.Sc Computer Science
2014-2017
"""

with tempfile.NamedTemporaryFile(mode='w', suffix='.txt', delete=False) as f:
    f.write(content)
    path = f.name

try:
    result = parse_resume(path, 'txt')
    print('=== Parse result ===')
    for k, v in result.items():
        print(f'{k}: {v[:150] if v else v}')
finally:
    os.unlink(path)
