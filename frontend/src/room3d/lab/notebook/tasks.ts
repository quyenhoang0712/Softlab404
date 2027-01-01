export interface Task {
  id: string
  text: string
  done: boolean
}

const TASKS_KEY = 'softlab.room.tasks.v1'
export const TASK_MAX_LENGTH = 120

export function loadTasks(): Task[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(TASKS_KEY) ?? '[]')
    if (!Array.isArray(saved)) return []
    return saved.filter((task): task is Task =>
      typeof task?.id === 'string' && typeof task.text === 'string' && typeof task.done === 'boolean')
  } catch {
    return []
  }
}

export function saveTasks(tasks: readonly Task[]): void {
  try {
    window.localStorage.setItem(TASKS_KEY, JSON.stringify(tasks))
  } catch {
    // Private mode: the list holds until the popup closes.
  }
}

/** The list with a task at its end; blank text adds nothing. */
export function addTask(tasks: readonly Task[], text: string, id: string): readonly Task[] {
  const trimmed = text.trim().slice(0, TASK_MAX_LENGTH)
  return trimmed ? [...tasks, { id, text: trimmed, done: false }] : tasks
}

export function toggleTask(tasks: readonly Task[], id: string): readonly Task[] {
  return tasks.map(task => (task.id === id ? { ...task, done: !task.done } : task))
}
