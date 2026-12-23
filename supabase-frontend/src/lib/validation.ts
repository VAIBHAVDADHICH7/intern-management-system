import { z } from 'zod'

export const authSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters long.'),
})

export const internSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.'),
  email: z.string().trim().email('Please enter a valid email address.'),
  status: z.enum(['active', 'graduated', 'inactive']),
  hire_date: z.string().optional(),
})

export const taskSchema = z.object({
  title: z.string().trim().min(2, 'Task title must be at least 2 characters.'),
  description: z.string().trim().optional(),
  assigned_to: z.string().optional(),
  due_date: z.string().optional(),
})

export const gradeSubmissionSchema = z.object({
  graded: z.boolean(),
  feedback: z.string().trim().max(2000, 'Feedback is too long.'),
})

export const createSubmissionSchema = z.object({
  intern_id: z.string().min(1, 'Please select an intern.'),
  task_id: z.string().min(1, 'Please select a task.'),
  file_path: z.string().trim().min(1, 'Please provide a file path or link.'),
})
