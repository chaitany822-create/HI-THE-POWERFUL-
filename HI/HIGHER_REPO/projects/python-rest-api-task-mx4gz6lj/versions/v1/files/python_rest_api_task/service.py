from typing import List, Optional
from .models import TaskItem


class TaskRepositoryService:
    def __init__(self) -> None:
        self._items: dict[str, TaskItem] = {}
        self._counter = 0

    def create_task(self, title: str, priority: str = "medium") -> TaskItem:
        clean_title = title.strip()
        if not clean_title:
            raise ValueError("Task title must not be empty")
        self._counter += 1
        task_id = f"task_{self._counter:04d}"
        item = TaskItem(task_id=task_id, title=clean_title, priority=priority)
        self._items[task_id] = item
        return item

    def list_tasks(self, completed: Optional[bool] = None) -> List[TaskItem]:
        values = list(self._items.values())
        if completed is None:
            return values
        return [t for t in values if t.completed == completed]

    def mark_completed(self, task_id: str) -> TaskItem:
        if task_id not in self._items:
            raise KeyError(f"Unknown task_id: {task_id}")
        self._items[task_id].completed = True
        return self._items[task_id]

    def delete_task(self, task_id: str) -> bool:
        return self._items.pop(task_id, None) is not None
