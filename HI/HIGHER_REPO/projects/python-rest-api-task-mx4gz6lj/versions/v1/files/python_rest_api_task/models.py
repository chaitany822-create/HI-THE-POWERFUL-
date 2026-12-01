from dataclasses import dataclass, field, asdict
from datetime import datetime, timezone
from typing import Dict, Any


@dataclass
class TaskItem:
    task_id: str
    title: str
    completed: bool = False
    priority: str = "medium"
    created_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)
