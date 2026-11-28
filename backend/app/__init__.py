"""AI JobPilot Pro - backend application package."""

# Make all ORM models reachable as app.models (routers do: from .. import models)
from .db import models  # noqa: F401  (app.models -> app.db.models module)

# Expose all ORM models at the app package top-level so routers can do:  from .. import models
from .db.models import *  # noqa: F401, F403
