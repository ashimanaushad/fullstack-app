import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import App from './App';

jest.mock('axios');

beforeEach(() => {
  window.localStorage.clear();
  axios.get.mockResolvedValue({ data: [] });
  axios.post.mockReset();
  axios.put.mockReset();
  axios.delete.mockReset();
});

test('renders TASK.EXE and the retro task navigation', async () => {
  render(<App />);

  expect(await screen.findByText('TASK.EXE')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /all tasks/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /new task/i })).toBeInTheDocument();
});

test('creates a task through the API and saves its extra details in browser storage', async () => {
  axios.post.mockResolvedValue({
    data: { _id: 'task-1', title: 'Review quarterly report', completed: false }
  });
  render(<App />);

  fireEvent.click(await screen.findByRole('button', { name: /new task/i }));
  fireEvent.change(screen.getByLabelText('Task title'), {
    target: { value: 'Review quarterly report' }
  });
  fireEvent.change(screen.getByLabelText('Description'), {
    target: { value: 'Check the final numbers' }
  });
  fireEvent.change(screen.getByLabelText('Due date'), {
    target: { value: '2026-12-20' }
  });
  fireEvent.change(screen.getByLabelText('Priority'), {
    target: { value: 'High' }
  });
  fireEvent.change(screen.getByLabelText('Category'), {
    target: { value: 'Work' }
  });
  fireEvent.click(screen.getByLabelText('Mark as important'));
  fireEvent.click(screen.getByRole('button', { name: /save task/i }));

  expect(await screen.findByText('Review quarterly report')).toBeInTheDocument();
  expect(axios.post).toHaveBeenCalledWith(
    'http://localhost:5000/api/tasks',
    { title: 'Review quarterly report' }
  );
  expect(JSON.parse(window.localStorage.getItem('taskManagerRetroDetails'))['task-1']).toMatchObject({
    description: 'Check the final numbers',
    dueDate: '2026-12-20',
    priority: 'High',
    category: 'Work',
    important: true
  });
});

test('marks a task complete through the existing API and shows it in Completed', async () => {
  axios.get.mockResolvedValue({
    data: [{ _id: 'task-2', title: 'Prepare notes', completed: false }]
  });
  axios.put.mockResolvedValue({
    data: { _id: 'task-2', title: 'Prepare notes', completed: true }
  });
  render(<App />);

  fireEvent.click(await screen.findByRole('checkbox', { name: 'Mark Prepare notes complete' }));

  await waitFor(() => {
    expect(axios.put).toHaveBeenCalledWith(
      'http://localhost:5000/api/tasks/task-2',
      { completed: true }
    );
  });
  fireEvent.click(screen.getByRole('button', { name: /completed/i }));
  expect(screen.getByText('Prepare notes')).toBeInTheDocument();
});
