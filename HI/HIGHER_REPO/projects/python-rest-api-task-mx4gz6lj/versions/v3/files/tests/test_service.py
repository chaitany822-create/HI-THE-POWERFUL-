import unittest
from python_rest_api_task.service import TaskRepositoryService


class TestTaskRepositoryService(unittest.TestCase):
    def test_create_complete_and_filter(self) -> None:
        svc = TaskRepositoryService()
        t1 = svc.create_task("Write unit tests", priority="high")
        t2 = svc.create_task("Package zip archive")
        self.assertEqual(len(svc.list_tasks()), 2)
        svc.mark_completed(t1.task_id)
        done = svc.list_tasks(completed=True)
        self.assertEqual([t.task_id for t in done], [t1.task_id])
        self.assertTrue(svc.delete_task(t2.task_id))
        self.assertEqual(len(svc.list_tasks()), 1)


if __name__ == "__main__":
    unittest.main()
