export interface User {
  id: string;
  name: string;
  email: string;
}

export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  userId: string;
  createdAt: string;
  updatedAt: string;
}

export interface LoginResponse {
  message: string;
  accessToken: string;
  user: User;
}

export interface RegisterResponse {
  message: string;
  user: User;
}

export interface AiTaskDraft {
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
}

export interface AiTaskDraftResponse {
  draft: AiTaskDraft;
  meta: {
    normalized: boolean;
    usedFallback: boolean;
    fallbackReasons: string[];
    model: string;
  };
}
